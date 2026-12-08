import type { Apartment } from '../db/apartments';
import { getDatabase, markDirty } from '../db/schema';
import { getSetting } from '../db/settings';

export type ChargeStatus = 'paid' | 'partial' | 'unpaid' | 'no_fee' | 'not_due';

export interface ChargeSummary {
  chargeId: number;
  apartmentId: number;
  type: 'monthly' | 'special';
  month: string | null;
  specialId: number | null;
  due: number;
  paid: number;
  remaining: number;
  status: ChargeStatus;
}

export interface PaymentAllocation {
  chargeId: number;
  month: string;
  amount: number;
  amountNotWritten?: boolean;
}

export interface UnpaidCharge extends ChargeSummary {
  apartmentNumber: string;
  ownerName: string;
}

export interface DashboardTotals {
  totalCollected: number;
  totalAdjustments: number;
  monthCollected: number;
  monthAdjustments: number;
  monthExpenses: number;
  balance: number;
}

export interface MonthlyApartmentRow {
  apartment: Apartment;
  summary: ChargeSummary;
}

export interface ApartmentMonthPreview {
  month: string;
  chargeId: number | null;
  due: number;
  paid: number;
  remaining: number;
  status: ChargeStatus;
}

export interface MonthlyMatrixRow {
  apartment: Apartment;
  months: Record<string, ChargeSummary | null>;
}

