import { SectionHeader } from '@/components/ui/SectionHeader';
import { AppText } from '@/components/ui/AppText';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from '@/rn';

import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterBar, type FilterStatus } from '@/components/ui/FilterBar';
import { getCurrentMonth, getMonthLabel } from '@/components/ui/MonthPicker';
import { MonthTransition } from '@/components/ui/MonthTransition';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatusChip } from '@/components/ui/StatusChip';
import { theme } from '@/components/ui/theme';
import { formatMoney } from '@/utils/format';
import { getUnpaidForMonth, getUnpaidForSpecial, type UnpaidCharge } from '@/services/billing';
import { arabicErrorMessage } from '@/services/errors';
import { listSpecialCollectionSummaries, type SpecialCollectionSummary } from '@/services/specialCollections';
import { routes } from '@/router/routes';

type Mode = 'monthly' | 'special';

export default function OverdueScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<Mode>(searchParams.get('mode') === 'special' ? 'special' : 'monthly');
  const [month, setMonth] = useState(searchParams.get('month') ?? getCurrentMonth());
  const [collections, setCollections] = useState<SpecialCollectionSummary[]>([]);
  const [specialId, setSpecialId] = useState<number | null>(
    searchParams.get('specialId') ? Number(searchParams.get('specialId')) : null,
  );
  const [rows, setRows] = useState<UnpaidCharge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [sort, setSort] = useState('remaining');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const activeCollections = await listSpecialCollectionSummaries();
      setCollections(activeCollections);
      if (mode === 'monthly') {
        setRows(await getUnpaidForMonth(month));
      } else {
        const selectedId =
          specialId && activeCollections.some((item) => item.id === specialId)
            ? specialId
            : activeCollections[0]?.id ?? null;
        setSpecialId(selectedId);
        const outstanding = selectedId ? await getUnpaidForSpecial(selectedId) : [];
        setRows(outstanding.filter((row) => row.status === 'unpaid'));
      }
    } catch (loadError) {
      setError(arabicErrorMessage(loadError, 'تعذر تحميل قائمة المتأخرين. حاول مرة أخرى.'));
    } finally {
      setLoading(false);
    }
  }, [mode, month, specialId]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedSpecial = collections.find((item) => item.id === specialId);
  const visibleRows = rows
    .filter((row) => statusFilter === 'all' || row.status === statusFilter)
    .filter((row) => `${row.apartmentNumber} ${row.ownerName}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => sort === 'apartment'
      ? a.apartmentNumber.localeCompare(b.apartmentNumber, undefined, { numeric: true })
      : b.remaining - a.remaining);

  const columns: DataTableColumn<UnpaidCharge>[] = [
    {
      key: 'apartment',
      label: 'الشقة',
      width: '110px',
      sortValue: (row) => row.apartmentNumber,
      render: (row) => <AppText style={styles.cellBold}>{row.apartmentNumber}</AppText>,
    },
    {
      key: 'owner',
      label: 'المالك',
      hideBelow: 900,
      sortValue: (row) => row.ownerName,
      render: (row) => <AppText style={styles.cell}>{row.ownerName || 'اسم المالك غير مسجل'}</AppText>,
    },
    {
      key: 'status',
      label: 'الحالة',
      width: '120px',
      render: (row) => <StatusChip status={row.status} />,
    },
    {
      key: 'remaining',
      label: 'المتبقي',
      width: '140px',
      align: 'end',
      sortValue: (row) => row.remaining,
      render: (row) => <AppText style={styles.cellBold}>{formatMoney(row.remaining)}</AppText>,
    },
    {
      key: 'actions',
      label: '',
      width: '110px',
      align: 'end',
      render: (row) => (
        <Pressable
          style={styles.payAction}
          onPress={(event) => {
            event.stopPropagation();
            if (mode === 'monthly') {
              navigate(`${routes.payment}?apartmentId=${row.apartmentId}&month=${month}`);
            } else if (row.specialId) {
              navigate(`${routes.specialDetails(row.specialId)}?payApartmentId=${row.apartmentId}`);
            }
          }}>
          <AppText style={styles.payActionText}>دفع</AppText>
        </Pressable>
      ),
    },
  ];

  return (
    <Screen>
      <ScreenHeader subtitle="الشقق التي عليها مبالغ متبقية" />
      <SegmentedControl<Mode>
        value={mode}
        options={[
          { value: 'monthly', label: 'الفاتورة الشهرية' },
          { value: 'special', label: 'تحصيل خاص' },
        ]}
        onChange={setMode}
      />

      {mode === 'monthly' ? (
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
          defaultSort="remaining"
          onSortChange={setSort}
          resultCount={visibleRows.length}
          totalCount={rows.length}
          totalAmount={visibleRows.reduce((sum, row) => sum + row.remaining, 0)}
          onClear={() => { setSearch(''); setStatusFilter('all'); setSort('remaining'); setMonth(getCurrentMonth()); }}
        />
      ) : (
        <View style={styles.collectionPicker}>
          <SectionHeader title="اختر التحصيل الخاص" />
          {loading ? (
            <Skeleton height={theme.sizes.skeletonRow} />
          ) : collections.length === 0 ? (
            <EmptyState
              message="لا توجد تحصيلات خاصة نشطة. أنشئ تحصيلاً جديداً للبدء."
              actionLabel="تحصيل جديد"
              onAction={() => navigate(`${routes.specials}?create=1`)}
            />
          ) : (
            <View style={styles.collectionChoices}>
              {collections.map((collection) => {
                const selected = specialId === collection.id;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    key={collection.id}
                    onPress={() => setSpecialId(collection.id)}
                    style={[styles.collectionChoice, selected && styles.collectionSelected]}>
                    <AppText style={[styles.collectionText, selected && styles.collectionTextSelected]}>
                      {collection.title}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}
      {mode === 'special' && selectedSpecial ? (
        <AppText style={styles.context}>المتأخرون في: {selectedSpecial.title}</AppText>
      ) : null}
      {mode === 'special' && selectedSpecial ? (
        <FilterBar
          search={search}
          onSearchChange={setSearch}
          status={statusFilter}
          onStatusChange={setStatusFilter}
          sort={sort}
          sortOptions={[
            { value: 'apartment', label: 'رقم الشقة' },
            { value: 'remaining', label: 'أكبر متبقي' },
          ]}
          defaultSort="remaining"
          onSortChange={setSort}
          resultCount={visibleRows.length}
          totalCount={rows.length}
          totalAmount={visibleRows.reduce((sum, row) => sum + row.remaining, 0)}
          onClear={() => { setSearch(''); setStatusFilter('all'); setSort('remaining'); }}
        />
      ) : null}
      {mode === 'monthly' || selectedSpecial ? <MonthTransition month={month}>
      {error ? <AppText style={styles.error}>{error}</AppText> : null}
      {loading ? (
        <View style={styles.loadingList}>
          <Skeleton height={theme.sizes.skeletonRow} />
          <Skeleton height={theme.sizes.skeletonRow} />
          <Skeleton height={theme.sizes.skeletonRow} />
        </View>
      ) : null}
      {!loading && visibleRows.length === 0 ? (
        <EmptyState
          message={
            mode === 'monthly'
              ? `لا توجد مبالغ متأخرة في ${getMonthLabel(month)}.`
              : 'لا توجد شقق لم تدفع هذا التحصيل.'
          }
        />
      ) : null}
      {!loading && visibleRows.length > 0 ? (
        <DataTable
          columns={columns}
          rows={visibleRows}
          keyExtractor={(row) => String(row.chargeId)}
          onRowClick={(row) => navigate(routes.apartmentAccount(row.apartmentId))}
          emptyMessage="لا توجد شقق متأخرة."
        />
      ) : null}
      </MonthTransition> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  collectionPicker: {
    gap: theme.spacingScale.xs,
  },
  collectionChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacingScale.xs,
    paddingVertical: theme.spacingScale.xs,
  },
  collectionChoice: {
    flexShrink: 0,
    width: theme.sizes.specialCardWidth,
    minHeight: theme.sizes.touch,
    paddingHorizontal: theme.spacingScale.sm,
    justifyContent: 'center',
    borderRadius: theme.radius,
    borderWidth: theme.borderWidths.hairline,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  collectionSelected: {
    borderWidth: theme.borderWidths.strong,
    borderColor: theme.colors.primary,
  },
  collectionText: {
    color: theme.colors.text,
    fontSize: theme.typography.body,
    textAlign: 'auto',
  },
  collectionTextSelected: {
    color: theme.colors.primary,
    fontFamily: theme.typography.extraBold,
  },
  context: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.body,
    textAlign: 'auto',
  },
  error: {
    color: theme.colors.danger,
    fontSize: theme.typography.body,
    textAlign: 'auto',
  },
  loadingList: {
    gap: theme.spacingScale.xs,
  },
  cell: { color: theme.colors.text, fontSize: 13 },
  cellBold: { color: theme.colors.text, fontSize: 13, fontFamily: theme.typography.bold },
  payAction: {
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payActionText: {
    color: theme.colors.primary,
    fontSize: 13,
    fontFamily: theme.typography.bold,
  },
});
