import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { AppText } from '@/components/ui/AppText';
import { AppBottomSheet } from '@/components/ui/AppBottomSheet';
import { BackButton } from '@/components/ui/BackButton';
import { BigButton } from '@/components/ui/BigButton';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { MaterialIcons } from '@/components/ui/Icon';
import { formatMoney } from '@/utils/format';
import { Screen } from '@/components/ui/Screen';
import { ScreenTitle } from '@/components/ui/ScreenTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { Pressable, StyleSheet, View } from '@/rn';

import {
  addLedgerCollectionEntry,
  deleteLedgerCollectionEntry,
  getLedgerApartmentMasterList,
  listLedgerCollections,
  listLedgerExpenseItems,
  listLedgerMonths,
  saveLedgerExpenseItems,
  saveLedgerMonth,
  updateLedgerCollectionEntry,
  type LedgerCollectionInput,
  type LedgerCollectionRow,
  type LedgerExpenseItemInput,
  type LedgerExpenseItemRow,
  type LedgerMonthInput,
  type LedgerMonthRow,
} from '@/services/ledgerHistory';
import { arabicErrorMessage } from '@/services/errors';
import { theme } from '@/theme';

type TabKey = 'ledger' | 'expenses' | 'collection';

const TAB_OPTIONS = [
  { value: 'ledger' as const, label: 'الكشف الشهري' },
  { value: 'expenses' as const, label: 'بنود المصروفات' },
  { value: 'collection' as const, label: 'التحصيل بالشقق' },
];

function money(value: number | null): string {
  return value === null ? '—' : formatMoney(value);
}

