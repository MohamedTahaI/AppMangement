import { AppText } from '@/components/ui/AppText';
import { Section } from '@/components/ui/Section';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StyleSheet, View } from '@/rn';

import { listExpenseCategories, listExpenses, type Expense, type ExpenseCategory } from '@/db/expenses';
import { getDatabase } from '@/db/schema';
import { getDashboardTotals, getMonthlyApartmentRows, type MonthlyApartmentRow } from '@/services/billing';
import { listSpecialCollectionSummaries, type SpecialCollectionSummary } from '@/services/specialCollections';
import { MonthPicker, getCurrentMonth, getMonthLabel } from '@/components/ui/MonthPicker';
import { MonthTransition } from '@/components/ui/MonthTransition';
import { ActivityRow } from '@/components/ui/ActivityRow';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { MoneyText } from '@/components/ui/MoneyText';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatCard } from '@/components/ui/StatCard';
import { arabicErrorMessage } from '@/services/errors';
import { routes } from '@/router/routes';
import { theme } from '@/theme';

interface MonthPayment {
  id: number;
  apartment_id: number;
  apartment_number: string;
  owner_name: string;
  amount: number;
  paid_date: string;
  note: string;
  month: string | null;
  special_title: string | null;
}

interface MonthAdjustment {
  id: number;
  type: 'increase' | 'decrease';
  amount: number;
  reason: string;
  adjustment_date: string;
  status: string;
}

export default function MonthStatementScreen() {
  const navigate = useNavigate();
  const [month, setMonth] = useState(getCurrentMonth());
  const [totals, setTotals] = useState({ totalCollected: 0, monthCollected: 0, monthExpenses: 0, balance: 0, monthAdjustments: 0 });
  const [apartments, setApartments] = useState<MonthlyApartmentRow[]>([]);
  const [payments, setPayments] = useState<MonthPayment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [specials, setSpecials] = useState<SpecialCollectionSummary[]>([]);
  const [adjustments, setAdjustments] = useState<MonthAdjustment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dashboard, apartmentRows, monthExpenses, categoryRows, specialRows, db] = await Promise.all([
        getDashboardTotals(month),
        getMonthlyApartmentRows(month),
        listExpenses(month),
        listExpenseCategories(true),
        listSpecialCollectionSummaries(true),
        getDatabase(),
      ]);
      const [paymentRows, adjustmentRows] = await Promise.all([
        db.getAllAsync<MonthPayment>(
          `SELECT p.id, c.apartment_id, a.number AS apartment_number, a.owner_name,
            p.amount, p.paid_date, p.note, c.month, s.title AS special_title
           FROM payments p JOIN charges c ON c.id = p.charge_id
           JOIN apartments a ON a.id = c.apartment_id
           LEFT JOIN special_collections s ON s.id = c.special_id
           WHERE p.deleted = 0 AND substr(p.paid_date, 1, 7) = ?
           ORDER BY p.paid_date DESC, p.id DESC`,
          month,
        ),
        db.getAllAsync<MonthAdjustment>(
          `SELECT id, type, amount, reason, adjustment_date, status
           FROM adjustments WHERE month = ? ORDER BY adjustment_date DESC, id DESC`,
          month,
        ),
      ]);
      setTotals(dashboard);
      setApartments(apartmentRows);
      setExpenses(monthExpenses);
      setCategories(categoryRows);
      setSpecials(specialRows.filter((special) => special.period === month));
      setPayments(paymentRows);
      setAdjustments(adjustmentRows);
      setError(null);
    } catch (loadError) {
      setError(arabicErrorMessage(loadError, 'تعذر تحميل كشف الشهر. حاول مرة أخرى.'));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  const paidApartments = apartments.filter((row) => row.summary.status === 'paid').length;
  const categoryName = (id: number) => categories.find((item) => item.id === id)?.name ?? 'مصروف';
  const net = totals.monthCollected - totals.monthExpenses + totals.monthAdjustments;

  return (
    <Screen contentClassName="month-statement-content">
      <ScreenHeader subtitle="ملخص التحصيل والمصروفات والعمليات" />
      <MonthPicker month={month} onChange={setMonth} />
      <MonthTransition month={month}>
        {error ? <AppText style={styles.error}>{error}</AppText> : null}
        {loading ? <><Skeleton height={theme.sizes.skeletonRow} /><Skeleton height={theme.sizes.skeletonRow} /></> : null}
        {!loading ? (
          <>
            <View className="kpi-grid" style={styles.kpiGrid}>
              <StatCard title="التحصيل" amount={totals.monthCollected} icon="payments" amountSize={28} labelSize={15} style={styles.gridCard} />
              <StatCard title="المصروفات" amount={totals.monthExpenses} icon="receipt-long" amountSize={28} labelSize={15} style={styles.gridCard} />
              <StatCard title="الصافي" amount={net} icon="trending-up" amountSize={28} labelSize={15} style={styles.gridCard} />
              <StatCard title="الشقق المدفوعة" value={`${paidApartments} من ${apartments.length}`} icon="check-circle" amountSize={28} labelSize={15} style={styles.gridCard} />
              <Card variant="surface" style={[styles.gridCard, styles.adjustmentsCard]}>
                <AppText style={styles.adjustmentsLabel}>تعديلات الرصيد</AppText>
                <MoneyText amount={totals.monthAdjustments} size={28} />
              </Card>
            </View>
            <Section title="التحصيلات الخاصة لهذا الشهر" titleSize={18}>
              {specials.length === 0 ? <EmptyState message="لا توجد تحصيلات خاصة في هذا الشهر." /> : (
                <View className="kpi-grid" style={styles.kpiGrid}>
                  {specials.map((special) => (
                    <Card key={special.id} variant="surface" style={styles.gridCard}>
                      <AppText style={styles.itemTitle}>{special.title}</AppText>
                      <View style={styles.specialAmounts}>
                        <View style={styles.specialAmountRow}>
                          <AppText style={styles.specialAmountLabel}>الإجمالي</AppText>
                          <MoneyText amount={special.totalTarget} size={16} />
                        </View>
                        <View style={styles.specialAmountRow}>
                          <AppText style={styles.specialAmountLabel}>المحصّل</AppText>
                          <MoneyText amount={special.totalCollected} size={20} />
                        </View>
                      </View>
                    </Card>
                  ))}
                </View>
              )}
            </Section>
            <Section title="دفعات الشهر" titleSize={18}>
              {payments.length === 0 ? <EmptyState message={`لا توجد دفعات مسجلة في ${getMonthLabel(month)}.`} /> : null}
              {payments.map((payment) => (
                <ActivityRow
                  key={payment.id}
                  type="payment"
                  title={`شقة ${payment.apartment_number} — ${payment.month ? getMonthLabel(payment.month) : payment.special_title ?? ''}`}
                  date={payment.paid_date}
                  note={payment.note}
                  amount={payment.amount}
                  onPress={() => navigate(routes.apartmentAccount(payment.apartment_id))}
                />
              ))}
            </Section>
            <Section title="مصروفات الشهر" titleSize={18}>
              {expenses.length === 0 ? <EmptyState message="لا توجد مصروفات مسجلة في هذا الشهر." /> : null}
              {expenses.map((expense) => (
                <ActivityRow
                  key={expense.id}
                  type="expense"
                  title={categoryName(expense.category_id)}
                  date={expense.expense_date}
                  note={expense.note}
                  amount={-expense.amount}
                />
              ))}
            </Section>
            {adjustments.length ? (
              <Section title="تعديلات الرصيد" titleSize={18}>
                {adjustments.map((adjustment) => (
                  <ActivityRow
                    key={adjustment.id}
                    type="adjustment"
                    title={
                      adjustment.status === 'cancelled'
                        ? 'ملغية'
                        : adjustment.type === 'increase'
                          ? `زيادة — ${adjustment.reason}`
                          : `نقص — ${adjustment.reason}`
                    }
                    date={adjustment.adjustment_date}
                    amount={adjustment.type === 'decrease' ? -adjustment.amount : adjustment.amount}
                  />
                ))}
              </Section>
            ) : null}
          </>
        ) : null}
      </MonthTransition>
    </Screen>
  );
}

