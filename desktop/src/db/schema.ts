import { openDatabaseAsync, type SQLiteDatabase } from './sqlClient';

// Stayed at 4 (not rolled back to 3): a real on-disk database already
// reached user_version 4 during the reverted historical-ledger feature, and
// the version check below rejects a database newer than SCHEMA_VERSION -
// bumping this back down would make that database unreadable.
// 5: payments.amount_not_written ("not written" payments, no amount).
// 6: adjustments.type widened to collection_total/closing_reference/unknown_deduction.
const SCHEMA_VERSION = 6;

const INITIAL_SCHEMA = `
  CREATE TABLE IF NOT EXISTS apartments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    number TEXT NOT NULL UNIQUE,
    owner_name TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
  );

  CREATE TABLE IF NOT EXISTS fee_rates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    effective_from TEXT NOT NULL UNIQUE,
    amount REAL NOT NULL CHECK (amount >= 0)
  );

  CREATE TABLE IF NOT EXISTS special_collections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    amount_per_apartment REAL NOT NULL CHECK (amount_per_apartment >= 0),
    date TEXT NOT NULL,
    period TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
  );

  CREATE TABLE IF NOT EXISTS charges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    apartment_id INTEGER NOT NULL REFERENCES apartments(id),
    type TEXT NOT NULL CHECK (type IN ('monthly', 'special')),
    month TEXT,
    special_id INTEGER REFERENCES special_collections(id),
    amount_due REAL NOT NULL CHECK (amount_due >= 0),
    CHECK (
      (type = 'monthly' AND month IS NOT NULL AND special_id IS NULL)
      OR (type = 'special' AND month IS NULL AND special_id IS NOT NULL)
    )
  );
  CREATE UNIQUE INDEX IF NOT EXISTS charges_monthly_unique
    ON charges(apartment_id, month) WHERE type = 'monthly';
  CREATE UNIQUE INDEX IF NOT EXISTS charges_special_unique
    ON charges(apartment_id, special_id) WHERE type = 'special';

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    charge_id INTEGER NOT NULL REFERENCES charges(id),
    amount REAL,
    amount_not_written INTEGER NOT NULL DEFAULT 0 CHECK (amount_not_written IN (0, 1)),
    paid_date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (
      (amount_not_written = 0 AND amount > 0)
      OR (amount_not_written = 1 AND amount IS NULL)
    )
  );

  CREATE TABLE IF NOT EXISTS expense_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    is_fixed INTEGER NOT NULL DEFAULT 0 CHECK (is_fixed IN (0, 1)),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL REFERENCES expense_categories(id),
    amount REAL NOT NULL CHECK (amount >= 0),
    expense_date TEXT NOT NULL,
    month TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    special_id INTEGER REFERENCES special_collections(id),
    deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
  );

  CREATE TABLE IF NOT EXISTS adjustments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK (type IN ('increase', 'decrease', 'collection_total', 'closing_reference', 'unknown_deduction')),
    amount REAL NOT NULL CHECK (amount > 0),
    reason TEXT NOT NULL CHECK (length(trim(reason)) >= 3),
    adjustment_date TEXT NOT NULL,
    month TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
    cancel_reason TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sync_state (
    tab_key TEXT NOT NULL,
    row_key TEXT NOT NULL,
    row_hash TEXT NOT NULL,
    PRIMARY KEY (tab_key, row_key)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`;

const DEFAULT_CATEGORIES = [
  ['مرتب الحارس', 1],
  ['القمامة', 1],
  ['المنظفات', 1],
  ['الكهرباء', 1],
  ['المياه', 1],
  ['صيانة', 0],
  ['أخرى', 0],
] as const;

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Adds special_collections.period if it is missing, independently of the
 * recorded schema version. A real database was seen in the field reporting
 * user_version = 3 ("no such column: s.period" everywhere) while this
 * column never actually survived its first migration - so its presence is
 * always re-checked directly here, never inferred from the version number
 * alone. Safe to call on every startup: a no-op once the column exists.
 */
async function ensureSpecialCollectionsPeriodColumn(db: SQLiteDatabase): Promise<void> {
  const table = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'special_collections'",
  );
  if (!table) return; // not created yet - INITIAL_SCHEMA below creates it with the column already present
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(special_collections)');
  if (columns.some((column) => column.name === 'period')) return;
  await db.execAsync("ALTER TABLE special_collections ADD COLUMN period TEXT NOT NULL DEFAULT ''");
  await db.runAsync(
    "UPDATE special_collections SET period = substr(date, 1, 7) WHERE period = '' OR period IS NULL",
  );
  await markDirty(db);
}

/**
 * Adds payments.amount_not_written and makes payments.amount nullable, so a
 * "not written" payment (apartment mentioned with no amount known) can be
 * stored as amount = NULL / amount_not_written = 1 instead of inventing a
 * number. SQLite can't ALTER a column's NOT NULL or a table's CHECK in
 * place, so this recreates the table (same recipe as
 * ensureAdjustmentsTypeExpanded below). Self-healing like
 * ensureSpecialCollectionsPeriodColumn: checked by physical column
 * presence, not by version, so it runs once and is a no-op after.
 */
