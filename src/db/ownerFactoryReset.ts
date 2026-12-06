import { getDatabase, markDirty } from './schema';

const RESET_DONE_KEY = 'owner_factory_reset_applied';

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * One-time, owner-requested wipe back to a blank project: no apartments,
 * no fees, no payments, no expenses, no adjustments, no special
 * collections. Requested after trying (and then abandoning) a historical-
 * ledger review feature that had seeded 20 apartments and matching
 * financial records into this same live database. Guarded by a settings
 * flag so it only ever runs once - it must never re-fire on a later
 * startup, or it would also wipe out whatever the owner enters from here on.
 */
export async function applyOwnerFactoryReset(): Promise<void> {
  const db = await getDatabase();
  const done = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', RESET_DONE_KEY);
  if (done?.value === '1') return;

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM payments');
    await db.runAsync('DELETE FROM expenses');
    await db.runAsync('DELETE FROM adjustments');
    await db.runAsync('DELETE FROM charges');
    await db.runAsync('DELETE FROM special_collections');
    await db.runAsync('DELETE FROM apartments');
    await db.runAsync('DELETE FROM fee_rates');
    await db.runAsync('DELETE FROM sync_state');

    // Left over from the abandoned historical-ledger feature; no longer
    // created by schema.ts, so drop them outright instead of leaving dead,
    // empty tables in the file.
    await db.execAsync('DROP TABLE IF EXISTS ledger_collections');
    await db.execAsync('DROP TABLE IF EXISTS ledger_expense_items');
    await db.execAsync('DROP TABLE IF EXISTS ledger_months');

    await db.runAsync("UPDATE settings SET value = ? WHERE key = 'start_month'", currentMonth());
    await db.runAsync("UPDATE settings SET value = '' WHERE key = 'building_name'");
    await db.runAsync("UPDATE settings SET value = '' WHERE key = 'last_backup_at'");

    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = '1'`,
      RESET_DONE_KEY,
    );
    await markDirty(db);
  });
}