function assertMonth(month: string): void {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error(`Invalid month "${month}". Expected YYYY-MM.`);
  }
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month: string, offset: number): string {
  const [yearText, monthText] = month.split('-');
  const date = new Date(Number(yearText), Number(monthText) - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function statusFor(due: number, paid: number): ChargeStatus {
  if (paid >= due) return 'paid';
  return paid > 0 ? 'partial' : 'unpaid';
}

/**
 * The one statusOf for monthly charges (not specials, which keep statusFor's
 * paid/partial/unpaid): paid > 0 always wins ("دفع"), then a month that
 * hasn't arrived yet ("لم يُستحق بعد"), then a due month with no invoice in
 * effect ("لا توجد فاتورة سارية"), else "لم يدفع". Never produces 'partial'.
 */
function monthlyStatusOf(paid: number, hasFee: boolean, isDue: boolean): ChargeStatus {
  if (paid > 0) return 'paid';
  if (!isDue) return 'not_due';
  if (!hasFee) return 'no_fee';
  return 'unpaid';
}

/**
 * The single source of truth for the start month (rule A): never throws,
 * falls back to the current month if the setting is missing or malformed
 * rather than blocking every screen that reads it.
 */
export async function getStartMonth(): Promise<string> {
  const stored = await getSetting('start_month');
  if (stored && /^\d{4}-(0[1-9]|1[0-2])$/.test(stored)) return stored;
  return currentMonth();
}

/**
 * The single lookup for "what invoice is in effect at month M": the most
 * recent fee_rates row whose effective_from is on or before M, or null if
 * none is. getDueForMonth, ensureChargeWithDb and ensureChargeAllowingNoDue
 * all call this - there is no second copy of the query.
 */
async function getDueForMonthWithDb(
  db: Awaited<ReturnType<typeof getDatabase>>,
  month: string,
): Promise<number | null> {
  assertMonth(month);
  const row = await db.getFirstAsync<{ amount: number }>(
    'SELECT amount FROM fee_rates WHERE effective_from <= ? ORDER BY effective_from DESC LIMIT 1',
    month,
  );
  return row ? row.amount : null;
}

export async function getDueForMonth(month: string): Promise<number | null> {
  const db = await getDatabase();
  return getDueForMonthWithDb(db, month);
}

/**
 * Creates (or finds) the monthly charge row for one apartment/month. Never
 * throws when no invoice is in effect for that month (rule B) - it stores
 * amount_due = 0 instead, so a payment can still be recorded; the status
 * shown to the user is derived separately by monthlyStatusOf, which treats a
 * missing invoice as a neutral "لا توجد فاتورة سارية" rather than an error.
 */
async function ensureChargeWithDb(
  db: Awaited<ReturnType<typeof getDatabase>>,
  apartmentId: number,
  month: string,
): Promise<{ chargeId: number; created: boolean }> {
  assertMonth(month);
  const due = await getDueForMonthWithDb(db, month);

  const result = await db.runAsync(
    `INSERT OR IGNORE INTO charges (apartment_id, type, month, amount_due)
     VALUES (?, 'monthly', ?, ?)`,
    apartmentId,
    month,
    due ?? 0,
  );
  if (result.changes > 0) await markDirty(db);

  const charge = await db.getFirstAsync<{ id: number }>(
    "SELECT id FROM charges WHERE apartment_id = ? AND type = 'monthly' AND month = ?",
    apartmentId,
    month,
  );
  if (!charge) throw new Error(`Could not create or find charge for apartment ${apartmentId}.`);
  return { chargeId: charge.id, created: result.changes > 0 };
}

export async function ensureCharge(apartmentId: number, month: string): Promise<number> {
  const db = await getDatabase();
  const result = await ensureChargeWithDb(db, apartmentId, month);
  return result.chargeId;
}

export async function ensureMonthlyCharges(month = currentMonth()): Promise<number> {
  assertMonth(month);
  const db = await getDatabase();
  const startMonth = await getStartMonth();

  const thisMonth = currentMonth();
  if (startMonth > thisMonth && month <= thisMonth) return 0;

  const apartments = await db.getAllAsync<{ id: number }>(
    'SELECT id FROM apartments WHERE active = 1 ORDER BY number',
  );
  let created = 0;
  for (let cursor = startMonth; cursor <= thisMonth; cursor = shiftMonth(cursor, 1)) {
    // Skip a month with no invoice in effect instead of freezing a 0-due
    // charge for it (rule E): setting a fee later must still be able to
    // update that month's due the first time it is actually used.
    const due = await getDueForMonthWithDb(db, cursor);
    if (due === null) continue;
    for (const apartment of apartments) {
      const result = await ensureChargeWithDb(db, apartment.id, cursor);
      if (result.created) created += 1;
    }
  }
  if (month > thisMonth) {
    const due = await getDueForMonthWithDb(db, month);
    if (due !== null) {
      for (const apartment of apartments) {
        const result = await ensureChargeWithDb(db, apartment.id, month);
        if (result.created) created += 1;
      }
    }
  }
  return created;
}

export async function getChargeSummary(chargeId: number): Promise<ChargeSummary> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{
    id: number;
    apartment_id: number;
    type: 'monthly' | 'special';
    month: string | null;
    special_id: number | null;
    amount_due: number;
    amount_paid: number;
  }>(
    `SELECT c.id, c.apartment_id, c.type, c.month, c.special_id, c.amount_due,
      COALESCE(SUM(CASE WHEN p.deleted = 0 THEN p.amount ELSE 0 END), 0) AS amount_paid
     FROM charges c LEFT JOIN payments p ON p.charge_id = c.id
     WHERE c.id = ? GROUP BY c.id`,
    chargeId,
  );
  if (!row) throw new Error(`Charge ${chargeId} was not found.`);
  const paid = row.amount_paid;
  return {
    chargeId: row.id,
    apartmentId: row.apartment_id,
    type: row.type,
    month: row.month,
    specialId: row.special_id,
    due: row.amount_due,
    paid,
    remaining: Math.max(0, row.amount_due - paid),
    status: statusFor(row.amount_due, paid),
  };
}

export async function getMonthlyApartmentRows(month: string): Promise<MonthlyApartmentRow[]> {
  assertMonth(month);
  const db = await getDatabase();
  const startMonth = await getStartMonth();
  if (month < startMonth) return [];
  const thisMonth = currentMonth();
  const isDue = month <= thisMonth;
  // Charges are only materialized for due months - viewing a future month
  // must never create or require one (rule C).
  if (isDue) await ensureMonthlyCharges(month);
  const liveDue = await getDueForMonthWithDb(db, month);

  const rows = await db.getAllAsync<{
    id: number;
    number: string;
    owner_name: string;
    active: number;
    charge_id: number | null;
    amount_due: number | null;
    paid: number;
  }>(
    `SELECT a.id, a.number, a.owner_name, a.active, c.id AS charge_id, c.amount_due,
      COALESCE(SUM(CASE WHEN p.deleted = 0 THEN p.amount ELSE 0 END), 0) AS paid
     FROM apartments a
     LEFT JOIN charges c ON c.apartment_id = a.id AND c.type = 'monthly' AND c.month = ?
     LEFT JOIN payments p ON p.charge_id = c.id
     WHERE a.active = 1
     GROUP BY a.id, c.id
     ORDER BY a.number`,
    month,
  );
  return rows.map((row) => {
    const hasCharge = row.charge_id !== null;
    // A charge only ever gets created when a fee existed at the time
    // (ensureMonthlyCharges skips no-fee months), so its presence alone
    // means hasFee - no need to re-check the live fee for that case.
    const due = hasCharge ? (row.amount_due ?? 0) : (liveDue ?? 0);
    const hasFee = hasCharge ? true : liveDue !== null;
    const paid = row.paid;
    return {
      apartment: {
        id: row.id,
        number: row.number,
        owner_name: row.owner_name,
        active: row.active,
      },
      summary: {
        chargeId: row.charge_id ?? 0,
        apartmentId: row.id,
        type: 'monthly',
        month,
        specialId: null,
        due,
        paid,
        remaining: Math.max(0, due - paid),
        status: monthlyStatusOf(paid, hasFee, isDue),
      },
    };
  });
}

export async function getApartmentYearPreviews(
  apartmentId: number,
  year: number,
): Promise<ApartmentMonthPreview[]> {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new Error('Year must be a four-digit calendar year.');
  }
  const db = await getDatabase();
  const startMonth = await getStartMonth();
  const thisMonth = currentMonth();
  const charges = await db.getAllAsync<{
    id: number;
    month: string;
    amount_due: number;
    paid: number;
  }>(
    `SELECT c.id, c.month, c.amount_due,
      COALESCE(SUM(CASE WHEN p.deleted = 0 THEN p.amount ELSE 0 END), 0) AS paid
     FROM charges c LEFT JOIN payments p ON p.charge_id = c.id
     WHERE c.apartment_id = ? AND c.type = 'monthly'
       AND c.month >= ? AND c.month <= ?
     GROUP BY c.id ORDER BY c.month`,
    apartmentId,
    `${year}-01`,
    `${year}-12`,
  );
  const chargesByMonth = new Map(charges.map((charge) => [charge.month, charge]));
  const previews: ApartmentMonthPreview[] = [];

  for (let monthNumber = 1; monthNumber <= 12; monthNumber += 1) {
    const month = `${year}-${String(monthNumber).padStart(2, '0')}`;
    // Rule A: months before the start are hidden from due lists. Rule F: a
    // future month is never posted to the account, so it is not a row here
    // even if it already has an advance-payment charge (it still shows in
    // the payments log and the balance, just not as an account row).
    if (month < startMonth || month > thisMonth) continue;

    const existing = chargesByMonth.get(month);
    if (existing) {
      const paid = existing.paid;
      previews.push({
        month,
        chargeId: existing.id,
        due: existing.amount_due,
        paid,
        remaining: Math.max(0, existing.amount_due - paid),
        status: monthlyStatusOf(paid, true, true),
      });
      continue;
    }

    // No charge yet for a due month: show it live from the fee in effect
    // right now rather than silently omitting it (rule B/F) - a due month
    // with no invoice shows as a neutral "لا توجد فاتورة سارية" row.
    const due = await getDueForMonthWithDb(db, month);
    previews.push({
      month,
      chargeId: null,
      due: due ?? 0,
      paid: 0,
      remaining: due ?? 0,
      status: monthlyStatusOf(0, due !== null, true),
    });
  }
  return previews;
}

