import { getDatabase, markDirty } from './schema';
import { listApartments } from './apartments';
import { recordSplitPayment } from '../services/billing';

const FIX_DONE_KEY = 'staging_seed_phase2_fix_applied';

interface MonthFix {
  n: number;
  calendar: string;
  priorMonth: number;
  knownPayments: Record<string, number>;
}

// Correction of stagingSeedPhase2.ts's months 2,3,5,6,7,8,9 (month 1 and
// month 4 are unaffected - month 1 genuinely used "amount not written" on
// the paper ledger, and month 4 needs one more clarification before it can
// be corrected the same way). The owner's own ledger makes clear that for
// these months, a bare-listed apartment (no amount written next to it) paid
// the standard monthly fee (400 EGP) that month - it does NOT mean "not
// written"/unknown, as stagingSeedPhase2.ts wrongly assumed. An apartment
// listed bare AND with an extra note (e.g. "203 (100 old balance)") paid
// 400 + that extra. An apartment with only a lump-sum note (e.g. "403, six
// months, 2400") is not in the bare list and paid only that lump sum.
// Verified against the ledger's own written arithmetic for every one of
// these 7 months (each sums to exactly the already-stored collection_total
// for that month, e.g. month 3: 4800 + 2400 + 100 = 7300).
const MONTHS: MonthFix[] = [
  {
    n: 2,
    calendar: '2026-02',
    priorMonth: 1,
    knownPayments: {
      102: 400, 104: 400, 201: 400, 202: 400, 203: 500, 301: 400, 302: 400,
      303: 400, 304: 400, 501: 400, 502: 400, 503: 400, 504: 400,
    },
  },
  {
    n: 3,
    calendar: '2026-03',
    priorMonth: 2,
    knownPayments: {
      102: 400, 104: 400, 201: 400, 202: 400, 203: 500, 204: 400, 301: 400,
      302: 400, 303: 400, 403: 2400, 501: 400, 503: 400, 504: 400,
    },
  },
  {
    n: 5,
    calendar: '2026-05',
    priorMonth: 4,
    knownPayments: {
      102: 400, 104: 400, 202: 400, 203: 500, 301: 400, 302: 400, 303: 400,
      304: 800, 404: 4000, 501: 400, 502: 800, 503: 400,
    },
  },
  {
    n: 6,
    calendar: '2026-06',
    priorMonth: 5,
    knownPayments: {
      102: 400, 104: 400, 201: 400, 202: 400, 203: 500, 204: 400, 301: 400,
      302: 400, 501: 400, 502: 400, 503: 400, 504: 400,
    },
  },
  {
    n: 7,
    calendar: '2026-07',
    priorMonth: 6,
    knownPayments: {
      101: 1200, 102: 400, 104: 400, 201: 400, 202: 400, 203: 900, 204: 400,
      301: 400, 302: 400, 303: 400, 501: 400, 502: 400, 503: 400, 504: 400,
    },
  },
  {
    n: 8,
    calendar: '2026-08',
    priorMonth: 7,
    knownPayments: {
      102: 400, 104: 400, 201: 400, 202: 400, 203: 500, 301: 400, 302: 400,
      303: 400, 304: 1200, 501: 400, 502: 400, 503: 400, 504: 400,
    },
  },
  {
    n: 9,
    calendar: '2026-09',
    priorMonth: 8,
    knownPayments: {
      102: 400, 104: 400, 201: 400, 202: 400, 203: 400, 204: 800, 302: 400,
      303: 400, 501: 400, 502: 400, 503: 400, 504: 400,
    },
  },
];

const CORRECTED_MONTHS = new Set(MONTHS.map((m) => m.calendar));

/**
 * One-time repair of stagingSeedPhase2.ts's mistaken "bare apartment =
 * not written" reading for months 2, 3, 5, 6, 7, 8 and 9 (month 1 was
 * correct as-is; month 4 is intentionally left alone pending one more
 * clarification). Voids every payment row stagingSeedPhase2.ts wrote for
 * these months via the same soft-delete the app's own payment-delete
 * button uses, then re-enters the corrected amounts via recordSplitPayment -
 * exactly as the owner fixing a mistaken entry by hand would. Guarded by
 * its own settings flag so it runs once.
 */
export async function applyStagingSeedPhase2Fix(): Promise<void> {
  const db = await getDatabase();
  const done = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', FIX_DONE_KEY);
  if (done?.value === '1') return;

  const placeholders = [...CORRECTED_MONTHS].map(() => '?').join(', ');
  const wrongRows = await db.getAllAsync<{ id: number }>(
    `SELECT p.id FROM payments p
     JOIN charges c ON c.id = p.charge_id
     WHERE c.type = 'monthly' AND c.month IN (${placeholders}) AND p.deleted = 0`,
    ...CORRECTED_MONTHS,
  );
  for (const row of wrongRows) {
    await db.runAsync('UPDATE payments SET deleted = 1 WHERE id = ?', row.id);
  }

  const apartments = await listApartments(true);
  const apartmentByNumber = new Map(apartments.map((a) => [a.number, a]));

  for (const m of MONTHS) {
    for (const [number, amount] of Object.entries(m.knownPayments)) {
      const apartment = apartmentByNumber.get(number);
      if (!apartment) throw new Error(`Staging seed phase 2 fix: apartment ${number} not found.`);
      await recordSplitPayment(
        apartment.id,
        [m.calendar],
        amount,
        `${m.calendar}-05`,
        `دفعة شهر ${m.n} (تحصيل عن شهر ${m.priorMonth}، من السجل الورقي، مصححة)`,
      );
    }
  }

  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = '1'`,
    FIX_DONE_KEY,
  );
  await markDirty(db);
}
