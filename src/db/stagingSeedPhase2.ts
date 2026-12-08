import { getDatabase, markDirty } from './schema';
import { listApartments } from './apartments';
import { recordSplitPayment } from '../services/billing';

const SEED_DONE_KEY = 'staging_seed_phase2_applied';

interface MonthApartments {
  n: number;
  calendar: string;
  priorMonth: number;
  knownPayments: Record<string, number>;
  notWrittenApartments: string[];
}

// Per-apartment detail for months 2-9, from the paper ledger's "Collection by
// apartment per month" list. Each bullet's own leading number is the storage
// month (no offset) - the "(for month N-1)" annotation is note text only, per
// the owner's explicit clarification. Month 1 was already seeded by
// stagingSeed.ts; month 10 has no apartment breakdown in the source.
// An apartment not listed at all for a month gets no payment row ("-" in the
// UI). A bare-listed apartment with no amount is "not written". A lump sum
// mentioned with no apartment (month 2's "+2000") is informational only - it
// is already reflected in that month's stored collection_total and is never
// assigned to an apartment.
const MONTHS: MonthApartments[] = [
  {
    n: 2,
    calendar: '2026-02',
    priorMonth: 1,
    knownPayments: { 203: 100 },
    notWrittenApartments: ['102', '201', '202', '301', '302', '303', '304', '501', '502', '503', '504'],
  },
  {
    n: 3,
    calendar: '2026-03',
    priorMonth: 2,
    knownPayments: { 403: 2400, 203: 100 },
    notWrittenApartments: ['102', '104', '201', '202', '204', '301', '302', '303', '501', '503', '504'],
  },
  {
    n: 4,
    calendar: '2026-04',
    priorMonth: 3,
    // 201 and 504: owner confirmed 800 EGP each (not a shared/split 800).
    knownPayments: { 101: 1200, 103: 100, 304: 800, 204: 400, 201: 800, 504: 800 },
    notWrittenApartments: ['104', '202', '203', '301', '302', '303', '501', '503'],
  },
  {
    n: 5,
    calendar: '2026-05',
    priorMonth: 4,
    knownPayments: { 304: 800, 502: 800, 404: 4000, 203: 100 },
    notWrittenApartments: ['102', '104', '202', '301', '302', '303', '501', '503'],
  },
  {
    n: 6,
    calendar: '2026-06',
    priorMonth: 5,
    knownPayments: { 203: 100 },
    notWrittenApartments: ['102', '104', '201', '202', '204', '301', '302', '501', '502', '503', '504'],
  },
  {
    n: 7,
    calendar: '2026-07',
    priorMonth: 6,
    // 203 paid 400 + 100 on paper - recorded as one combined 500 row.
    knownPayments: { 101: 1200, 203: 500 },
    notWrittenApartments: ['102', '104', '201', '202', '204', '301', '302', '303', '501', '502', '503', '504'],
  },
  {
    n: 8,
    calendar: '2026-08',
    priorMonth: 7,
    knownPayments: { 304: 1200, 203: 100 },
    notWrittenApartments: ['102', '104', '201', '202', '301', '302', '303', '501', '502', '503', '504'],
  },
  {
    n: 9,
    calendar: '2026-09',
    priorMonth: 8,
    knownPayments: { 204: 400 },
    notWrittenApartments: ['102', '104', '201', '202', '203', '302', '303', '501', '502', '503', '504'],
  },
];

/**
 * One-time, owner-approved continuation of stagingSeed.ts: per-apartment
 * payment detail for months 2-9 (month 1 was already seeded; month 10 has no
 * apartment breakdown in the source). Guarded by its own settings flag, and
 * deliberately kept in its own function/file so it can never re-run
 * stagingSeed.ts's already-applied month-level figures (collection_total,
 * expenses, unknown_deduction, closing_reference), which are not idempotent.
 */
export async function applyStagingSeedPhase2(): Promise<void> {
  const db = await getDatabase();
  const done = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', SEED_DONE_KEY);
  if (done?.value === '1') return;

  const apartments = await listApartments(true);
  const apartmentByNumber = new Map(apartments.map((a) => [a.number, a]));

  for (const m of MONTHS) {
    for (const [number, amount] of Object.entries(m.knownPayments)) {
      const apartment = apartmentByNumber.get(number);
      if (!apartment) throw new Error(`Staging seed phase 2: apartment ${number} not found.`);
      await recordSplitPayment(
        apartment.id,
        [m.calendar],
        amount,
        `${m.calendar}-05`,
        `دفعة شهر ${m.n} (تحصيل عن شهر ${m.priorMonth}، من السجل الورقي)`,
      );
    }
    for (const number of m.notWrittenApartments) {
      const apartment = apartmentByNumber.get(number);
      if (!apartment) throw new Error(`Staging seed phase 2: apartment ${number} not found.`);
      await recordSplitPayment(
        apartment.id,
        [m.calendar],
        0,
        `${m.calendar}-05`,
        `شهر ${m.n} - غير مسجل (تحصيل عن شهر ${m.priorMonth}، من السجل الورقي)`,
        true,
      );
    }
  }

  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = '1'`,
    SEED_DONE_KEY,
  );
  await markDirty(db);
}