/**
 * Records a payment for one apartment. With notWritten = true, records a
 * single "not written" mention instead (the apartment is known to have
 * paid something that month, but the amount was never written down on
 * paper): amount is omitted entirely (stored NULL, amount_not_written = 1)
 * rather than invented, and never competes with real payments for a
 * month's remaining due. `amount` is ignored in that case.
 */
export async function recordPayment(
  apartmentId: number,
  months: string[],
  amount: number,
  paidDate = new Date().toISOString().slice(0, 10),
  note = '',
  notWritten = false,
): Promise<PaymentAllocation[]> {
  if (notWritten) {
    const orderedMonths = [...new Set(months)].sort();
    if (orderedMonths.length !== 1) {
      throw new Error('اختر شهراً واحداً فقط لإدخال "غير مسجل".');
    }
    orderedMonths.forEach(assertMonth);
    const month = orderedMonths[0];
    const db = await getDatabase();
    const { chargeId } = await ensureChargeWithDb(db, apartmentId, month);
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'INSERT INTO payments (charge_id, amount, amount_not_written, paid_date, note) VALUES (?, NULL, 1, ?, ?)',
        chargeId,
        paidDate,
        note,
      );
      await markDirty(db);
    });
    return [{ chargeId, month, amount: 0, amountNotWritten: true }];
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  const orderedMonths = [...new Set(months)].sort();
  if (orderedMonths.length === 0) throw new Error('Select at least one month.');
  orderedMonths.forEach(assertMonth);

  const db = await getDatabase();
  const chargeIds = new Map<string, number>();
  for (const month of orderedMonths) {
    const result = await ensureChargeWithDb(db, apartmentId, month);
    chargeIds.set(month, result.chargeId);
  }

  const allocations: PaymentAllocation[] = [];
  await db.withTransactionAsync(async () => {
    const balances: { month: string; chargeId: number; remaining: number }[] = [];
    for (const month of orderedMonths) {
      const chargeId = chargeIds.get(month);
      if (chargeId === undefined) throw new Error(`Charge for ${month} was not found.`);
      const row = await db.getFirstAsync<{ amount_due: number; paid: number }>(
        `SELECT c.amount_due,
          COALESCE(SUM(CASE WHEN p.deleted = 0 THEN p.amount ELSE 0 END), 0) AS paid
         FROM charges c LEFT JOIN payments p ON p.charge_id = c.id
         WHERE c.id = ? GROUP BY c.id`,
        chargeId,
      );
      if (!row) throw new Error(`Charge for ${month} was not found.`);
      balances.push({
        month,
        chargeId,
        remaining: Math.max(0, row.amount_due - row.paid),
      });
    }

    const totalRemaining = balances.reduce((sum, item) => sum + item.remaining, 0);
    if (amount > totalRemaining) {
      throw new Error(`Payment exceeds the remaining amount by ${amount - totalRemaining}.`);
    }

    let unallocated = amount;
    for (const balance of balances) {
      if (unallocated <= 0) break;
      const allocation = Math.min(balance.remaining, unallocated);
      if (allocation <= 0) continue;
      await db.runAsync(
        'INSERT INTO payments (charge_id, amount, paid_date, note) VALUES (?, ?, ?, ?)',
        balance.chargeId,
        allocation,
        paidDate,
        note,
      );
      allocations.push({
        chargeId: balance.chargeId,
        month: balance.month,
        amount: allocation,
      });
      unallocated -= allocation;
    }
    if (allocations.length > 0) await markDirty(db);
  });
  return allocations;
}

