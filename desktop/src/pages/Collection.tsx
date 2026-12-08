import { AppText } from '@/components/ui/AppText';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MaterialIcons } from '@/components/ui/Icon';
import { Pressable, StyleSheet, Switch, View } from '@/rn';

import type { MonthlyApartmentRow } from '@/services/billing';
import { getMonthlyApartmentRows } from '@/services/billing';
import { Card } from '@/components/ui/Card';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterBar, type FilterStatus } from '@/components/ui/FilterBar';
import { getCurrentMonth, getMonthLabel } from '@/components/ui/MonthPicker';
import { MonthTransition } from '@/components/ui/MonthTransition';
import { MoneyText } from '@/components/ui/MoneyText';
import { RowAction } from '@/components/ui/RowAction';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusChip } from '@/components/ui/StatusChip';
import { theme } from '@/components/ui/theme';
import { formatMoney } from '@/utils/format';
import { arabicErrorMessage } from '@/services/errors';
import { routes } from '@/router/routes';

export default function CollectionScreen() {
  const navigate = useNavigate();
  const [month, setMonth] = useState(getCurrentMonth());
  const [rows, setRows] = useState<MonthlyApartmentRow[]>([]);
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [sort, setSort] = useState('apartment');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await getMonthlyApartmentRows(month));
    } catch (loadError) {
      setError(arabicErrorMessage(loadError, 'تعذر تحميل التحصيل. حاول مرة أخرى.'));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  const collected = rows.reduce((total, row) => total + row.summary.paid, 0);
  const remaining = rows.reduce((total, row) => total + row.summary.remaining, 0);
  const visibleRows = rows
    .filter((row) => !unpaidOnly || row.summary.status !== 'paid')
    .filter((row) => statusFilter === 'all' || row.summary.status === statusFilter)
    .filter((row) => `${row.apartment.number} ${row.apartment.owner_name}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => sort === 'remaining'
      ? b.summary.remaining - a.summary.remaining
      : a.apartment.number.localeCompare(b.apartment.number, undefined, { numeric: true }));

  const columns: DataTableColumn<MonthlyApartmentRow>[] = [
    {
      key: 'apartment',
      label: 'الشقة',
      width: '80px',
      sortValue: (row) => row.apartment.number,
      render: (row) => <AppText style={styles.cellBold}>{row.apartment.number}</AppText>,
    },
    {
      key: 'owner',
      label: 'المالك',
      hideBelow: 900,
      sortValue: (row) => row.apartment.owner_name,
      render: (row) => (
        <AppText style={styles.cell}>{row.apartment.owner_name || 'اسم المالك غير مسجل'}</AppText>
      ),
    },
    {
      key: 'status',
      label: 'الحالة',
      width: '95px',
      render: (row) => <StatusChip status={row.summary.status} />,
    },
    {
      key: 'due',
      label: 'المطلوب',
      width: '105px',
      align: 'end',
      render: (row) => <AppText style={styles.cell}>{formatMoney(row.summary.due)}</AppText>,
    },
    {
      key: 'paid',
      label: 'المدفوع',
      width: '105px',
      align: 'end',
      hideBelow: 700,
      render: (row) => <AppText style={styles.cell}>{formatMoney(row.summary.paid)}</AppText>,
    },
    {
      key: 'remaining',
      label: 'المتبقي',
      width: '115px',
      align: 'end',
      sortValue: (row) => row.summary.remaining,
      render: (row) => <AppText style={styles.cellBold}>{formatMoney(row.summary.remaining)}</AppText>,
    },
    {
      key: 'actions',
      label: '',
      width: '160px',
      align: 'end',
      render: (row) => (
        <View style={styles.rowActions}>
          {row.summary.remaining > 0 ? (
            <RowAction
              label="دفع"
              style={styles.payAction}
              onPress={(event) => {
                event.stopPropagation();
                navigate(`${routes.payment}?apartmentId=${row.apartment.id}&month=${encodeURIComponent(month)}`);
              }}
            />
          ) : null}
          <RowAction
            label="دفعة مقدمة"
            icon="event-available"
            style={styles.advanceAction}
            onPress={(event) => {
              event.stopPropagation();
              navigate(`${routes.payment}?apartmentId=${row.apartment.id}&advance=1`);
            }}
          />
        </View>
      ),
    },
  ];

  return (
    <Screen>
      <ScreenHeader subtitle="اختر شهراً لعرض التحصيل" />
      <Pressable
        accessibilityRole="button"
        onPress={() => navigate(routes.specials)}
        style={styles.specialLink}>
        <View style={styles.specialLinkContent}>
          <AppText style={styles.specialLinkText}>تحصيلات خاصة</AppText>
          <MaterialIcons name="chevron-left" size={theme.sizes.icon} color={theme.colors.primary} />
        </View>
      </Pressable>
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        status={statusFilter}
        onStatusChange={setStatusFilter}
        month={month}
        onMonthChange={setMonth}
        sort={sort}
        sortOptions={[
          { value: 'apartment', label: 'رقم الشقة' },
          { value: 'remaining', label: 'أكبر متبقي' },
        ]}
        defaultSort="apartment"
        onSortChange={setSort}
        resultCount={visibleRows.length}
        totalCount={rows.length}
        totalAmount={visibleRows.reduce((sum, row) => sum + row.summary.remaining, 0)}
        onClear={() => { setSearch(''); setStatusFilter('all'); setUnpaidOnly(false); setSort('apartment'); setMonth(getCurrentMonth()); }}
      />
      <MonthTransition month={month}>
      <View style={styles.summaryRow}>
        <Card variant="surface" style={styles.summaryCard}>
          <AppText style={styles.summaryLabel}>تم تحصيله</AppText>
          <MoneyText amount={collected} size={theme.typography.section} />
        </Card>
        <Card variant="surface" style={styles.summaryCard}>
          <AppText style={styles.summaryLabel}>المتبقي</AppText>
          <MoneyText amount={remaining} size={theme.typography.section} />
        </Card>
      </View>
      <View style={styles.switchRow}>
        <AppText style={styles.switchLabel}>اللي لم يدفعوا فقط</AppText>
        <View style={styles.switchState}>
          <AppText style={styles.switchStateText}>{unpaidOnly ? 'نعم' : 'لا'}</AppText>
          <Switch
            value={unpaidOnly}
            onValueChange={setUnpaidOnly}
            trackColor={{ true: theme.colors.primary }}
            accessibilityLabel="اللي لم يدفعوا فقط"
          />
        </View>
      </View>
      {error ? <AppText style={styles.error}>تعذر تحميل التحصيل: {error}</AppText> : null}
      {loading ? <AppText style={styles.message}>جارٍ تحميل الشقق...</AppText> : null}
      {!loading && rows.length === 0 ? (
        <EmptyState message="لا توجد شقق نشطة أو رسوم مستحقة لهذا الشهر. راجع شهر بداية الاشتراك أو أضف الشقق من المزيد." />
      ) : null}
      {!loading && rows.length > 0 && visibleRows.length === 0 ? (
        <EmptyState message={`كل الشقق سددت اشتراك ${getMonthLabel(month)}.`} />
      ) : null}
      {!loading && visibleRows.length > 0 ? (
        <DataTable
          columns={columns}
          rows={visibleRows}
          keyExtractor={(row) => String(row.apartment.id)}
          onRowClick={(row) => navigate(routes.apartmentAccount(row.apartment.id))}
          emptyMessage="لا توجد شقق."
        />
      ) : null}
      </MonthTransition>
    </Screen>
  );
}

const styles = StyleSheet.create({
  summaryRow: {
    flexDirection: 'row',
    gap: theme.spacingScale.cardGap,
  },
  specialLink: {
    minHeight: theme.sizes.touchCompact,
    borderRadius: theme.radius,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  specialLinkContent: { flexDirection: 'row', alignItems: 'center', gap: theme.spacingScale.xs },
  specialLinkText: {
    color: theme.colors.onPrimary,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
  },
  summaryCard: {
    flex: 1,
    minHeight: theme.sizes.statCard,
  },
  summaryLabel: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.body,
    textAlign: 'auto',
  },
  switchRow: {
    minHeight: theme.sizes.touchMedium,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacingScale.xs,
  },
  switchLabel: {
    color: theme.colors.text,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
  switchState: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacingScale.xs,
  },
  switchStateText: {
    color: theme.colors.secondaryText,
    fontSize: 13,
    fontFamily: theme.typography.bold,
  },
  message: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.body,
    textAlign: 'center',
  },
  error: {
    color: theme.colors.danger,
    fontSize: theme.typography.body,
    textAlign: 'auto',
  },
  cell: { color: theme.colors.text, fontSize: 13 },
  cellBold: { color: theme.colors.text, fontSize: 13, fontFamily: theme.typography.bold },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  payAction: {
    height: 32,
    minHeight: 32,
    paddingHorizontal: 10,
    alignSelf: 'center',
  },
  advanceAction: {
    height: 32,
    minHeight: 32,
    paddingHorizontal: 10,
    alignSelf: 'center',
  },
});
