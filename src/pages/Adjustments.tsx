import { SectionHeader } from '@/components/ui/SectionHeader';
import { AppText } from '@/components/ui/AppText';
import { useNavigate } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { MaterialIcons } from '@/components/ui/Icon';
import { StyleSheet, View } from '@/rn';

import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { BigButton } from '@/components/ui/BigButton';
import { BackButton } from '@/components/ui/BackButton';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FormField } from '@/components/ui/FormField';
import { MonthGridPicker } from '@/components/ui/MonthGridPicker';
import { getCurrentMonth, getMonthLabel } from '@/components/ui/MonthPicker';
import { RowAction } from '@/components/ui/RowAction';
import { Screen } from '@/components/ui/Screen';
import { ScreenTitle } from '@/components/ui/ScreenTitle';
import { Section } from '@/components/ui/Section';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { theme } from '@/components/ui/theme';
import { addAdjustment, cancelAdjustment, listAdjustments, type Adjustment, type AdjustmentType } from '@/db/adjustments';
import { getDashboardTotals } from '@/services/billing';
import { arabicErrorMessage } from '@/services/errors';
import { formatDate, formatMoney, formatSignedMoney } from '@/utils/format';

function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function AdjustmentsScreen() {
  const navigate = useNavigate();
  const [type, setType] = useState<AdjustmentType>('increase');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [months, setMonths] = useState<string[]>([getCurrentMonth()]);
  const [items, setItems] = useState<Adjustment[]>([]);
  const [collected, setCollected] = useState(0);
  const [netAdjustments, setNetAdjustments] = useState(0);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<Adjustment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmAdd, setConfirmAdd] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, totals] = await Promise.all([
        listAdjustments(),
        getDashboardTotals(new Date().toISOString().slice(0, 7)),
      ]);
      setItems(rows);
      setCollected(totals.totalCollected - totals.totalAdjustments);
      setNetAdjustments(totals.totalAdjustments);
      setError(null);
    } catch (loadError) {
      setError(arabicErrorMessage(loadError, 'تعذر تحميل سجل تعديلات الرصيد.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const missingReason = (): string | null => {
    if (months.length === 0) return 'اختار الشهر أولاً';
    const parsedAmount = Number(amount.replaceAll(',', ''));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return 'اكتب مبلغاً أكبر من صفر';
    if (reason.trim().length < 3) return 'اكتب سبباً من 3 أحرف على الأقل';
    return null;
  };

  const prepareAdd = () => {
    const blocking = missingReason();
    if (blocking) {
      setError(blocking === 'اختار الشهر أولاً' ? 'اختر الشهر الذي يُحسب فيه التعديل.' : blocking);
      return;
    }
    const parsedAmount = Number(amount.replaceAll(',', ''));
    if (type === 'decrease' && parsedAmount > collected + netAdjustments) {
      setError('لا يمكن أن يجعل هذا النقص إجمالي التحصيل أقل من صفر.');
      return;
    }
    setError(null);
    setConfirmAdd(true);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await addAdjustment({
        type,
        amount: Number(amount.replaceAll(',', '')),
        reason,
        adjustmentDate: today(),
        month: months[0],
      });
      setConfirmAdd(false);
      setAmount('');
      setReason('');
      setMonths([getCurrentMonth()]);
      setNotice('تم حفظ تعديل الرصيد.');
      await load();
    } catch (saveError) {
      setConfirmAdd(false);
      setError(arabicErrorMessage(saveError, 'تعذر حفظ تعديل الرصيد.'));
    } finally {
      setBusy(false);
    }
  };

  const confirmCancellation = async () => {
    if (!cancelTarget) return;
    setBusy(true);
    setError(null);
    try {
      await cancelAdjustment(cancelTarget.id, cancelReason);
      setConfirmCancel(false);
      setCancelTarget(null);
      setCancelReason('');
      setNotice('تم إلغاء تعديل الرصيد مع الاحتفاظ به في السجل.');
      await load();
    } catch (cancelError) {
      setConfirmCancel(false);
      setError(arabicErrorMessage(cancelError, 'تعذر إلغاء تعديل الرصيد.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Screen>
        <BackButton onPress={() => navigate(-1)} label="رجوع" />
        <ScreenTitle title="تعديل الرصيد" subtitle="استخدمها لو دخلت فلوس من بره العمارة، أو لتصحيح الرصيد، مع كتابة السبب" />
        {loading ? <Skeleton height={theme.sizes.regularCardHeight} /> : (
          <Card variant="surface" style={styles.totalCard}>
            <AppText style={styles.totalLabel}>إجمالي التحصيل الحالي</AppText>
            <AnimatedNumber value={collected + netAdjustments} suffix=" ج" size={theme.typography.number} />
            <View style={styles.totalSplit}>
              <AppText style={styles.itemDetail}>من الدفعات: {formatMoney(collected)}</AppText>
              <AppText style={styles.itemDetail}>صافي تعديلات الرصيد: {formatMoney(netAdjustments)}</AppText>
            </View>
          </Card>
        )}
        <Card style={styles.formCard}>
          <SectionHeader title="إضافة تعديل للرصيد" />
          <SegmentedControl<AdjustmentType>
            value={type}
            options={[
              { value: 'increase', label: 'زيادة' },
              { value: 'decrease', label: 'نقص' },
            ]}
            onChange={setType}
          />
          <FormField
            label="المبلغ"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="مثال: 200"
          />
          <FormField
            label="السبب (سيظهر للمقيمين في الجدول)"
            value={reason}
            onChangeText={setReason}
            placeholder="اكتب سبب تعديل الرصيد"
            maxLength={300}
          />
          <AppText style={styles.fieldLabel}>الشهر</AppText>
          <MonthGridPicker mode="single" value={months} onChange={setMonths} />
          {type === 'decrease' ? (
            <AppText style={styles.warning}>
              لا يمكن أن يجعل هذا النقص إجمالي التحصيل أقل من صفر.
            </AppText>
          ) : null}
          <Card style={styles.previewCard}>
            <AppText style={styles.itemDetail}>المبلغ الكلي سيصبح</AppText>
            <AnimatedNumber
              value={collected + netAdjustments + (type === 'increase' ? 1 : -1) * (Number(amount.replaceAll(',', '')) || 0)}
              suffix=" ج"
              size={theme.sizes.icon}
            />
            {months[0] ? (
              <AppText style={styles.itemDetail}>سيُحسب في {getMonthLabel(months[0])}</AppText>
            ) : null}
          </Card>
          {missingReason() ? <AppText style={styles.hint}>{missingReason()}</AppText> : null}
          <BigButton
            title={busy ? 'جارٍ الحفظ...' : 'حفظ تعديل الرصيد'}
            disabled={busy || missingReason() !== null}
            onPress={prepareAdd}
          />
        </Card>

        {error ? <AppText style={styles.error}>{error}</AppText> : null}
        {notice ? <AppText style={styles.success}>{notice}</AppText> : null}
        <Section title="سجل تعديلات الرصيد">
        {items.length === 0 ? (
          <Card><AppText style={styles.empty}>لا توجد تعديلات على الرصيد حتى الآن.</AppText></Card>
        ) : items.map((item) => (
          <Card key={item.id} style={styles.itemCard}>
            <View style={styles.itemTop}>
              <View
                style={[
                  styles.itemIcon,
                  {
                    backgroundColor: item.type === 'increase'
                      ? theme.colors.successBackground
                      : theme.colors.dangerBackground,
                  },
                ]}>
                <MaterialIcons
                  name={item.type === 'increase' ? 'north' : 'south'}
                  size={22}
                  color={item.type === 'increase' ? theme.colors.success : theme.colors.danger}
                />
              </View>
              <AppText
                numberOfLines={1}
                style={[
                  styles.itemAmount,
                  { color: item.type === 'increase' ? theme.colors.success : theme.colors.danger },
                ]}>
                {formatSignedMoney(item.type === 'increase' ? item.amount : -item.amount)}
              </AppText>
            </View>
            <AppText numberOfLines={2} style={styles.itemDetail}>السبب: {item.reason}</AppText>
            <AppText style={styles.itemDetail}>
              {formatDate(item.adjustment_date)}{item.status === 'cancelled' ? ' · ملغى' : ''}
            </AppText>
            {item.status === 'cancelled' ? (
              item.cancel_reason ? (
                <AppText numberOfLines={2} style={styles.itemDetail}>
                  سبب الإلغاء: {item.cancel_reason}
                </AppText>
              ) : null
            ) : (
              <>
                {cancelTarget?.id === item.id ? (
                  <FormField
                    label="سبب الإلغاء"
                    value={cancelReason}
                    onChangeText={setCancelReason}
                    placeholder="اكتب سبب الإلغاء"
                    maxLength={300}
                  />
                ) : null}
                <RowAction
                  label={cancelTarget?.id === item.id ? 'تأكيد إلغاء تعديل الرصيد' : 'إلغاء تعديل الرصيد'}
                  icon={cancelTarget?.id === item.id ? 'check' : 'undo'}
                  variant="danger"
                  disabled={busy}
                  onPress={() => {
                    if (cancelTarget?.id !== item.id) {
                      setCancelTarget(item);
                      setCancelReason('');
                      return;
                    }
                    if (cancelReason.trim().length < 3) {
                      setError('سبب الإلغاء مطلوب (3 أحرف على الأقل).');
                      return;
                    }
                    setConfirmCancel(true);
                  }}
                />
              </>
            )}
          </Card>
        ))}
        </Section>
      </Screen>

      <ConfirmDialog
        visible={confirmAdd}
        title="تأكيد حفظ تعديل الرصيد"
        message={`سيظهر سبب تعديل الرصيد «${reason.trim()}» للمقيمين في الجدول. هل تريد حفظ ${type === 'increase' ? 'زيادة' : 'نقص'} بمبلغ ${formatMoney(Number(amount.replaceAll(',', '')))}؟`}
        confirmLabel="حفظ"
        onConfirm={() => void save()}
        onCancel={() => setConfirmAdd(false)}
      />
      <ConfirmDialog
        visible={confirmCancel}
        title="تأكيد إلغاء تعديل الرصيد"
        message={`سيبقى السجل ظاهراً بحالة «ملغى». سبب الإلغاء: ${cancelReason.trim()}`}
        confirmLabel="إلغاء التعديل"
        destructive
        onConfirm={() => void confirmCancellation()}
        onCancel={() => setConfirmCancel(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  formCard: { gap: theme.spacingScale.sm },
  totalCard: { alignItems: 'flex-end', gap: theme.spacingScale.xs },
  totalLabel: { color: theme.colors.secondaryText, fontSize: theme.typography.body, textAlign: 'auto' },
  totalSplit: { width: '100%', gap: theme.spacingScale.xs },
  previewCard: { alignItems: 'flex-end', paddingVertical: theme.spacingScale.xs, gap: theme.spacingScale.xs, backgroundColor: theme.colors.paidBackground },
  hint: { color: theme.colors.secondaryText, fontSize: theme.typography.small, textAlign: 'auto' },
  sectionTitle: { color: theme.colors.text, fontSize: theme.typography.heading, fontFamily: theme.typography.extraBold, textAlign: 'auto' },
  warning: { color: theme.colors.warning, fontSize: theme.typography.body, textAlign: 'auto' },
  fieldLabel: { width: '100%', color: theme.colors.text, fontSize: theme.typography.body, fontFamily: theme.typography.bold, textAlign: 'auto' },
  error: { color: theme.colors.danger, fontSize: theme.typography.body, textAlign: 'auto' },
  success: { color: theme.colors.success, fontSize: theme.typography.body, fontFamily: theme.typography.bold, textAlign: 'auto' },
  empty: { color: theme.colors.secondaryText, fontSize: theme.typography.body, textAlign: 'auto' },
  itemCard: { gap: theme.spacingScale.xs },
  itemTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  itemIcon: {
    width: 40,
    height: 40,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radii.pill,
  },
  itemAmount: { flexShrink: 1, fontSize: theme.typography.section, fontFamily: theme.typography.extraBold, textAlign: 'auto' },
  itemDetail: { color: theme.colors.secondaryText, fontSize: theme.typography.small, textAlign: 'auto' },
});