const styles = StyleSheet.create({
  error: { color: theme.colors.danger, fontSize: theme.typography.body, fontFamily: theme.typography.bold, textAlign: 'auto' },
  // The .kpi-grid class (global.css) supplies grid-template-columns per
  // breakpoint, but View always sets `display: flex` inline by default
  // (rn/components.tsx) and inline style beats a plain CSS class rule -
  // display must be overridden here, inline, for the class's columns to
  // actually take effect (see the matching fix in Home.tsx).
  kpiGrid: { display: 'grid', minWidth: 0 },
  gridCard: { minWidth: 0, minHeight: 120, padding: 20, height: '100%' },
  adjustmentsCard: { gridColumn: '1 / -1', flexDirection: 'row', direction: 'rtl', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacingScale.xs },
  adjustmentsLabel: { color: theme.colors.text, fontSize: theme.typography.body, fontFamily: theme.typography.bold, textAlign: 'auto' },
  itemTitle: { color: theme.colors.text, fontSize: theme.typography.body, fontFamily: theme.typography.bold, textAlign: 'auto' },
  specialAmounts: { width: '100%', gap: 4 },
  specialAmountRow: { flexDirection: 'row', direction: 'rtl', alignItems: 'center', justifyContent: 'space-between', width: '100%' },
  specialAmountLabel: { color: theme.colors.secondaryText, fontSize: theme.typography.small, fontFamily: theme.typography.medium, textAlign: 'auto' },
});