/**
 * Looks up one month's due/paid for an apartment directly, without the
 * start_month cutoff getApartmentYearPreviews applies when a month has no
 * charge yet - used by the payment page so it can show (and keep showing,
 * after a payment is saved) months before that cutoff. Read-only: unlike
 * ensureCharge, it never creates a charge row for a month with no fee due.
 */
export async function getApartmentMonthPreview(apartmentId: number, month: string): Promise<ApartmentMonthPreview> {
  assertMonth(month);
  const db = await getDatabase();
  const existing = await db.getFirstAsync<{ id: number; amount_due: number; paid: number }>(
    `SELECT c.id, c.amount_due,
      COALESCE(SUM(CASE WHEN p.deleted = 0 THEN p.amount ELSE 0 END), 0) AS paid
     FROM charges c LEFT JOIN payments p ON p.charge_id = c.id
     WHERE c.apartment_id = ? AND c.type = 'monthly' AND c.month = ?
     GROUP BY c.id`,
    apartmentId,
    month,
  );
  if (existing) {
    return {
      month,
      chargeId: existing.id,
      due: existing.amount_due,
      paid: existing.paid,
      remaining: Math.max(0, existing.amount_due - existing.paid),
      status: statusFor(existing.amount_due, existing.paid),
    };
  }
  const due = await getDueForMonth(month);
  if (due !== null) {
    return { month, chargeId: null, due, paid: 0, remaining: due, status: statusFor(due, 0) };
  }
  return { month, chargeId: null, due: 0, paid: 0, remaining: 0, status: 'unpaid' };
}