async function ensurePaymentsNotWrittenSupport(db: SQLiteDatabase): Promise<void> {
  const table = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'payments'",
  );
  if (!table) return; // not created yet - INITIAL_SCHEMA below creates it with the column already present
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(payments)');
  if (columns.some((column) => column.name === 'amount_not_written')) return;

  await db.execAsync('PRAGMA foreign_keys = OFF');
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      CREATE TABLE payments_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        charge_id INTEGER NOT NULL REFERENCES charges(id),
        amount REAL,
        amount_not_written INTEGER NOT NULL DEFAULT 0 CHECK (amount_not_written IN (0, 1)),
        paid_date TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CHECK (
          (amount_not_written = 0 AND amount > 0)
          OR (amount_not_written = 1 AND amount IS NULL)
        )
      );
    `);
    await db.execAsync(`
      INSERT INTO payments_new (id, charge_id, amount, amount_not_written, paid_date, note, deleted, created_at)
      SELECT id, charge_id, amount, 0, paid_date, note, deleted, created_at FROM payments;
    `);
    await db.execAsync('DROP TABLE payments');
    await db.execAsync('ALTER TABLE payments_new RENAME TO payments');
    const violations = await db.getAllAsync('PRAGMA foreign_key_check');
    if (violations.length > 0) {
      throw new Error('payments migration produced foreign key violations.');
    }
    const verRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const nextVersion = Math.max(verRow?.user_version ?? 0, 5);
    await db.execAsync(`PRAGMA user_version = ${nextVersion}`);
    await markDirty(db);
  });
  await db.execAsync('PRAGMA foreign_keys = ON');
}

/**
 * Widens adjustments.type's CHECK to also allow collection_total,
 * closing_reference and unknown_deduction (stored, authoritative monthly
 * figures, kept in the same data layer the Adjustments form already writes
 * to, instead of a separate table). SQLite can't ALTER a CHECK in place,
 * so this recreates the table. Checked by reading the live CHECK text back
 * from sqlite_master, not by version, so it runs once and is a no-op after.
 */
async function ensureAdjustmentsTypeExpanded(db: SQLiteDatabase): Promise<void> {
  const table = await db.getFirstAsync<{ sql: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'adjustments'",
  );
  if (!table) return; // not created yet - INITIAL_SCHEMA below creates it with the widened CHECK already present
  if (table.sql.includes('collection_total')) return;

  await db.execAsync('PRAGMA foreign_keys = OFF');
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      CREATE TABLE adjustments_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL CHECK (type IN ('increase', 'decrease', 'collection_total', 'closing_reference', 'unknown_deduction')),
        amount REAL NOT NULL CHECK (amount > 0),
        reason TEXT NOT NULL CHECK (length(trim(reason)) >= 3),
        adjustment_date TEXT NOT NULL,
        month TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
        cancel_reason TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await db.execAsync('INSERT INTO adjustments_new SELECT * FROM adjustments');
    await db.execAsync('DROP TABLE adjustments');
    await db.execAsync('ALTER TABLE adjustments_new RENAME TO adjustments');
    const violations = await db.getAllAsync('PRAGMA foreign_key_check');
    if (violations.length > 0) {
      throw new Error('adjustments migration produced foreign key violations.');
    }
    const verRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const nextVersion = Math.max(verRow?.user_version ?? 0, 6);
    await db.execAsync(`PRAGMA user_version = ${nextVersion}`);
    await markDirty(db);
  });
  await db.execAsync('PRAGMA foreign_keys = ON');
}

async function migrate(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;

  if (version > SCHEMA_VERSION) {
    throw new Error(`Database version ${version} is newer than supported version ${SCHEMA_VERSION}.`);
  }
  await ensureSpecialCollectionsPeriodColumn(db);
  await ensurePaymentsNotWrittenSupport(db);
  await ensureAdjustmentsTypeExpanded(db);
  if (version === SCHEMA_VERSION) return;

  await db.withTransactionAsync(async () => {
    await db.execAsync(INITIAL_SCHEMA);
    for (const [name, isFixed] of DEFAULT_CATEGORIES) {
      await db.runAsync(
        'INSERT OR IGNORE INTO expense_categories (name, is_fixed) VALUES (?, ?)',
        name,
        isFixed,
      );
    }

    const month = currentMonth();
    await db.runAsync(
      'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
      'start_month',
      month,
    );
    for (const [key, value] of [
      ['building_name', ''],
      ['sheet_url', ''],
      ['sheet_secret', ''],
      ['last_synced_at', ''],
      ['dirty', '0'],
      ['last_backup_at', ''],
      ['last_sync_error', ''],
      ['sheet_revision', ''],
      ['sheet_schema_version', '1'],
      ['reduce_motion', '0'],
      ['backup_reminders_enabled', '1'],
      ['backup_permission_asked', '0'],
      ['sync_banner_dismissed_at', ''],
    ]) {
      await db.runAsync('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', key, value);
    }
    await db.runAsync(
      'INSERT OR IGNORE INTO fee_rates (effective_from, amount) VALUES (?, ?)',
      month,
      400,
    );
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    await markDirty(db);
  });
}

let databasePromise: Promise<SQLiteDatabase> | undefined;
const dirtyListeners = new Set<() => void>();

export function getDatabase(): Promise<SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = openDatabaseAsync()
      .then(async (db) => {
        await migrate(db);
        return db;
      })
      .catch((error: unknown) => {
        databasePromise = undefined;
        throw error;
      });
  }
  return databasePromise;
}

export async function initializeDatabase(): Promise<void> {
  await getDatabase();
}

export async function markDirty(db: SQLiteDatabase): Promise<void> {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES ('dirty', '1')
     ON CONFLICT(key) DO UPDATE SET value = '1'`,
  );
  dirtyListeners.forEach((listener) => listener());
}

export function subscribeToDirty(listener: () => void): () => void {
  dirtyListeners.add(listener);
  return () => dirtyListeners.delete(listener);
}
