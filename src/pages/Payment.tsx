import { SectionHeader } from '@/components/ui/SectionHeader';
import { formatDate } from '@/utils/format';
import { AppText } from '@/components/ui/AppText';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { MaterialIcons } from '@/components/ui/Icon';
import { Pressable, StyleSheet, View } from '@/rn';

import { listApartmentPayments, softDeletePayment, type ApartmentPayment } from '@/db/payments';
import { listApartments, type Apartment } from '@/db/apartments';
import {
  getApartmentMonthPreview,
  recordSplitPayment,
  splitAmountEqually,
  type ApartmentMonthPreview,
} from '@/services/billing';
import { BigButton } from '@/components/ui/BigButton';
import { BackButton } from '@/components/ui/BackButton';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { formatMoney, MoneyText } from '@/components/ui/MoneyText';
import { ScreenTitle } from '@/components/ui/ScreenTitle';
import { theme } from '@/components/ui/theme';
import { getMonthLabel } from '@/components/ui/MonthPicker';
import { arabicErrorMessage } from '@/services/errors';

function localToday(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// The payment form accepts any year from START_YEAR up to MAX_YEAR: the
// earlier-year arrow is disabled only at START_YEAR, the later-year arrow
// only at MAX_YEAR (a sanity backstop, not tied to today's date).
const START_YEAR = 2026;
const MAX_YEAR = 2035;

/** Keeps digits and a single decimal point (a trailing "." while typing is allowed). */
function sanitizeAmount(value: string): string {
  const firstDot = value.indexOf('.');
  if (firstDot === -1) return value.replace(/\D/g, '');
  const head = value.slice(0, firstDot + 1).replace(/[^\d.]/g, '');
  const tail = value.slice(firstDot + 1).replace(/\D/g, '');
  return head + tail;
}

function monthNameOnly(month: string): string {
  return getMonthLabel(month).split(' ')[0] ?? month;
}

interface MonthDisplay {
  label: string;
  color: string;
}

/**
 * Display-only mapping from a month's due/paid amounts to a status label -
 * does not touch the underlying due/paid/status computation in billing.ts.
 * due <= 0 means getDueForMonth found no invoice in effect for that month
 * (see getApartmentMonthPreview/fillYearMonths): such a month is never
 * blocked, so a payment can still land on it - "مسجل" if something was
 * paid, "لا توجد فاتورة سارية" (neutral grey, not an error) otherwise.
 * Never shows "مدفوع" when paid is 0. A surplus (paid > due) always shows
 * as "مع زيادة", even for a future month, since the overpaid amount is the
 * more useful fact to surface. formatMoney already appends "ج" - never
 * append a literal "ج" after it (that was this file's "ج ج" bug).
 */
function monthDisplay(preview: ApartmentMonthPreview, todayMonth: string): MonthDisplay {
  if (preview.due <= 0) {
    if (preview.paid > 0) {
      return { label: `مسجل ${formatMoney(preview.paid)}`, color: theme.colors.text };
    }
    return { label: 'لا توجد فاتورة سارية', color: theme.colors.muted };
  }
  if (preview.paid <= 0) {
    return { label: 'لم يدفع', color: theme.colors.danger };
  }
  if (preview.paid < preview.due) {
    return { label: `جزئي - المتبقي ${formatMoney(preview.due - preview.paid)}`, color: theme.colors.warning };
  }
  if (preview.paid > preview.due) {
    return { label: `مدفوع مع زيادة ${formatMoney(preview.paid - preview.due)}`, color: theme.colors.success };
  }
  if (preview.month > todayMonth) {
    return { label: 'مدفوع مقدماً', color: theme.colors.success };
  }
  return { label: 'مدفوع', color: theme.colors.success };
}

/**
 * Builds all 12 calendar months of a year directly from
 * getApartmentMonthPreview, month by month - that function already has no
 * start_month cutoff and already falls back to due=0 when no invoice is in
 * effect, so every month is always included and never blocks the grid.
 */
async function fillYearMonths(apartmentId: number, year: number): Promise<ApartmentMonthPreview[]> {
  const full: ApartmentMonthPreview[] = [];
  for (let monthNumber = 1; monthNumber <= 12; monthNumber += 1) {
    const month = `${year}-${String(monthNumber).padStart(2, '0')}`;
    full.push(await getApartmentMonthPreview(apartmentId, month));
  }
  return full;
}

export default function PaymentScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const apartmentId = Number(searchParams.get('apartmentId'));
  const initialMonth = searchParams.get('month') ?? localToday().slice(0, 7);
  const [apartment, setApartment] = useState<Apartment | null>(null);
  const [year, setYear] = useState(() => {
    const routeYear = Number(initialMonth.slice(0, 4));
    return Number.isInteger(routeYear) && routeYear >= START_YEAR ? routeYear : START_YEAR;
  });
  const todayMonth = localToday().slice(0, 7);
  const [months, setMonths] = useState<ApartmentMonthPreview[]>([]);
  const [selectedMonths, setSelectedMonths] = useState<string[]>([initialMonth]);
  const initialAmount = Number(searchParams.get('amount'));
  const [amount, setAmount] = useState(Number.isFinite(initialAmount) && initialAmount > 0 ? String(initialAmount) : '');
  const [paidDate, setPaidDate] = useState(localToday());
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<ApartmentPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ApartmentPayment | null>(null);

  const load = async (clearSelection = false) => {
    setLoading(true);
    setError(null);
    try {
      if (!Number.isInteger(apartmentId) || apartmentId < 1) {
        throw new Error('رقم الشقة غير صحيح.');
      }
      const apartments = await listApartments(true);
      setApartment(apartments.find((item) => item.id === apartmentId) ?? null);
      const [filled, payments] = await Promise.all([
        fillYearMonths(apartmentId, year),
        listApartmentPayments(apartmentId),
      ]);
      setMonths(filled);
      setHistory(payments);
      const validSelections = clearSelection
        ? []
        : selectedMonths.filter((month) =>
            filled.some((preview) => preview.month === month),
          );
      const selectionChanged = clearSelection || validSelections.length !== selectedMonths.length;
      if (selectionChanged) setSelectedMonths(validSelections);
      if (amount === '') {
        const total = filled
          .filter((preview) => validSelections.includes(preview.month))
          .reduce((sum, preview) => sum + preview.remaining, 0);
        setAmount(total === 0 ? '' : String(total));
      }
    } catch (loadError) {
      setError(arabicErrorMessage(loadError, 'تعذر تحميل بيانات الدفع. حاول مرة أخرى.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // This async load is keyed by route apartment/year; changing a checked month must not reload the form.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apartmentId, year]);

  const selectedBalance = useMemo(
    () =>
      months
        .filter((preview) => selectedMonths.includes(preview.month))
        .reduce((total, preview) => total + preview.remaining, 0),
    [months, selectedMonths],
  );

  const toggleMonth = (month: string) => {
    setSuccess(null);
    setSelectedMonths((current) => {
      const next = current.includes(month)
        ? current.filter((value) => value !== month)
        : [...current, month];
      // Default the amount to the selected months' total remaining due only
      // while the field is empty; once the operator types a value, toggling
      // another month never overwrites it.
      if (next.length === 0) {
        setAmount('');
      } else if (amount === '') {
        const nextTotal = months
          .filter((preview) => next.includes(preview.month))
          .reduce((total, preview) => total + preview.remaining, 0);
        setAmount(nextTotal === 0 ? '' : String(nextTotal));
      }
      return next;
    });
  };

  const changeYear = (delta: number) => {
    const nextYear = year + delta;
    if (nextYear < START_YEAR || nextYear > MAX_YEAR) return;
    setSelectedMonths([]);
    setAmount('');
    setYear(nextYear);
  };

  // Split preview: the entered total divided equally across the selected
  // months (splitAmountEqually - same helper recordSplitPayment uses, so the
  // preview always matches what gets saved), each shown against its own due.
  const allocation = useMemo(() => {
    const parsed = Number(amount);
    const total = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    const selectedPreviews = months.filter((preview) => selectedMonths.includes(preview.month));
    if (total <= 0 || selectedPreviews.length === 0) {
      return { rows: [] as { month: string; share: number; result: string }[], total: 0 };
    }
    const shares = splitAmountEqually(total, selectedPreviews.length);
    const rows = selectedPreviews.map((preview, index) => {
      const share = shares[index];
      let result: string;
      if (preview.due <= 0) result = `مسجل ${formatMoney(share)}`;
      else if (share < preview.due) result = `جزئي - المتبقي ${formatMoney(preview.due - share)}`;
      else if (share > preview.due) result = `زيادة ${formatMoney(share - preview.due)}`;
      else result = 'مدفوع';
      return { month: preview.month, share, result };
    });
    return { rows, total: shares.reduce((sum, value) => sum + value, 0) };
  }, [amount, months, selectedMonths]);

  const save = async () => {
    const paymentAmount = Number(amount);
    if (selectedMonths.length === 0) {
      setError('اختر شهراً واحداً على الأقل.');
      return;
    }
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      setError('اكتب مبلغاً أكبر من صفر.');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      // One call per selected month, inside recordSplitPayment's own
      // transaction: the existing recordPayment can't take one arbitrary
      // total split evenly (it fills each month's own due in order and
      // blocks an amount above the remaining balance), so this adds a
      // sibling function in billing.ts rather than changing recordPayment's
      // signature or behavior for its other callers.
      const allocations = await recordSplitPayment(apartmentId, selectedMonths, paymentAmount, paidDate, note.trim());
      const monthsLabel = allocations.map((item) => getMonthLabel(item.month)).join('، ');
      setSuccess(`تم تسجيل ${formatMoney(paymentAmount)} عن ${monthsLabel}.`);
      setSelectedMonths([]);
      setAmount('');
      setNote('');
      await load(true);
    } catch (saveError) {
      setError(arabicErrorMessage(saveError, 'تعذر تسجيل الدفعة. تحقق من المبلغ والشهور المحددة.'));
    } finally {
      setSaving(false);
    }
  };

  const deletePayment = async () => {
    if (!pendingDelete) return;
    try {
      await softDeletePayment(pendingDelete.id);
      setPendingDelete(null);
      setSuccess('تم حذف الدفعة من السجل.');
      await load();
    } catch (deleteError) {
      setError(arabicErrorMessage(deleteError, 'تعذر حذف الدفعة. حاول مرة أخرى.'));
      setPendingDelete(null);
    }
  };

  return (
    <>
      <View style={styles.container}>
        <BackButton onPress={() => navigate(-1)} label="رجوع" />
        <ScreenTitle
          title="تسجيل دفعة"
          subtitle={apartment ? `شقة ${apartment.number}${apartment.owner_name ? ` - ${apartment.owner_name}` : ''}` : ''}
        />
        <View style={styles.form}>
          <View className="payment-amount-row" style={styles.amountRow}>
            <View style={styles.amountField}>
              <FormField
                label="المبلغ الإجمالي"
                value={amount}
                onChangeText={(value) => {
                  setAmount(sanitizeAmount(value));
                  setSuccess(null);
                }}
                keyboardType="decimal-pad"
                placeholder="اكتب المبلغ الإجمالي"
              />
            </View>
            <View style={styles.remainingBox}>
              <AppText style={styles.remainingLabel}>المتبقي للشهور المحددة</AppText>
              <AppText style={styles.remainingValue}>{formatMoney(selectedBalance)}</AppText>
            </View>
          </View>
          <Card style={styles.yearCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="السنة السابقة"
              accessibilityState={{ disabled: year <= START_YEAR }}
              disabled={year <= START_YEAR}
              onPress={() => changeYear(-1)}
              style={[styles.yearArrow, year <= START_YEAR && styles.yearArrowDisabled]}>
              <MaterialIcons name="chevron-right" size={theme.sizes.iconLarge} color={year <= START_YEAR ? theme.colors.muted : theme.colors.primary} />
            </Pressable>
            <AppText style={styles.yearText}>{year}</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="السنة التالية"
              accessibilityState={{ disabled: year >= MAX_YEAR }}
              disabled={year >= MAX_YEAR}
              onPress={() => changeYear(1)}
              style={[styles.yearArrow, year >= MAX_YEAR && styles.yearArrowDisabled]}>
              <MaterialIcons name="chevron-left" size={theme.sizes.iconLarge} color={year >= MAX_YEAR ? theme.colors.muted : theme.colors.primary} />
            </Pressable>
          </Card>
          <SectionHeader title="اختر شهراً أو أكثر" />
          {loading ? <AppText style={styles.message}>جارٍ تحميل الشهور وسجل الدفعات...</AppText> : null}
          {months.length > 0 ? (
            <View className="month-picker-grid" style={styles.monthGrid}>
              {months.map((preview) => {
                const checked = selectedMonths.includes(preview.month);
                const display = monthDisplay(preview, todayMonth);
                return (
                  <Pressable
                    key={preview.month}
                    className="month-picker-cell"
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() => toggleMonth(preview.month)}
                    style={styles.monthCellPressable}>
                    <View style={[styles.monthCell, checked && styles.monthCellSelected]}>
                      <AppText style={styles.monthCellName} numberOfLines={1}>{monthNameOnly(preview.month)}</AppText>
                      <AppText style={[styles.monthCellStatus, { color: display.color }]} numberOfLines={1}>
                        {display.label}
                      </AppText>
                      {checked ? (
                        <View style={styles.monthCellCheck}>
                          <MaterialIcons name="check-circle" size={theme.sizes.iconSmall} color={theme.colors.primary} />
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {allocation.rows.length > 0 ? (
            <View style={styles.previewBox}>
              <AppText style={styles.previewTitle}>توزيع المبلغ على الشهور المختارة</AppText>
              {allocation.rows.map((row) => (
                <AppText key={row.month} style={styles.previewLine}>
                  {getMonthLabel(row.month)}: {formatMoney(row.share)} — {row.result}
                </AppText>
              ))}
              <AppText style={styles.previewTotal}>الإجمالي: {formatMoney(allocation.total)}</AppText>
            </View>
          ) : null}
          <SectionHeader title="بيانات الدفع" />
          <FormField
            label="تاريخ الدفع"
            value={paidDate}
            onChangeText={setPaidDate}
            placeholder="مثال: 2026-01-31"
          />
          <FormField
            label="ملاحظة (اختياري)"
            value={note}
            onChangeText={setNote}
            placeholder="اكتب ملاحظة"
          />
          {error ? <AppText style={styles.error}>{error}</AppText> : null}
          {success ? <AppText style={styles.success}>{success}</AppText> : null}
          <BigButton
            title={saving ? 'جارٍ تسجيل الدفع...' : 'تسجيل الدفع'}
            onPress={() => void save()}
            disabled={saving || loading || !(Number(amount) > 0) || selectedMonths.length === 0}
            style={styles.saveButton}
          />
          <SectionHeader title="سجل الدفعات" />
          {history.length === 0 ? <EmptyState message="لا توجد دفعات مسجلة لهذه الشقة." /> : null}
          {history.map((payment) => (
            <Card key={payment.id}>
              <View style={styles.historyRow}>
                <View style={styles.historyDetails}>
                  <AppText style={styles.monthName}>
                    {payment.type === 'monthly'
                      ? getMonthLabel(payment.month ?? '')
                      : payment.special_title ?? 'تحصيل خاص'}
                  </AppText>
                  <AppText style={styles.helper}>{formatDate(payment.paid_date)}</AppText>
                  {payment.note ? <AppText style={styles.helper}>{payment.note}</AppText> : null}
                </View>
                <MoneyText amount={payment.amount} size={theme.typography.section} />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setPendingDelete(payment)}
                style={styles.deleteButton}>
                <AppText style={styles.deleteText}>حذف الدفعة</AppText>
              </Pressable>
            </Card>
          ))}
        </View>
      </View>

      <ConfirmDialog
        visible={pendingDelete !== null}
        title="حذف الدفعة"
        message={`هل تريد حذف دفعة ${formatMoney(pendingDelete?.amount ?? 0)}؟ ستُزال من الحسابات.`}
        confirmLabel="نعم، احذفها"
        destructive
        onConfirm={() => void deletePayment()}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: theme.spacingScale.screen,
    paddingTop: theme.spacingScale.md,
    paddingBottom: theme.spacingScale.lg,
    gap: theme.spacingScale.sm,
    backgroundColor: theme.colors.background,
    writingDirection: 'rtl',
  },
  back: {
    alignSelf: 'flex-start',
    minHeight: theme.sizes.touchCompact,
    justifyContent: 'center',
  },
  backText: {
    color: theme.colors.primary,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
  },
  yearCard: {
    flexDirection: 'row',
    direction: 'rtl',
    alignItems: 'center',
    justifyContent: 'space-between',
    minWidth: 0,
  },
  yearArrow: {
    minWidth: theme.sizes.avatar,
    minHeight: theme.sizes.touchCompact,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearArrowDisabled: { opacity: 0.55 },
  yearText: {
    flex: 1,
    textAlign: 'center',
    paddingInline: 12,
    color: theme.colors.text,
    fontSize: theme.typography.heading,
    fontFamily: theme.typography.extraBold,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: theme.typography.heading,
    fontFamily: theme.typography.extraBold,
    textAlign: 'auto',
  },
  message: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.body,
    textAlign: 'center',
  },
  monthName: {
    color: theme.colors.text,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
  // The .month-picker-grid class (global.css) supplies grid-template-columns
  // per breakpoint, but View always sets `display: flex` inline by default
  // (rn/components.tsx) and inline style beats a plain CSS class rule -
  // display must be overridden here, inline, for the class's columns to
  // actually take effect (see the matching fix in Home.tsx / MonthStatement.tsx).
  monthGrid: { display: 'grid', minWidth: 0 },
  monthCellPressable: { minWidth: 0, width: '100%' },
  monthCell: {
    position: 'relative',
    width: '100%',
    height: 56,
    minHeight: 56,
    justifyContent: 'center',
    gap: 2,
    paddingInline: 10,
    borderRadius: theme.radii.sm,
    borderWidth: theme.borderWidths.strong,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  monthCellSelected: {
    borderColor: theme.colors.primary,
  },
  monthCellName: {
    color: theme.colors.text,
    fontSize: theme.typography.small,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
  monthCellStatus: {
    fontSize: 13,
    fontFamily: theme.typography.medium,
    textAlign: 'auto',
  },
  monthCellCheck: {
    position: 'absolute',
    top: 4,
    insetInlineEnd: 4,
  },
  form: {
    width: '100%',
    maxWidth: 720,
    minWidth: 0,
    alignSelf: 'flex-start',
    gap: theme.spacingScale.sm,
  },
  amountRow: {
    flexDirection: 'row',
    gap: theme.spacingScale.sm,
    minWidth: 0,
  },
  amountField: {
    flex: 1,
    minWidth: 0,
  },
  remainingBox: {
    flexShrink: 0,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 12,
    minHeight: 40,
    borderRadius: 8,
    borderWidth: theme.borderWidths.hairline,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  remainingLabel: {
    color: theme.colors.secondaryText,
    fontSize: 13,
    fontFamily: theme.typography.medium,
    textAlign: 'auto',
  },
  remainingValue: {
    color: theme.colors.text,
    fontSize: theme.typography.small,
    fontFamily: theme.typography.extraBold,
    textAlign: 'auto',
  },
  previewBox: {
    gap: 4,
    padding: 12,
    minWidth: 0,
    borderRadius: theme.radii.sm,
    borderWidth: theme.borderWidths.hairline,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  previewTitle: {
    color: theme.colors.secondaryText,
    fontSize: 13,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
  previewLine: {
    color: theme.colors.text,
    fontSize: theme.typography.small,
    fontFamily: theme.typography.medium,
    textAlign: 'auto',
  },
  previewTotal: {
    color: theme.colors.text,
    fontSize: theme.typography.small,
    fontFamily: theme.typography.extraBold,
    textAlign: 'auto',
  },
  saveButton: {
    width: '100%',
  },
  helper: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.body,
    textAlign: 'auto',
  },
  error: {
    color: theme.colors.danger,
    fontSize: theme.typography.body,
    textAlign: 'auto',
  },
  success: {
    color: theme.colors.success,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacingScale.xs,
    minWidth: 0,
  },
  historyDetails: {
    flex: 1,
    minWidth: 0,
    gap: theme.spacingScale.xs,
    alignItems: 'flex-end',
  },
  deleteButton: {
    minHeight: theme.sizes.touchCompact,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  deleteText: {
    color: theme.colors.danger,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
  },
});