/**
 * Splits `amount` into `count` equal shares rounded to cents. The last share
 * absorbs the rounding remainder so the shares always sum to exactly
 * `amount` (a plain amount/count division can drift by a cent either way).
 */
export function splitAmountEqually(amount: number, count: number): number[] {
  const totalCents = Math.round(amount * 100);
  const shareCents = Math.round(totalCents / count);
  const shares: number[] = [];
  let remainingCents = totalCents;
  for (let index = 0; index < count; index += 1) {
    const isLast = index === count - 1;
    const cents = isLast ? remainingCents : shareCents;
    remainingCents -= cents;
    shares.push(cents / 100);
  }
  return shares;
}

/**
 * Records a lump-sum payment for one apartment, split equally across the
 * chosen months regardless of what each month is actually due - unlike
 * recordPayment (which fills each month's own remaining due in order and
 * rejects a total above it), this always accepts the amount as-is and lets
 * a share land short of, exactly on, or over its month's due. Each month's
 * own due is left untouched; ApartmentMonthPreview.due/paid already reflect
 * the result (a surplus or a partial balance) without any extra bookkeeping.
 */
export async function recordSplitPayment(
  apartmentId: number,
  months: string[],
  amount: number,
  paidDate = new Date().toISOString().slice(0, 10),
  note = '',
  notWritten = false,
): Promise<PaymentAllocation[]> {
  if (notWritten) {
    const orderedMonths = [...new Set(months)].sort();
    if (orderedMonths.length !== 1) {
      throw new Error('اختر شهراً واحداً فقط لإدخال "غير مسجل".');
    }
    orderedMonths.forEach(assertMonth);
    const month = orderedMonths[0];
    const db = await getDatabase();
    const { chargeId } = await ensureChargeWithDb(db, apartmentId, month);
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'INSERT INTO payments (charge_id, amount, amount_not_written, paid_date, note) VALUES (?, NULL, 1, ?, ?)',
        chargeId,
        paidDate,
        note,
      );
      await markDirty(db);
    });
    return [{ chargeId, month, amount: 0, amountNotWritten: true }];
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  const orderedMonths = [...new Set(months)].sort();
  if (orderedMonths.length === 0) throw new Error('Select at least one month.');
  orderedMonths.forEach(assertMonth);

  const db = await getDatabase();
  const chargeIds = new Map<string, number>();
  for (const month of orderedMonths) {
    const result = await ensureChargeWithDb(db, apartmentId, month);
    chargeIds.set(month, result.chargeId);
  }

  const shares = splitAmountEqually(amount, orderedMonths.length);
  const allocations: PaymentAllocation[] = [];
  await db.withTransactionAsync(async () => {
    for (let index = 0; index < orderedMonths.length; index += 1) {
      const month = orderedMonths[index];
      const chargeId = chargeIds.get(month);
      if (chargeId === undefined) throw new Error(`Charge for ${month} was not found.`);
      const share = shares[index];
      await db.runAsync(
        'INSERT INTO payments (charge_id, amount, paid_date, note) VALUES (?, ?, ?, ?)',
        chargeId,
        share,
        paidDate,
        note,
      );
      allocations.push({ chargeId, month, amount: share });
    }
    await markDirty(db);
  });
  return allocations;
}