function toNumberOrNull(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export default function LedgerHistoryScreen() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabKey>('ledger');
  const [months, setMonths] = useState<LedgerMonthRow[]>([]);
  const [items, setItems] = useState<LedgerExpenseItemRow[]>([]);
  const [apartments, setApartments] = useState<string[]>([]);
  const [collections, setCollections] = useState<LedgerCollectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editMonth, setEditMonth] = useState<LedgerMonthRow | null>(null);
  const [monthForm, setMonthForm] = useState<LedgerMonthInput | null>(null);
  const [monthSaving, setMonthSaving] = useState(false);
  const [monthError, setMonthError] = useState<string | null>(null);

  const [editItems, setEditItems] = useState<LedgerExpenseItemRow | null>(null);
  const [itemsForm, setItemsForm] = useState<LedgerExpenseItemInput | null>(null);
  const [itemsSaving, setItemsSaving] = useState(false);
  const [itemsError, setItemsError] = useState<string | null>(null);

  const [collectionMonth, setCollectionMonth] = useState(1);
  const [editEntry, setEditEntry] = useState<{ id: number | null; month: number } | null>(null);
  const [entryForm, setEntryForm] = useState<LedgerCollectionInput | null>(null);
  const [entrySaving, setEntrySaving] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [monthRows, itemRows, apartmentNumbers, collectionRows] = await Promise.all([
        listLedgerMonths(),
        listLedgerExpenseItems(),
        getLedgerApartmentMasterList(),
        listLedgerCollections(),
      ]);
      setMonths(monthRows);
      setItems(itemRows);
      setApartments(apartmentNumbers);
      setCollections(collectionRows);
    } catch (loadError) {
      setError(arabicErrorMessage(loadError, 'تعذر تحميل الكشف التاريخي. حاول مرة أخرى.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openMonthEditor = (row: LedgerMonthRow) => {
    setEditMonth(row);
    setMonthForm({
      opening: row.opening,
      collection: row.collection,
      expensesTotal: row.expensesTotal,
      unknownDeduction: row.unknownDeduction,
      closingPaper: row.closingPaper,
      note: row.note,
    });
    setMonthError(null);
  };

  const saveMonth = async () => {
    if (!editMonth || !monthForm) return;
    setMonthSaving(true);
    setMonthError(null);
    try {
      await saveLedgerMonth(editMonth.month, monthForm);
      setEditMonth(null);
      setMonthForm(null);
      await load();
    } catch (saveError) {
      setMonthError(arabicErrorMessage(saveError, 'تعذر حفظ بيانات الشهر. حاول مرة أخرى.'));
    } finally {
      setMonthSaving(false);
    }
  };

  const openItemsEditor = (row: LedgerExpenseItemRow) => {
    setEditItems(row);
    setItemsForm({
      guardSalary: row.guardSalary,
      garbage: row.garbage,
      cleaning: row.cleaning,
      electricity: row.electricity,
      water: row.water,
      maintenance: row.maintenance,
      other: row.other,
      otherNote: row.otherNote,
    });
    setItemsError(null);
  };

  const saveItems = async () => {
    if (!editItems || !itemsForm) return;
    setItemsSaving(true);
    setItemsError(null);
    try {
      await saveLedgerExpenseItems(editItems.month, itemsForm);
      setEditItems(null);
      setItemsForm(null);
      await load();
    } catch (saveError) {
      setItemsError(arabicErrorMessage(saveError, 'تعذر حفظ بنود المصروفات. حاول مرة أخرى.'));
    } finally {
      setItemsSaving(false);
    }
  };

  const openAddEntry = () => {
    setEditEntry({ id: null, month: collectionMonth });
    setEntryForm({ apartmentLabel: '', amount: null, note: '', isLumpSum: false });
    setEntryError(null);
  };

  const openEditEntry = (entry: LedgerCollectionRow) => {
    setEditEntry({ id: entry.id, month: entry.month });
    setEntryForm({
      apartmentLabel: entry.apartmentLabel,
      amount: entry.amount,
      note: entry.note,
      isLumpSum: entry.isLumpSum,
    });
    setEntryError(null);
  };

  const saveEntry = async () => {
    if (!editEntry || !entryForm) return;
    setEntrySaving(true);
    setEntryError(null);
    try {
      const values: LedgerCollectionInput = {
        ...entryForm,
        apartmentLabel: entryForm.isLumpSum ? null : (entryForm.apartmentLabel?.trim() || null),
      };
      if (editEntry.id === null) {
        await addLedgerCollectionEntry(editEntry.month, values);
      } else {
        await updateLedgerCollectionEntry(editEntry.id, values);
      }
      setEditEntry(null);
      setEntryForm(null);
      await load();
    } catch (saveError) {
      setEntryError(arabicErrorMessage(saveError, 'تعذر حفظ قيد التحصيل. حاول مرة أخرى.'));
    } finally {
      setEntrySaving(false);
    }
  };

  const confirmDelete = async () => {
    if (deleteTarget === null) return;
    try {
      await deleteLedgerCollectionEntry(deleteTarget);
      setDeleteTarget(null);
      await load();
    } catch (deleteError) {
      setError(arabicErrorMessage(deleteError, 'تعذر حذف القيد. حاول مرة أخرى.'));
      setDeleteTarget(null);
    }
  };

  const monthColumns: DataTableColumn<LedgerMonthRow>[] = useMemo(
    () => [
      { key: 'month', label: 'الشهر', render: (row) => `الشهر ${row.month}` },
      { key: 'opening', label: 'الرصيد المرحّل', align: 'end', render: (row) => money(row.opening) },
      { key: 'collection', label: 'التحصيل', align: 'end', render: (row) => money(row.collection) },
      { key: 'expensesTotal', label: 'المصروفات', align: 'end', render: (row) => money(row.expensesTotal) },
      { key: 'unknownDeduction', label: 'خصم مجهول', align: 'end', render: (row) => money(row.unknownDeduction) },
      { key: 'closingComputed', label: 'الختامي المحسوب', align: 'end', render: (row) => money(row.closingComputed) },
      { key: 'closingPaper', label: 'الختامي حسب الورقة', align: 'end', render: (row) => money(row.closingPaper) },
      {
        key: 'mismatch',
        label: 'الحالة',
        render: (row) =>
          row.mismatch ? (
            <AppText style={styles.mismatch}>فرق في الختامي</AppText>
          ) : row.closingPaper === null ? (
            <AppText style={styles.pending}>بيانات ناقصة</AppText>
          ) : (
            <AppText style={styles.ok}>مطابق</AppText>
          ),
      },
      { key: 'note', label: 'ملاحظة', render: (row) => row.note || '—', hideBelow: 900 },
    ],
    [],
  );

  const itemColumns: DataTableColumn<LedgerExpenseItemRow>[] = useMemo(
    () => [
      { key: 'month', label: 'الشهر', render: (row) => `الشهر ${row.month}` },
      { key: 'guardSalary', label: 'مرتب الحارس', align: 'end', render: (row) => money(row.guardSalary) },
      { key: 'garbage', label: 'القمامة', align: 'end', render: (row) => money(row.garbage) },
      { key: 'cleaning', label: 'المنظفات', align: 'end', render: (row) => money(row.cleaning) },
      { key: 'electricity', label: 'الكهرباء', align: 'end', render: (row) => money(row.electricity) },
      { key: 'water', label: 'المياه', align: 'end', render: (row) => money(row.water) },
      { key: 'maintenance', label: 'الصيانة', align: 'end', render: (row) => money(row.maintenance) },
      { key: 'other', label: 'أخرى', align: 'end', render: (row) => money(row.other) },
      { key: 'otherNote', label: 'ملاحظة "أخرى"', render: (row) => row.otherNote || '—', hideBelow: 1000 },
    ],
    [],
  );

  const monthCollections = collections.filter((entry) => entry.month === collectionMonth);
  const byApartment = new Map<string, LedgerCollectionRow[]>();
  const otherEntries: LedgerCollectionRow[] = [];
  for (const entry of monthCollections) {
    if (entry.apartmentLabel && apartments.includes(entry.apartmentLabel)) {
      byApartment.set(entry.apartmentLabel, [...(byApartment.get(entry.apartmentLabel) ?? []), entry]);
    } else {
      otherEntries.push(entry);
    }
  }

  return (
    <>
      <Screen>
        <BackButton onPress={() => navigate(-1)} label="رجوع" />
        <ScreenTitle title="الكشف التاريخي للعمارة" subtitle="الرصيد والتحصيل والمصروفات شهرياً، كما وردت في الورق" />
        <SegmentedControl value={tab} options={TAB_OPTIONS} onChange={setTab} />
        {error ? <AppText style={styles.error}>{error}</AppText> : null}
        {loading ? (
          <>
            <Skeleton height={theme.sizes.skeletonSmall} />
            <Skeleton height={theme.sizes.skeletonSmall} />
            <Skeleton height={theme.sizes.skeletonSmall} />
          </>
        ) : tab === 'ledger' ? (
          <DataTable
            columns={monthColumns}
            rows={months}
            keyExtractor={(row) => String(row.month)}
            onRowClick={openMonthEditor}
            emptyMessage="لا توجد بيانات كشف شهري بعد."
          />
        ) : tab === 'expenses' ? (
          <DataTable
            columns={itemColumns}
            rows={items}
            keyExtractor={(row) => String(row.month)}
            onRowClick={openItemsEditor}
            emptyMessage="لا توجد بنود مصروفات بعد."
          />
        ) : (
          <>
            <View style={styles.monthNav}>
              <Pressable
                accessibilityRole="button"
                disabled={collectionMonth <= 1}
                onPress={() => setCollectionMonth((value) => Math.max(1, value - 1))}
                style={styles.monthNavButton}
              >
                <MaterialIcons name="chevron-right" size={22} color={theme.colors.text} />
              </Pressable>
              <AppText style={styles.monthNavLabel}>الشهر {collectionMonth}</AppText>
              <Pressable
                accessibilityRole="button"
                disabled={collectionMonth >= 12}
                onPress={() => setCollectionMonth((value) => Math.min(12, value + 1))}
                style={styles.monthNavButton}
              >
                <MaterialIcons name="chevron-left" size={22} color={theme.colors.text} />
              </Pressable>
            </View>
            <Card variant="surface">
              {apartments.length === 0 ? (
                <EmptyState message="لا توجد شقق في القائمة الأساسية بعد." />
              ) : (
                apartments.map((number) => {
                  const entries = byApartment.get(number) ?? [];
                  return (
                    <View key={number} style={styles.collectionRow}>
                      <AppText style={styles.collectionApartment}>شقة {number}</AppText>
                      <View style={styles.collectionEntries}>
                        {entries.length === 0 ? (
                          <AppText style={styles.notWritten}>غير مسجل</AppText>
                        ) : (
                          entries.map((entry) => (
                            <Pressable
                              key={entry.id}
                              accessibilityRole="button"
                              onPress={() => openEditEntry(entry)}
                              style={styles.collectionEntry}
                            >
                              <AppText style={entry.amount === null ? styles.notWritten : styles.collectionAmount}>
                                {entry.amount === null ? 'غير مسجل' : formatMoney(entry.amount)}
                              </AppText>
                              {entry.note ? <AppText style={styles.collectionNote}>{entry.note}</AppText> : null}
                            </Pressable>
                          ))
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </Card>
            {otherEntries.length > 0 ? (
              <Card variant="surface">
                <AppText style={styles.otherTitle}>دفعات ومبالغ أخرى هذا الشهر</AppText>
                {otherEntries.map((entry) => (
                  <Pressable
                    key={entry.id}
                    accessibilityRole="button"
                    onPress={() => openEditEntry(entry)}
                    style={styles.collectionRow}
                  >
                    <AppText style={styles.collectionApartment}>
                      {entry.isLumpSum ? 'مبلغ مجمع' : entry.apartmentLabel || 'بدون شقة محددة'}
                    </AppText>
                    <View style={styles.collectionEntries}>
                      <AppText style={entry.amount === null ? styles.notWritten : styles.collectionAmount}>
                        {entry.amount === null ? 'غير مسجل' : formatMoney(entry.amount)}
                      </AppText>
                      {entry.note ? <AppText style={styles.collectionNote}>{entry.note}</AppText> : null}
                    </View>
                  </Pressable>
                ))}
              </Card>
            ) : null}
            <BigButton title="إضافة قيد تحصيل" icon="add" variant="secondary" onPress={openAddEntry} />
          </>
        )}
      </Screen>

      <AppBottomSheet
        visible={editMonth !== null}
        title={editMonth ? `تعديل بيانات الشهر ${editMonth.month}` : ''}
        onClose={() => { setEditMonth(null); setMonthForm(null); }}
        onConfirm={() => void saveMonth()}
        footer={
          <BigButton title="حفظ" loading={monthSaving} onPress={() => void saveMonth()} />
        }
      >
        {monthForm ? (
          <>
            <FormField
              label="الرصيد المرحّل"
              keyboardType="numeric"
              value={monthForm.opening === null ? '' : String(monthForm.opening)}
              onChangeText={(text: string) => setMonthForm({ ...monthForm, opening: toNumberOrNull(text) })}
            />
            <FormField
              label="التحصيل"
              keyboardType="numeric"
              value={monthForm.collection === null ? '' : String(monthForm.collection)}
              onChangeText={(text: string) => setMonthForm({ ...monthForm, collection: toNumberOrNull(text) })}
            />
            <FormField
              label="إجمالي المصروفات"
              keyboardType="numeric"
              value={monthForm.expensesTotal === null ? '' : String(monthForm.expensesTotal)}
              onChangeText={(text: string) => setMonthForm({ ...monthForm, expensesTotal: toNumberOrNull(text) })}
            />
            <FormField
              label="خصم مجهول"
              keyboardType="numeric"
              value={monthForm.unknownDeduction === null ? '' : String(monthForm.unknownDeduction)}
              onChangeText={(text: string) => setMonthForm({ ...monthForm, unknownDeduction: toNumberOrNull(text) })}
            />
            <FormField
              label="الختامي حسب الورقة"
              keyboardType="numeric"
              value={monthForm.closingPaper === null ? '' : String(monthForm.closingPaper)}
              onChangeText={(text: string) => setMonthForm({ ...monthForm, closingPaper: toNumberOrNull(text) })}
            />
            <FormField
              label="ملاحظة"
              value={monthForm.note}
              onChangeText={(text: string) => setMonthForm({ ...monthForm, note: text })}
            />
            {monthError ? <AppText style={styles.error}>{monthError}</AppText> : null}
          </>
        ) : null}
      </AppBottomSheet>

      <AppBottomSheet
        visible={editItems !== null}
        title={editItems ? `بنود مصروفات الشهر ${editItems.month}` : ''}
        onClose={() => { setEditItems(null); setItemsForm(null); }}
        onConfirm={() => void saveItems()}
        footer={<BigButton title="حفظ" loading={itemsSaving} onPress={() => void saveItems()} />}
      >
        {itemsForm ? (
          <>
            {([
              ['guardSalary', 'مرتب الحارس'],
              ['garbage', 'القمامة'],
              ['cleaning', 'المنظفات'],
              ['electricity', 'الكهرباء'],
              ['water', 'المياه'],
              ['maintenance', 'الصيانة'],
              ['other', 'أخرى'],
            ] as const).map(([key, label]) => (
              <FormField
                key={key}
                label={label}
                keyboardType="numeric"
                value={itemsForm[key] === null ? '' : String(itemsForm[key])}
                onChangeText={(text: string) => setItemsForm({ ...itemsForm, [key]: toNumberOrNull(text) })}
              />
            ))}
            <FormField
              label="ملاحظة بند (أخرى)"
              value={itemsForm.otherNote}
              onChangeText={(text: string) => setItemsForm({ ...itemsForm, otherNote: text })}
            />
            {itemsError ? <AppText style={styles.error}>{itemsError}</AppText> : null}
          </>
        ) : null}
      </AppBottomSheet>

      <AppBottomSheet
        visible={editEntry !== null}
        title={editEntry?.id === null ? 'قيد تحصيل جديد' : 'تعديل قيد التحصيل'}
        onClose={() => { setEditEntry(null); setEntryForm(null); }}
        onConfirm={() => void saveEntry()}
        footer={
          <>
            <BigButton title="حفظ" loading={entrySaving} onPress={() => void saveEntry()} />
            {editEntry?.id !== null ? (
              <BigButton
                title="حذف القيد"
                variant="danger"
                onPress={() => {
                  if (editEntry) setDeleteTarget(editEntry.id);
                  setEditEntry(null);
                  setEntryForm(null);
                }}
              />
            ) : null}
          </>
        }
      >
        {entryForm ? (
          <>
            <FormField
              label="رقم الشقة (اتركه فارغاً لمبلغ مجمع)"
              value={entryForm.apartmentLabel ?? ''}
              editable={!entryForm.isLumpSum}
              onChangeText={(text: string) => setEntryForm({ ...entryForm, apartmentLabel: text })}
            />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: entryForm.isLumpSum }}
              onPress={() => setEntryForm({ ...entryForm, isLumpSum: !entryForm.isLumpSum, apartmentLabel: null })}
              style={styles.lumpToggle}
            >
              <MaterialIcons
                name={entryForm.isLumpSum ? 'check-box' : 'check-box-outline-blank'}
                size={20}
                color={theme.colors.primary}
              />
              <AppText style={styles.lumpToggleLabel}>مبلغ مجمع (غير مرتبط بشقة واحدة)</AppText>
            </Pressable>
            <FormField
              label="المبلغ (اتركه فارغاً إن كان غير مسجل)"
              keyboardType="numeric"
              value={entryForm.amount === null ? '' : String(entryForm.amount)}
              onChangeText={(text: string) => setEntryForm({ ...entryForm, amount: toNumberOrNull(text) })}
            />
            <FormField
              label="ملاحظة"
              value={entryForm.note}
              onChangeText={(text: string) => setEntryForm({ ...entryForm, note: text })}
            />
            {entryError ? <AppText style={styles.error}>{entryError}</AppText> : null}
          </>
        ) : null}
      </AppBottomSheet>

      <ConfirmDialog
        visible={deleteTarget !== null}
        title="حذف قيد التحصيل"
        message="هل تريد حذف هذا القيد؟ لا يمكن التراجع عن الحذف."
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  error: {
    color: theme.colors.danger,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
  mismatch: { color: theme.colors.danger, fontFamily: theme.typography.bold, fontSize: theme.typography.small },
  pending: { color: theme.colors.muted, fontFamily: theme.typography.medium, fontSize: theme.typography.small },
  ok: { color: theme.colors.success, fontFamily: theme.typography.medium, fontSize: theme.typography.small },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacingScale.sm,
  },
  monthNavButton: {
    width: 36,
    height: 36,
    borderRadius: theme.radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: theme.borderWidths.hairline,
    borderColor: theme.colors.border,
  },
  monthNavLabel: {
    minWidth: 100,
    textAlign: 'center',
    fontFamily: theme.typography.bold,
    fontSize: theme.typography.section,
    color: theme.colors.text,
  },
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: theme.spacingScale.xs,
    borderBottomWidth: theme.borderWidths.hairline,
    borderBottomColor: theme.colors.border,
    gap: theme.spacingScale.sm,
  },
  collectionApartment: {
    fontFamily: theme.typography.bold,
    fontSize: theme.typography.body,
    color: theme.colors.text,
  },
  collectionEntries: { flex: 1, alignItems: 'flex-end', gap: 4 },
  collectionEntry: { alignItems: 'flex-end' },
  collectionAmount: { fontFamily: theme.typography.bold, fontSize: theme.typography.body, color: theme.colors.text },
  notWritten: { fontFamily: theme.typography.medium, fontSize: theme.typography.small, color: theme.colors.muted },
  collectionNote: { fontFamily: theme.typography.fontFamily, fontSize: theme.typography.small, color: theme.colors.secondaryText },
  otherTitle: { fontFamily: theme.typography.bold, fontSize: theme.typography.body, color: theme.colors.text, marginBottom: theme.spacingScale.xs },
  lumpToggle: { flexDirection: 'row', alignItems: 'center', gap: theme.spacingScale.xs, paddingVertical: theme.spacingScale.xs },
  lumpToggleLabel: { fontFamily: theme.typography.fontFamily, fontSize: theme.typography.body, color: theme.colors.text },
});
