import { getDatabase, markDirty } from './schema';
import { addApartment, listApartments } from './apartments';
import { setFeeRate } from './fees';
import { setSetting } from './settings';
import { addExpense, listExpenseCategories } from './expenses';
import { addAdjustment } from './adjustments';
import { ensureMonthlyCharges, getBalanceThroughMonth, recordSplitPayment } from '../services/billing';

const SEED_DONE_KEY = 'staging_seed_applied';

const APARTMENT_NUMBERS = [
  '101', '102', '103', '104',
  '201', '202', '203', '204',
  '301', '302', '303', '304',
  '401', '402', '403', '404',
  '501', '502', '503', '504',
];

const CATEGORY_ORDER = ['مرتب الحارس', 'القمامة', 'المنظفات', 'الكهرباء', 'المياه', 'صيانة', 'أخرى'];

interface MonthSeed {
  n: number;
  calendar: string;
  collection: number;
  expenses: [number, number, number, number, number, number, number];
  unknown: number;
  closingPaper: number;
  knownPayments?: Record<string, number>;
  notWrittenApartments?: string[];
}

// Months 1-10, from the paper ledger. Month N = calendar 2026-0N (month 1's
// opening of 9190 is carried forward via a plain 'increase' adjustment dated
// just before 2026-01 - there is no "month 0" in this data model).
const MONTHS: MonthSeed[] = [
  {
    n: 1,
    calendar: '2026-01',
    collection: 9450,
    expenses: [2500, 150, 150, 200, 2040, 0, 0],
    unknown: 2000,
    closingPaper: 11600,
    // Known amounts: 6250 total. Remaining 9450 - 6250 = 3200 is the
    // "مبلغ غير موزع" (unattributed amount) - informational only, never
    // changes the stored collection_total above. Apartments not listed
    // here at all (102, 103, 203, 401, 402, 403, 404) get no payment row.
    knownPayments: { 101: 1200, 502: 800, 304: 800, 202: 3450 },
    notWrittenApartments: ['104', '201', '204', '301', '302', '303', '501', '503', '504'],
  },
  { n: 2, calendar: '2026-02', collection: 7300, expenses: [2500, 150, 150, 600, 1190, 825, 680], unknown: 0, closingPaper: 12805 },
  { n: 3, calendar: '2026-03', collection: 7300, expenses: [2500, 150, 150, 200, 1191, 0, 1200], unknown: 1014, closingPaper: 13700 },
  { n: 4, calendar: '2026-04', collection: 8100, expenses: [2500, 150, 150, 400, 0, 0, 0], unknown: 0, closingPaper: 18600 },
  { n: 5, calendar: '2026-05', collection: 9300, expenses: [2500, 150, 0, 400, 0, 750, 770], unknown: 0, closingPaper: 23330 },
  { n: 6, calendar: '2026-06', collection: 4900, expenses: [2500, 150, 150, 400, 2535, 0, 200], unknown: 0, closingPaper: 22295 },
  { n: 7, calendar: '2026-07', collection: 6900, expenses: [2500, 150, 150, 400, 2690, 750, 6910], unknown: 240, closingPaper: 15405 },
  { n: 8, calendar: '2026-08', collection: 6100, expenses: [2500, 150, 150, 0, 1745, 0, 3500], unknown: 0, closingPaper: 13460 },
  { n: 9, calendar: '2026-09', collection: 5200, expenses: [2500, 150, 150, 200, 0, 0, 0], unknown: 0, closingPaper: 15660 },
  { n: 10, calendar: '2026-10', collection: 5200, expenses: [2500, 150, 150, 200, 0, 750, 0], unknown: 0, closingPaper: 17110 },
];

/**
 * One-time, owner-approved staging seed: 20 apartment records and 10 months
 * (2026-01..2026-10) of the paper ledger's month-level figures (collection
 * total, 7-category expense breakdown, unknown deduction, paper closing for
 * comparison), entered through the same service functions the forms use -
 * addApartment, setFeeRate, setSetting, addExpense, addAdjustment,
 * ensureMonthlyCharges - never raw SQL. Guarded by a settings flag so it
 * only ever runs once; a later real payment or expense the owner enters by
 * hand must never be touched by this running again.
 *
 * Deliberately NOT included here: per-apartment payments / "not written"
 * entries for these months. The source data for that layer is internally
 * contradictory for month 1 (two different apartment lists given for it)
 * and only partially specified for months 2-10, so it is left for a
 * follow-up once that is resolved - this seed only writes the month-level
 * figures, which are fully specified and internally consistent (every
 * month's computed closing was verified by hand and by a dry run against a
 * copy of the real file to match the paper closing exactly before this
 * code was written).
 */