export async function recordSpecialPayment(
  apartmentId: number,
  specialId: number,
  amount: number,
  paidDate = new Date().toISOString().slice(0, 10),
  note = '',
): Promise<number> {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  const db = await getDatabase();
  let paymentId = 0;
  await db.withTransactionAsync(async () => {
    const charge = await db.getFirstAsync<{ id: number; amount_due: number; paid: number }>(
      `SELECT c.id, c.amount_due,
        COALESCE(SUM(CASE WHEN p.deleted = 0 THEN p.amount ELSE 0 END), 0) AS paid
       FROM charges c LEFT JOIN payments p ON p.charge_id = c.id
       WHERE c.apartment_id = ? AND c.type = 'special' AND c.special_id = ?
       GROUP BY c.id`,
      apartmentId,
      specialId,
    );
    if (!charge) throw new Error('Special collection charge was not found.');
    const remaining = Math.max(0, charge.amount_due - charge.paid);
    if (amount > remaining) {
      throw new Error(`Payment exceeds the remaining amount by ${amount - remaining}.`);
    }
    const payment = await db.runAsync(
      'INSERT INTO payments (charge_id, amount, paid_date, note) VALUES (?, ?, ?, ?)',
      charge.id,
      amount,
      paidDate,
      note,
    );
    paymentId = payment.lastInsertRowId;
    await markDirty(db);
  });
  return paymentId;
}

export async function createSpecialCollection(values: {
  title: string;
  amountPerApartment: number;
  date: string;
  period: string;
  note?: string;
}): Promise<number> {
  if (!values.title.trim()) throw new Error('Special collection title is required.');
  if (!Number.isFinite(values.amountPerApartment) || values.amountPerApartment < 0) {
    throw new Error('Special collection amount must be zero or more.');
  }
  assertMonth(values.period);

  const db = await getDatabase();
  let collectionId = 0;
  await db.withTransactionAsync(async () => {
    const collection = await db.runAsync(
      `INSERT INTO special_collections (title, amount_per_apartment, date, period, note)
       VALUES (?, ?, ?, ?, ?)`,
      values.title.trim(),
      values.amountPerApartment,
      values.date,
      values.period,
      values.note ?? '',
    );
    collectionId = collection.lastInsertRowId;
    const apartments = await db.getAllAsync<{ id: number }>(
      'SELECT id FROM apartments WHERE active = 1',
    );
    for (const apartment of apartments) {
      await db.runAsync(
        `INSERT INTO charges (apartment_id, type, special_id, amount_due)
         VALUES (?, 'special', ?, ?)`,
        apartment.id,
        collectionId,
        values.amountPerApartment,
      );
    }
    await markDirty(db);
  });
  return collectionId;
}

/**
 * Monthly collection, per month: the active collection_total adjustment for
 * that month if one exists (the stored, authoritative figure - per-apartment
 * payments are details only and never change it), else the sum of that
 * month's recorded payments (today's live behaviour, unchanged, so ongoing
 * months with no collection_total adjustment keep working exactly as before).
 */
async function getMonthlyCollectedMap(
  db: Awaited<ReturnType<typeof getDatabase>>,
): Promise<Map<string, number>> {
  const payments = await db.getAllAsync<{ month: string; total: number }>(
    `SELECT substr(paid_date, 1, 7) AS month, SUM(amount) AS total
     FROM payments WHERE deleted = 0 GROUP BY substr(paid_date, 1, 7)`,
  );
  const totals = await db.getAllAsync<{ month: string; total: number }>(
    `SELECT month, SUM(amount) AS total FROM adjustments
     WHERE status = 'active' AND type = 'collection_total' GROUP BY month`,
  );
  const map = new Map<string, number>();
  for (const row of payments) map.set(row.month, row.total);
  for (const row of totals) map.set(row.month, row.total); // overrides the payment-sum for that month
  return map;
}

function sumMapWhere(map: Map<string, number>, predicate: (month: string) => boolean): number {
  let total = 0;
  for (const [month, value] of map) if (predicate(month)) total += value;
  return total;
}

/**
 * increase/decrease and, separately, unknown_deduction (its own figure per
 * the staging-ledger rules - never merged into expenses), scoped either to
 * 'all' (unbounded, matches the original all-time dashboard figures), an
 * exact month, or cumulatively 'through' a month. collection_total and
 * closing_reference are excluded here on purpose: collection_total is
 * folded into getMonthlyCollectedMap instead, and closing_reference never
 * affects any balance query at all (it exists purely for paper-vs-computed
 * comparison).
 */
