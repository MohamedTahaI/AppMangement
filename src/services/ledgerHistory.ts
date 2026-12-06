import { getDatabase, markDirty } from '@/db/schema';

export interface LedgerMonthRow {
  month: number;
  opening: number | null;
  collection: number | null;
  expensesTotal: number | null;
  unknownDeduction: number | null;
  closingPaper: number | null;
  closingComputed: number | null;
  mismatch: boolean;
  note: string;
}

export interface LedgerExpenseItemRow {
  month: number;
  guardSalary: number | null;
  garbage: number | null;
  cleaning: number | null;
  electricity: number | null;
  water: number | null;
  maintenance: number | null;
  other: number | null;
  otherNote: string;
}

export interface LedgerCollectionRow {
  id: number;
  month: number;
  apartmentLabel: string | null;
  amount: number | null;
  note: string;
  isLumpSum: boolean;
}

interface RawMonthRow {
  month: number;
  opening: number | null;
  collection: number | null;
  expenses_total: number | null;
  unknown_deduction: number | null;
  closing_paper: number | null;
  note: string;
}

function computeClosing(row: RawMonthRow): number | null {
  if (row.opening === null || row.collection === null || row.expenses_total === null) return null;
  const deduction = row.unknown_deduction ?? 0;
  return row.opening + row.collection - row.expenses_total - deduction;
}

function toMonthRow(row: RawMonthRow): LedgerMonthRow {
  const closingComputed = computeClosing(row);
  return {
    month: row.month,
    opening: row.opening,
    collection: row.collection,
    expensesTotal: row.expenses_total,
    unknownDeduction: row.unknown_deduction,
    closingPaper: row.closing_paper,
    closingComputed,
    mismatch: row.closing_paper !== null && closingComputed !== null && row.closing_paper !== closingComputed,
    note: row.note,
  };
}

export async function listLedgerMonths(): Promise<LedgerMonthRow[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<RawMonthRow>(
    'SELECT month, opening, collection, expenses_total, unknown_deduction, closing_paper, note FROM ledger_months ORDER BY month',
  );
  return rows.map(toMonthRow);
}

export interface LedgerMonthInput {
  opening: number | null;
  collection: number | null;
  expensesTotal: number | null;
  unknownDeduction: number | null;
  closingPaper: number | null;
  note: string;
}

export async function saveLedgerMonth(month: number, values: LedgerMonthInput): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE ledger_months
       SET opening = ?, collection = ?, expenses_total = ?, unknown_deduction = ?, closing_paper = ?, note = ?
       WHERE month = ?`,
      values.opening,
      values.collection,
      values.expensesTotal,
      values.unknownDeduction,
      values.closingPaper,
      values.note,
      month,
    );
    // Rule: closing of month N = opening of month N+1 - saving a month
    // recalculates only the immediate next month's opening.
    if (month < 12) {
      const nextClosing = computeClosing({
        month,
        opening: values.opening,
        collection: values.collection,
        expenses_total: values.expensesTotal,
        unknown_deduction: values.unknownDeduction,
        closing_paper: values.closingPaper,
        note: values.note,
      });
      const carriedClosing = values.closingPaper ?? nextClosing;
      if (carriedClosing !== null) {
        await db.runAsync('UPDATE ledger_months SET opening = ? WHERE month = ?', carriedClosing, month + 1);
      }
    }
    await markDirty(db);
  });
}

export async function listLedgerExpenseItems(): Promise<LedgerExpenseItemRow[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    month: number;
    guard_salary: number | null;
    garbage: number | null;
    cleaning: number | null;
    electricity: number | null;
    water: number | null;
    maintenance: number | null;
    other: number | null;
    other_note: string;
  }>(
    'SELECT month, guard_salary, garbage, cleaning, electricity, water, maintenance, other, other_note FROM ledger_expense_items ORDER BY month',
  );
  return rows.map((row) => ({
    month: row.month,
    guardSalary: row.guard_salary,
    garbage: row.garbage,
    cleaning: row.cleaning,
    electricity: row.electricity,
    water: row.water,
    maintenance: row.maintenance,
    other: row.other,
    otherNote: row.other_note,
  }));
}

export interface LedgerExpenseItemInput {
  guardSalary: number | null;
  garbage: number | null;
  cleaning: number | null;
  electricity: number | null;
  water: number | null;
  maintenance: number | null;
  other: number | null;
  otherNote: string;
}

function sumItems(values: LedgerExpenseItemInput): number | null {
  const fields = [
    values.guardSalary,
    values.garbage,
    values.cleaning,
    values.electricity,
    values.water,
    values.maintenance,
    values.other,
  ];
  if (fields.some((field) => field === null)) return null;
  return fields.reduce<number>((sum, field) => sum + (field ?? 0), 0);
}

export async function saveLedgerExpenseItems(month: number, values: LedgerExpenseItemInput): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO ledger_expense_items (month, guard_salary, garbage, cleaning, electricity, water, maintenance, other, other_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(month) DO UPDATE SET
         guard_salary = excluded.guard_salary, garbage = excluded.garbage, cleaning = excluded.cleaning,
         electricity = excluded.electricity, water = excluded.water, maintenance = excluded.maintenance,
         other = excluded.other, other_note = excluded.other_note`,
      month,
      values.guardSalary,
      values.garbage,
      values.cleaning,
      values.electricity,
      values.water,
      values.maintenance,
      values.other,
      values.otherNote,
    );
    await db.runAsync('UPDATE ledger_months SET expenses_total = ? WHERE month = ?', sumItems(values), month);
    await markDirty(db);
  });
}

export async function listLedgerCollections(month?: number): Promise<LedgerCollectionRow[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: number;
    month: number;
    apartment_label: string | null;
    amount: number | null;
    note: string;
    is_lump_sum: number;
  }>(
    `SELECT id, month, apartment_label, amount, note, is_lump_sum FROM ledger_collections
     ${month !== undefined ? 'WHERE month = ?' : ''}
     ORDER BY month, id`,
    ...(month !== undefined ? [month] : []),
  );
  return rows.map((row) => ({
    id: row.id,
    month: row.month,
    apartmentLabel: row.apartment_label,
    amount: row.amount,
    note: row.note,
    isLumpSum: row.is_lump_sum === 1,
  }));
}

export interface LedgerCollectionInput {
  apartmentLabel: string | null;
  amount: number | null;
  note: string;
  isLumpSum: boolean;
}

export async function addLedgerCollectionEntry(month: number, values: LedgerCollectionInput): Promise<number> {
  const db = await getDatabase();
  const result = await db.runAsync(
    'INSERT INTO ledger_collections (month, apartment_label, amount, note, is_lump_sum) VALUES (?, ?, ?, ?, ?)',
    month,
    values.apartmentLabel,
    values.amount,
    values.note,
    values.isLumpSum ? 1 : 0,
  );
  await markDirty(db);
  return result.lastInsertRowId;
}

export async function updateLedgerCollectionEntry(id: number, values: LedgerCollectionInput): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE ledger_collections SET apartment_label = ?, amount = ?, note = ?, is_lump_sum = ? WHERE id = ?',
    values.apartmentLabel,
    values.amount,
    values.note,
    values.isLumpSum ? 1 : 0,
    id,
  );
  await markDirty(db);
}

export async function deleteLedgerCollectionEntry(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM ledger_collections WHERE id = ?', id);
  await markDirty(db);
}

export async function getLedgerApartmentMasterList(): Promise<string[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ number: string }>('SELECT number FROM apartments ORDER BY number');
  return rows.map((row) => row.number);
}