export async function applyStagingSeed(): Promise<void> {
  const db = await getDatabase();
  const done = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', SEED_DONE_KEY);
  if (done?.value === '1') return;

  const existingApartments = await listApartments(true);
  const apartmentByNumber = new Map(existingApartments.map((a) => [a.number, a]));
  for (const number of APARTMENT_NUMBERS) {
    if (!apartmentByNumber.has(number)) {
      await addApartment(number, '');
    }
  }
  const allApartments = await listApartments(true);
  for (const apartment of allApartments) apartmentByNumber.set(apartment.number, apartment);

  await setFeeRate('2026-01', 400);
  await setSetting('start_month', '2026-01');
  await ensureMonthlyCharges();

  const categories = await listExpenseCategories(true);
  const categoryIdByName = new Map(categories.map((c) => [c.name, c.id]));
  const missing = CATEGORY_ORDER.filter((name) => !categoryIdByName.has(name));
  if (missing.length > 0) {
    throw new Error(`Staging seed: missing expense categories: ${missing.join(', ')}.`);
  }

  await addAdjustment({
    type: 'increase',
    amount: 9190,
    reason: 'رصيد مرحل قبل بدء السجل الإلكتروني (الرصيد الافتتاحي لشهر 1)',
    adjustmentDate: '2025-12-31',
    month: '2025-12',
  });

  for (const m of MONTHS) {
    await addAdjustment({
      type: 'collection_total',
      amount: m.collection,
      reason: `تحصيل شهر ${m.n} (من السجل الورقي)`,
      adjustmentDate: `${m.calendar}-01`,
      month: m.calendar,
    });

    for (let i = 0; i < CATEGORY_ORDER.length; i += 1) {
      const amount = m.expenses[i];
      if (!amount) continue;
      const categoryId = categoryIdByName.get(CATEGORY_ORDER[i]);
      if (categoryId === undefined) continue;
      await addExpense({
        category_id: categoryId,
        amount,
        expense_date: `${m.calendar}-10`,
        month: m.calendar,
        note: '',
        special_id: null,
      });
    }

    if (m.unknown > 0) {
      await addAdjustment({
        type: 'unknown_deduction',
        amount: m.unknown,
        reason: 'خصم غير معروف (من السجل الورقي)',
        adjustmentDate: `${m.calendar}-28`,
        month: m.calendar,
      });
    }

    await addAdjustment({
      type: 'closing_reference',
      amount: m.closingPaper,
      reason: 'الرصيد الختامي حسب الورق (للمقارنة فقط)',
      adjustmentDate: `${m.calendar}-28`,
      month: m.calendar,
    });

    const computedClosing = await getBalanceThroughMonth(m.calendar);
    if (computedClosing !== m.closingPaper) {
      throw new Error(
        `Staging seed: month ${m.n} (${m.calendar}) computed closing ${computedClosing} `
        + `does not match the paper closing ${m.closingPaper}. Stopped without adjusting any value.`,
      );
    }

    // Per-apartment detail for this month, if resolved. These never change
    // collection_total above (payments are detail only) - recordSplitPayment
    // is used even for a single month because it never caps at that month's
    // due amount the way recordPayment does, and these paper amounts are not
    // bound by the current fee schedule.
    if (m.knownPayments) {
      for (const [number, amount] of Object.entries(m.knownPayments)) {
        const apartment = apartmentByNumber.get(number);
        if (!apartment) throw new Error(`Staging seed: apartment ${number} not found.`);
        await recordSplitPayment(
          apartment.id,
          [m.calendar],
          amount,
          `${m.calendar}-05`,
          `دفعة شهر ${m.n} (من السجل الورقي)`,
        );
      }
    }
    if (m.notWrittenApartments) {
      for (const number of m.notWrittenApartments) {
        const apartment = apartmentByNumber.get(number);
        if (!apartment) throw new Error(`Staging seed: apartment ${number} not found.`);
        await recordSplitPayment(
          apartment.id,
          [m.calendar],
          0,
          `${m.calendar}-05`,
          `شهر ${m.n} - غير مسجل (من السجل الورقي)`,
          true,
        );
      }
    }
  }

  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = '1'`,
    SEED_DONE_KEY,
  );
  await markDirty(db);
}