async function getAdjustmentTotals(
  db: Awaited<ReturnType<typeof getDatabase>>,
  scope: { mode: 'all' } | { mode: 'exact' | 'through'; month: string },
): Promise<{ increaseDecrease: number; unknownDeduction: number }> {
  const monthClause = scope.mode === 'all' ? '' : `AND month ${scope.mode === 'through' ? '<=' : '='} ?`;
  const params = scope.mode === 'all' ? [] : [scope.month, scope.month];
  const row = await db.getFirstAsync<{ increase_decrease: number; unknown_deduction: number }>(
    `SELECT
      COALESCE((SELECT SUM(CASE WHEN type = 'increase' THEN amount WHEN type = 'decrease' THEN -amount ELSE 0 END)
                FROM adjustments WHERE status = 'active' ${monthClause}), 0) AS increase_decrease,
      COALESCE((SELECT SUM(amount) FROM adjustments
                WHERE status = 'active' AND type = 'unknown_deduction' ${monthClause}), 0) AS unknown_deduction`,
    ...params,
  );
  return {
    increaseDecrease: row?.increase_decrease ?? 0,
    unknownDeduction: row?.unknown_deduction ?? 0,
  };
}

export async function getDashboardTotals(month: string): Promise<DashboardTotals> {
  assertMonth(month);
  const db = await getDatabase();
  const collectedMap = await getMonthlyCollectedMap(db);
  const totalFromMonths = sumMapWhere(collectedMap, () => true);
  const monthFromMap = collectedMap.get(month) ?? 0;

  const totalAdj = await getAdjustmentTotals(db, { mode: 'all' });
  const monthAdj = await getAdjustmentTotals(db, { mode: 'exact', month });
  const totalExpenses = await db.getFirstAsync<{ total: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE deleted = 0',
  );
  const monthExpenses = await db.getFirstAsync<{ total: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE deleted = 0 AND month = ?',
    month,
  );

  const totalCollected = totalFromMonths + totalAdj.increaseDecrease;
  const monthCollected = monthFromMap + monthAdj.increaseDecrease;
  const totalExpensesValue = totalExpenses?.total ?? 0;

  return {
    totalCollected,
    totalAdjustments: totalAdj.increaseDecrease,
    monthCollected,
    monthAdjustments: monthAdj.increaseDecrease,
    monthExpenses: monthExpenses?.total ?? 0,
    balance: totalCollected - totalExpensesValue - totalAdj.unknownDeduction,
  };
}

/**
 * Cumulative closing through `month`: collection (collection_total override
 * or summed payments, month by month) + increase - decrease - unknown
 * deduction - expenses, all through that month. "opening" for the next
 * month is exactly this value - there is no separately stored opening.
 */
export async function getBalanceThroughMonth(month: string): Promise<number> {
  assertMonth(month);
  const db = await getDatabase();
  const collectedMap = await getMonthlyCollectedMap(db);
  const collectedThroughMonth = sumMapWhere(collectedMap, (m) => m <= month);
  const adj = await getAdjustmentTotals(db, { mode: 'through', month });
  const expenses = await db.getFirstAsync<{ total: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE deleted = 0 AND month <= ?',
    month,
  );
  return (
    collectedThroughMonth
    + adj.increaseDecrease
    - adj.unknownDeduction
    - (expenses?.total ?? 0)
  );
}

