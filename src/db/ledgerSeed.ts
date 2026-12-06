import { getDatabase, markDirty } from './schema';
import seedData from '../../seed/seed-data.json';

/**
 * STAGING-ONLY seed loader for the historical building ledger (opening/
 * collection/expenses/unknown-deduction/closing-per-paper, months 1-10 from
 * the paper records, 11-12 left empty for manual entry). Idempotent: a
 * no-op once ledger_months already has rows. Delete the single call site in
 * App.tsx to exclude this from a production build.
 */
export async function seedStagingLedgerData(): Promise<void> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM ledger_months');
  if ((existing?.count ?? 0) > 0) return;

  await db.withTransactionAsync(async () => {
    // The 20 apartment numbers themselves are ensured unconditionally by
    // ensureLedgerApartments() in schema.ts on every startup (so they exist
    // even before this one-time seed has a chance to run, and without
    // disturbing any real apartment already on file) - only the month/item/
    // collection rows below are this function's own job.
    for (const row of seedData.months) {
      await db.runAsync(
        `INSERT INTO ledger_months (month, opening, collection, expenses_total, unknown_deduction, closing_paper, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        row.month,
        row.opening,
        row.collection,
        row.expensesTotal,
        row.unknownDeduction,
        row.closingPaper,
        row.note,
      );
    }
    for (const row of seedData.expenseItems) {
      await db.runAsync(
        `INSERT INTO ledger_expense_items (month, guard_salary, garbage, cleaning, electricity, water, maintenance, other, other_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row.month,
        row.guardSalary,
        row.garbage,
        row.cleaning,
        row.electricity,
        row.water,
        row.maintenance,
        row.other,
        row.otherNote,
      );
    }
    for (const row of seedData.collections) {
      await db.runAsync(
        `INSERT INTO ledger_collections (month, apartment_label, amount, note, is_lump_sum)
         VALUES (?, ?, ?, ?, ?)`,
        row.month,
        row.apartment,
        row.amount,
        row.note,
        row.isLumpSum ? 1 : 0,
      );
    }
    await markDirty(db);
  });
}
