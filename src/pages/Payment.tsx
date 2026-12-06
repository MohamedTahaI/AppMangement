import { SectionHeader } from '@/components/ui/SectionHeader';
import { formatDate } from '@/utils/format';
import { AppText } from '@/components/ui/AppText';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { MaterialIcons } from '@/components/ui/Icon';
import { Pressable, StyleSheet, Switch, View } from '@/rn';

import { listApartmentPayments, softDeletePayment, type ApartmentPayment } from '@/db/payments';
import { listApartments, type Apartment } from '@/db/apartments';
import { getSetting } from '@/db/settings';
import {
  getApartmentYearPreviews,
  recordAdvancePayment,
  recordPayment,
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

// Building can accept advance payment for years past the current calendar
// year (e.g. 2 or 6 months at once), so the year navigator has no upper
// limit tied to today's date - MAX_YEAR is only a sanity backstop.
const MAX_YEAR = 2035;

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
 * Distinguishes "لم تُحدد الفاتورة" (no due amount set), a plain unpaid/
 * partial/paid month, and "مدفوع مقدماً" for a future month paid in advance,
 * and never shows "مدفوع" for a month with nothing paid.
 */
function monthDisplay(preview: ApartmentMonthPreview, todayMonth: string): MonthDisplay {
  if (preview.due <= 0) {
    return { label: 'لم تُحدد الفاتورة', color: theme.colors.muted };
  }
  if (preview.paid <= 0) {
    return { label: 'لم يدفع', color: theme.colors.danger };
  }
  if (preview.paid < preview.due) {
    return { label: `جزئي — متبقي ${formatMoney(preview.due - preview.paid)}`, color: theme.colors.warning };
  }
  if (preview.month > todayMonth) {
    return { label: 'مدفوع مقدماً', color: theme.colors.success };
  }
  return { label: 'مدفوع', color: theme.colors.success };
}

export default function PaymentScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const apartmentId = Number(searchParams.get('apartmentId'));
  const initialMonth = searchParams.get('month') ?? localToday().slice(0, 7);
  const [apartment, setApartment] = useState<Apartment | null>(null);
  const [year, setYear] = useState(Number(initialMonth.slice(0, 4)));
  const [startYear, setStartYear] = useState<number | null>(null);
  const todayMonth = localToday().slice(0, 7);
  const [months, setMonths] = useState<ApartmentMonthPreview[]>([]);
  const startInAdvanceMode = searchParams.get('advance') === '1';
  const [selectedMonths, setSelectedMonths] = useState<string[]>(startInAdvanceMode ? [] : [initialMonth]);
  const [advanceMode, setAdvanceMode] = useState(startInAdvanceMode);
  const [amount, setAmount] = useState('');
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
      const [previews, payments, startMonthSetting] = await Promise.all([
        getApartmentYearPreviews(apartmentId, year),
        listApartmentPayments(apartmentId),
        getSetting('start_month'),
      ]);
      setMonths(previews);
      setHistory(payments);
      if (startMonthSetting) setStartYear(Number(startMonthSetting.slice(0, 4)));
      const validSelections = clearSelection
        ? []
        : selectedMonths.filter((month) =>
            previews.some((preview) => preview.month === month),
          );
      const selectionChanged = clearSelection || validSelections.length !== selectedMonths.length;
      if (selectionChanged) setSelectedMonths(validSelections);
      if (selectionChanged || amount === '') {
        const total = previews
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
      // In advance mode the amount is the operator's own free total to split
      // evenly, not the sum of each month's existing due - don't overwrite it.
      if (!advanceMode) {
        const nextTotal = months
          .filter((preview) => next.includes(preview.month))
          .reduce((total, preview) => total + preview.remaining, 0);
        setAmount(nextTotal === 0 ? '' : String(nextTotal));
      }
      return next;
    });
  };

  const setAdvanceModeAndReset = (value: boolean) => {
    setAdvanceMode(value);
    setSelectedMonths([]);
    setAmount('');
    setSuccess(null);
    setError(null);
  };

  const perMonthShare =
    advanceMode && selectedMonths.length > 0 && Number.isFinite(Number(amount)) && Number(amount) > 0
      ? Number(amount) / selectedMonths.length
      : null;

  const changeYear = (delta: number) => {
    const nextYear = year + delta;
    if (startYear !== null && nextYear < startYear) return;
    if (nextYear > MAX_YEAR) return;
    setSelectedMonths([]);
    setAmount('');
    setYear(nextYear);
  };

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
    if (advanceMode) {
      if (selectedMonths.some((month) => month <= todayMonth)) {
        setError('الدفعة المقدمة تُستخدم للشهور المستقبلية فقط.');
        return;
      }
    } else if (paymentAmount > selectedBalance) {
      setError(`المبلغ أكبر من المتبقي المحدد (${formatMoney(selectedBalance)}).`);
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const allocations = advanceMode
        ? await recordAdvancePayment(apartmentId, selectedMonths, paymentAmount, paidDate, note.trim())
        : await recordPayment(apartmentId, selectedMonths, paymentAmount, paidDate, note.trim());
      const monthsLabel = allocations.map((item) => getMonthLabel(item.month)).join('، ');
      setSuccess(
        advanceMode
          ? `تم تسجيل دفعة مقدمة ${formatMoney(paymentAmount)} مقسّمة على ${monthsLabel}.`
          : `تم تسجيل ${formatMoney(paymentAmount)} عن ${monthsLabel}.`,
      );
      setSelectedMonths([]);
      setAmount('');
      setNote('');
      setAdvanceMode(false);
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
        <Card style={styles.yearCard}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="السنة السابقة"
            accessibilityState={{ disabled: startYear !== null && year <= startYear }}
            disabled={startYear !== null && year <= startYear}
            onPress={() => changeYear(-1)}
            style={[styles.yearArrow, startYear !== null && year <= startYear && styles.yearArrowDisabled]}>
            <MaterialIcons name="chevron-right" size={theme.sizes.iconLarge} color={startYear !== null && year <= startYear ? theme.colors.muted : theme.colors.primary} />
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
        {!loading && months.length === 0 ? (
          <EmptyState message="لا توجد اشتراكات مسجلة لهذه الشقة في هذه السنة." />
        ) : null}
        {months.length > 0 ? (
          <View className="month-picker-grid" style={styles.monthGrid}>
            {months.map((preview) => {
              const checked = selectedMonths.includes(preview.month);
              const display = monthDisplay(preview, todayMonth);
              const blockedInAdvanceMode = advanceMode && (preview.month <= todayMonth || preview.paid > 0);
              return (
                <Pressable
                  key={preview.month}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked, disabled: blockedInAdvanceMode }}
                  disabled={blockedInAdvanceMode}
                  onPress={() => toggleMonth(preview.month)}
                  style={styles.monthCellPressable}>
                  <View style={[
                    styles.monthCell,
                    checked && styles.monthCellSelected,
                    blockedInAdvanceMode && styles.monthCellBlocked,
                  ]}>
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
        <View style={styles.advanceRow}>
          <AppText style={styles.advanceLabel}>
            دفعة مقدّمة بسعر خاص — تقسّم المبلغ بالتساوي على الشهور المختارة وتُسجَّلها مدفوعة بالكامل
          </AppText>
          <View style={styles.switchState}>
            <AppText style={styles.switchStateText}>{advanceMode ? 'نعم' : 'لا'}</AppText>
            <Switch
              value={advanceMode}
              onValueChange={setAdvanceModeAndReset}
              trackColor={{ true: theme.colors.primary }}
              accessibilityLabel="دفعة مقدمة بسعر خاص"
            />
          </View>
        </View>
        {advanceMode ? (
          <AppText style={styles.helper}>
            الدفعة المقدمة للشهور المستقبلية فقط، ولا تشمل شهراً له دفعة مسجّلة من قبل.
          </AppText>
        ) : null}
        <SectionHeader title="بيانات الدفع" />
        <FormField
          label="المبلغ"
          value={amount}
          onChangeText={(value) => {
            setAmount(value);
            setSuccess(null);
          }}
          keyboardType="decimal-pad"
          placeholder={advanceMode ? 'اكتب المبلغ الإجمالي ليُقسّم على الشهور' : 'يُحسب من الشهور المحددة'}
        />
        {advanceMode ? (
          <AppText style={styles.helper}>
            {perMonthShare !== null
              ? `سيُقسّم إلى ${formatMoney(perMonthShare)} لكل شهر من ${selectedMonths.length} شهور.`
              : 'اختر الشهور واكتب المبلغ الإجمالي.'}
          </AppText>
        ) : (
          <AppText style={styles.helper}>المتبقي للشهور المحددة: {formatMoney(selectedBalance)}</AppText>
        )}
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
          disabled={saving || loading}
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
  monthCellBlocked: {
    opacity: 0.45,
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
  helper: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.body,
    textAlign: 'auto',
  },
  advanceRow: {
    minHeight: theme.sizes.touchCompact,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacingScale.sm,
  },
  advanceLabel: {
    flex: 1,
    color: theme.colors.text,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.medium,
    textAlign: 'auto',
  },
  switchState: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacingScale.xs,
  },
  switchStateText: {
    color: theme.colors.secondaryText,
    fontSize: 14,
    fontFamily: theme.typography.bold,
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
  },
  historyDetails: {
    flex: 1,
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