export async function getUnpaidForMonth(month: string): Promise<UnpaidCharge[]> {
  assertMonth(month);
  const thisMonth = currentMonth();
  // Rule C/H: a future month is never due, so it is never "لم يدفعوا" -
  // return empty rather than materializing charges for it.
  if (month > thisMonth) return [];
  const startMonth = await getStartMonth();
  if (month < startMonth) return [];
  await ensureMonthlyCharges(month);
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: number;
    apartment_id: number;
    month: string;
    amount_due: number;
    paid: number;
    number: string;
    owner_name: string;
  }>(
    `SELECT c.id, c.apartment_id, c.month, c.amount_due,
      COALESCE(SUM(CASE WHEN p.deleted = 0 THEN p.amount ELSE 0 END), 0) AS paid,
      a.number, a.owner_name
     FROM charges c
     JOIN apartments a ON a.id = c.apartment_id
     LEFT JOIN payments p ON p.charge_id = c.id
     WHERE c.type = 'monthly' AND c.month = ?
     GROUP BY c.id, a.id
     HAVING paid = 0
     ORDER BY a.number`,
    month,
  );
  // A charge only exists here when a fee was in effect when it was created
  // (ensureMonthlyCharges skips no-fee months), so paid = 0 always means
  // "لم يدفع" - never 'partial' (rule D: paid > 0 is always "دفع").
  return rows.map((row) => ({
    chargeId: row.id,
    apartmentId: row.apartment_id,
    type: 'monthly',
    month: row.month,
    specialId: null,
    due: row.amount_due,
    paid: row.paid,
    remaining: Math.max(0, row.amount_due - row.paid),
    status: 'unpaid',
    apartmentNumber: row.number,
    ownerName: row.owner_name,
  }));
}

export async function getUnpaidForSpecial(specialId: number): Promise<UnpaidCharge[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: number;
    apartment_id: number;
    amount_due: number;
    paid: number;
    number: string;
    owner_name: string;
  }>(
    `SELECT c.id, c.apartment_id, c.amount_due,
      COALESCE(SUM(CASE WHEN p.deleted = 0 THEN p.amount ELSE 0 END), 0) AS paid,
      a.number, a.owner_name
     FROM charges c
     JOIN apartments a ON a.id = c.apartment_id
     LEFT JOIN payments p ON p.charge_id = c.id
     WHERE c.type = 'special' AND c.special_id = ?
     GROUP BY c.id, a.id
     HAVING paid < c.amount_due
     ORDER BY a.number`,
    specialId,
  );
  return rows.map((row) => ({
    chargeId: row.id,
    apartmentId: row.apartment_id,
    type: 'special',
    month: null,
    specialId,
    due: row.amount_due,
    paid: row.paid,
    remaining: Math.max(0, row.amount_due - row.paid),
    status: statusFor(row.amount_due, row.paid),
    apartmentNumber: row.number,
    ownerName: row.owner_name,
  }));
}

export async function getMonthlyMatrix(year: number): Promise<MonthlyMatrixRow[]> {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new Error('Year must be a four-digit calendar year.');
  }
  await ensureMonthlyCharges();
  const db = await getDatabase();
  const apartments = await db.getAllAsync<Apartment>(
    'SELECT id, number, owner_name, active FROM apartments ORDER BY number',
  );
  const charges = await db.getAllAsync<{
    id: number;
    apartment_id: number;
    month: string;
    amount_due: number;
    paid: number;
    special_id: number | null;
  }>(
    `SELECT c.id, c.apartment_id, c.month, c.amount_due, c.special_id,
      COALESCE(SUM(CASE WHEN p.deleted = 0 THEN p.amount ELSE 0 END), 0) AS paid
     FROM charges c LEFT JOIN payments p ON p.charge_id = c.id
     WHERE c.type = 'monthly' AND c.month >= ? AND c.month <= ?
     GROUP BY c.id`,
    `${year}-01`,
    `${year}-12`,
  );
  const byApartmentMonth = new Map(
    charges.map((charge) => [`${charge.apartment_id}:${charge.month}`, charge]),
  );

  return apartments.map((apartment) => {
    const months: Record<string, ChargeSummary | null> = {};
    for (let monthNumber = 1; monthNumber <= 12; monthNumber += 1) {
      const month = `${year}-${String(monthNumber).padStart(2, '0')}`;
      const charge = byApartmentMonth.get(`${apartment.id}:${month}`);
      months[month] = charge
        ? {
            chargeId: charge.id,
            apartmentId: charge.apartment_id,
            type: 'monthly',
            month,
            specialId: null,
            due: charge.amount_due,
            paid: charge.paid,
            remaining: Math.max(0, charge.amount_due - charge.paid),
            status: statusFor(charge.amount_due, charge.paid),
          }
        : null;
    }
    return { apartment, months };
  });
}

export function getMonthAfter(month: string, offset: number): string {
  assertMonth(month);
  return shiftMonth(month, offset);
}
