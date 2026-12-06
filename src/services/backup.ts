import { getDatabase, markDirty } from '@/db/schema';

export const BACKUP_FORMAT_VERSION = 4;

const TABLES = {
  apartments: ['id', 'number', 'owner_name', 'active'],
  fee_rates: ['id', 'effective_from', 'amount'],
  special_collections: ['id', 'title', 'amount_per_apartment', 'date', 'period', 'note', 'active'],
  expense_categories: ['id', 'name', 'is_fixed', 'active'],
  charges: ['id', 'apartment_id', 'type', 'month', 'special_id', 'amount_due'],
  payments: ['id', 'charge_id', 'amount', 'paid_date', 'note', 'deleted', 'created_at'],
  expenses: ['id', 'category_id', 'amount', 'expense_date', 'month', 'note', 'special_id', 'deleted'],
  adjustments: [
    'id',
    'type',
    'amount',
    'reason',
    'adjustment_date',
    'month',
    'status',
    'cancel_reason',
    'created_at',
  ],
  settings: ['key', 'value'],
  ledger_months: ['month', 'opening', 'collection', 'expenses_total', 'unknown_deduction', 'closing_paper', 'note'],
  ledger_expense_items: [
    'month',
    'guard_salary',
    'garbage',
    'cleaning',
    'electricity',
    'water',
    'maintenance',
    'other',
    'other_note',
  ],
  ledger_collections: ['id', 'month', 'apartment_label', 'amount', 'note', 'is_lump_sum'],
} as const;

type TableName = keyof typeof TABLES;
type BackupRow = Record<string, string | number | null>;

const TABLE_LABELS: Record<TableName, string> = {
  apartments: 'الشقق',
  fee_rates: 'أسعار الفواتير',
  special_collections: 'التحصيلات الخاصة',
  expense_categories: 'أنواع المصروفات',
  charges: 'الفواتير المستحقة',
  payments: 'الدفعات',
  expenses: 'المصروفات',
  adjustments: 'تعديلات الرصيد',
  settings: 'الإعدادات',
  ledger_months: 'الكشف الشهري التاريخي',
  ledger_expense_items: 'بنود المصروفات التاريخية',
  ledger_collections: 'قيود التحصيل التاريخية',
};

export interface DatabaseBackup {
  formatVersion: number;
  createdAt: string;
  tables: Record<TableName, BackupRow[]>;
}

export async function createDatabaseBackup(): Promise<DatabaseBackup> {
  const db = await getDatabase();
  const tables = {} as Record<TableName, BackupRow[]>;
  for (const table of Object.keys(TABLES) as TableName[]) {
    tables[table] = await db.getAllAsync<BackupRow>(`SELECT * FROM ${table}`);
  }
  return {
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: new Date().toISOString(),
    tables,
  };
}

export function validateDatabaseBackup(value: unknown): DatabaseBackup {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('الملف ليس نسخة احتياطية من هذا التطبيق.');
  }
  const backup = value as Partial<DatabaseBackup>;
  if (typeof backup.formatVersion !== 'number') {
    throw new Error('الملف ليس نسخة احتياطية من هذا التطبيق.');
  }
  if (backup.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new Error('نسخة الملف أحدث من التطبيق.');
  }
  if (!Number.isInteger(backup.formatVersion) || backup.formatVersion < 1) {
    throw new Error('إصدار نسخة الملف غير مدعوم من التطبيق.');
  }
  if (typeof backup.createdAt !== 'string' || Number.isNaN(Date.parse(backup.createdAt))) {
    throw new Error('تاريخ النسخة الاحتياطية غير صالح.');
  }
  if (!backup.tables || typeof backup.tables !== 'object') {
    throw new Error('الملف ليس نسخة احتياطية من هذا التطبيق.');
  }

  const sourceTables = backup.tables as Partial<Record<TableName, BackupRow[]>>;
  const normalizedTables = {
    ...sourceTables,
    adjustments: sourceTables.adjustments ?? [],
    // Backups from before the "period" field (format < 3) lack it on special_collections;
    // give each row the month of its own date, same rule as the live-database migration.
    special_collections: (sourceTables.special_collections ?? []).map((row) => ({
      ...row,
      period: typeof row.period === 'string' && row.period
        ? row.period
        : String(row.date ?? '').slice(0, 7),
    })),
    // Backups from before the historical ledger (format < 4) carry none of
    // these rows - restoring one simply leaves the ledger empty.
    ledger_months: sourceTables.ledger_months ?? [],
    ledger_expense_items: sourceTables.ledger_expense_items ?? [],
    ledger_collections: sourceTables.ledger_collections ?? [],
  };
  for (const table of Object.keys(TABLES) as TableName[]) {
    const rows = normalizedTables[table];
    const tableLabel = TABLE_LABELS[table];
    if (!Array.isArray(rows)) throw new Error(`بيانات ${tableLabel} غير صالحة.`);
    const columns = TABLES[table] as readonly string[];
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error(`يوجد سجل غير صالح ضمن ${tableLabel}.`);
      }
      const rowObject = row as Record<string, unknown>;
      if (columns.some((column) => !(column in rowObject))) {
        throw new Error(`بيانات ${tableLabel} ناقصة.`);
      }
      if (Object.keys(rowObject).some((column) => !columns.includes(column))) {
        throw new Error(`تحتوي بيانات ${tableLabel} على حقول غير معروفة.`);
      }
      if (
        Object.values(rowObject).some(
          (field) =>
            field !== null
            && typeof field !== 'string'
            && typeof field !== 'number'
            && typeof field !== 'boolean',
        )
      ) {
        throw new Error(`تحتوي بيانات ${tableLabel} على قيمة غير صالحة.`);
      }
    }
  }

  return {
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: backup.createdAt,
    tables: normalizedTables as Record<TableName, BackupRow[]>,
  };
}

export async function restoreDatabaseBackup(value: unknown): Promise<void> {
  const backup = validateDatabaseBackup(value);
  const db = await getDatabase();
  const deletionOrder: TableName[] = [
    'payments',
    'expenses',
    'adjustments',
    'charges',
    'apartments',
    'fee_rates',
    'special_collections',
    'expense_categories',
    'settings',
    'ledger_collections',
    'ledger_expense_items',
    'ledger_months',
  ];
  const insertionOrder: TableName[] = [
    'apartments',
    'fee_rates',
    'special_collections',
    'expense_categories',
    'charges',
    'payments',
    'expenses',
    'adjustments',
    'settings',
    'ledger_months',
    'ledger_expense_items',
    'ledger_collections',
  ];

  await db.withTransactionAsync(async () => {
    for (const table of deletionOrder) {
      await db.runAsync(`DELETE FROM ${table}`);
    }
    await db.runAsync('DELETE FROM sync_state');
    for (const table of insertionOrder) {
      const columns = TABLES[table] as readonly string[];
      const placeholders = columns.map(() => '?').join(', ');
      for (const row of backup.tables[table]) {
        await db.runAsync(
          `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`,
          columns.map((column) => {
            const value = row[column];
            return typeof value === 'boolean' ? Number(value) : value ?? null;
          }),
        );
      }
    }
    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES ('sheet_revision', '')
       ON CONFLICT(key) DO UPDATE SET value = ''`,
    );
    const violations = await db.getAllAsync<{ table: string }>('PRAGMA foreign_key_check');
    if (violations.length > 0) {
      throw new Error(`النسخة تحتوي على روابط غير صحيحة في جدول ${violations[0].table}.`);
    }
    await markDirty(db);
  });
}
