import { AppText } from '@/components/ui/AppText';
import { useNavigate } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from '@/rn';

import {
  addApartment,
  listApartments,
  softDeleteApartment,
  updateApartment,
  type Apartment,
} from '@/db/apartments';
import { BigButton } from '@/components/ui/BigButton';
import { AppBottomSheet } from '@/components/ui/AppBottomSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { FormField } from '@/components/ui/FormField';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SuccessSheet } from '@/components/ui/SuccessSheet';
import { theme } from '@/components/ui/theme';
import { arabicErrorMessage } from '@/services/errors';
import { routes } from '@/router/routes';

export default function ApartmentsScreen() {
  const navigate = useNavigate();
  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editorVisible, setEditorVisible] = useState(false);
  const [editing, setEditing] = useState<Apartment | null>(null);
  const [number, setNumber] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDeactivate, setPendingDeactivate] = useState<Apartment | null>(null);
  const [confirmSaveVisible, setConfirmSaveVisible] = useState(false);
  const [successVisible, setSuccessVisible] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setApartments(await listApartments());
    } catch (loadError) {
      setError(arabicErrorMessage(loadError, 'تعذر تحميل الشقق. حاول مرة أخرى.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setNumber('');
    setOwnerName('');
    setEditorVisible(true);
  };

  const openEdit = (apartment: Apartment) => {
    setEditing(apartment);
    setNumber(apartment.number);
    setOwnerName(apartment.owner_name);
    setEditorVisible(true);
  };

  const save = async (confirmed = false) => {
    const trimmedNumber = number.trim();
    if (!trimmedNumber) {
      setError('اكتب رقم الشقة أولاً.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const allApartments = await listApartments(true);
      if (allApartments.some((item) => item.number === trimmedNumber && item.id !== editing?.id)) {
        setError('رقم الشقة مستخدم من قبل. اكتب رقماً آخر.');
        setConfirmSaveVisible(false);
        return;
      }
      if (editing && !confirmed) {
        setConfirmSaveVisible(true);
        return;
      }
      if (editing) {
        await updateApartment(editing.id, {
          number: trimmedNumber,
          owner_name: ownerName,
          active: 1,
        });
      } else {
        await addApartment(trimmedNumber, ownerName);
      }
      setConfirmSaveVisible(false);
      setEditorVisible(false);
      await load();
      setSuccessVisible(true);
    } catch (saveError) {
      setError(arabicErrorMessage(saveError, 'تعذر حفظ الشقة. تحقق من البيانات وحاول مرة أخرى.'));
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async () => {
    if (!pendingDeactivate) return;
    try {
      await softDeleteApartment(pendingDeactivate.id);
      setPendingDeactivate(null);
      await load();
    } catch (deleteError) {
      setError(arabicErrorMessage(deleteError, 'تعذر إيقاف الشقة. حاول مرة أخرى.'));
      setPendingDeactivate(null);
    }
  };

  const visibleApartments = apartments.filter((apartment) => {
    const query = search.trim().toLocaleLowerCase();
    return (
      !query
      || apartment.number.toLocaleLowerCase().includes(query)
      || apartment.owner_name.toLocaleLowerCase().includes(query)
    );
  });

  const columns: DataTableColumn<Apartment>[] = [
    {
      key: 'number',
      label: 'رقم الشقة',
      width: '120px',
      sortValue: (apartment) => apartment.number,
      render: (apartment) => <AppText style={styles.cellBold}>{apartment.number}</AppText>,
    },
    {
      key: 'owner',
      label: 'اسم المالك',
      sortValue: (apartment) => apartment.owner_name,
      render: (apartment) => (
        <AppText style={styles.cell}>{apartment.owner_name || 'اسم المالك غير مسجل'}</AppText>
      ),
    },
    {
      key: 'actions',
      label: '',
      width: '220px',
      align: 'end',
      render: (apartment) => (
        <View style={styles.rowActions}>
          <Pressable onPress={(event) => { event.stopPropagation(); openEdit(apartment); }} style={styles.actionButton}>
            <AppText style={styles.actionText}>تعديل</AppText>
          </Pressable>
          <Pressable onPress={(event) => { event.stopPropagation(); setPendingDeactivate(apartment); }} style={styles.actionButton}>
            <AppText style={styles.deleteText}>إيقاف الشقة</AppText>
          </Pressable>
        </View>
      ),
    },
  ];

  return (
    <>
      <Screen>
        <ScreenHeader subtitle="إضافة وتعديل بيانات الشقق" />
        <View style={styles.toolbar}>
          <View style={styles.searchField}>
            <FormField
              label="بحث برقم الشقة أو اسم المالك"
              value={search}
              onChangeText={setSearch}
              placeholder="اكتب للبحث"
              autoCorrect={false}
            />
          </View>
          <BigButton title="إضافة شقة" onPress={openNew} />
        </View>
        {error ? <AppText style={styles.error}>{error}</AppText> : null}
        {loading ? (
          <View style={styles.skeletonList}>
            <Skeleton height={44} />
            <Skeleton height={44} />
            <Skeleton height={44} />
          </View>
        ) : (
          <DataTable
            columns={columns}
            rows={visibleApartments}
            keyExtractor={(apartment) => String(apartment.id)}
            onRowClick={(apartment) => navigate(routes.apartmentAccount(apartment.id))}
            emptyMessage={search ? 'لا توجد شقق تطابق البحث.' : 'لا توجد شقق بعد. أضف أول شقة.'}
          />
        )}
      </Screen>

      <AppBottomSheet
        visible={editorVisible}
        title={editing ? 'تعديل الشقة' : 'إضافة شقة'}
        isDirty={number.trim() !== '' || ownerName.trim() !== ''}
        onClose={() => setEditorVisible(false)}
        onConfirm={saving ? undefined : () => void save()}
        footer={
          <>
            <BigButton
              title={editing ? 'تأكيد الحفظ' : 'حفظ الشقة'}
              loading={saving}
              onPress={() => void save()}
            />
            <BigButton title="إلغاء" variant="secondary" onPress={() => setEditorVisible(false)} />
          </>
        }>
        <FormField label="رقم الشقة" value={number} onChangeText={setNumber} />
        <FormField
          label="اسم المالك"
          value={ownerName}
          onChangeText={setOwnerName}
          placeholder="اختياري"
        />
        {error ? <AppText style={styles.error}>{error}</AppText> : null}
      </AppBottomSheet>

      <ConfirmDialog
        visible={confirmSaveVisible}
        title="حفظ التعديلات"
        message="هل تريد حفظ التغييرات على بيانات هذه الشقة؟"
        confirmDisabled={saving}
        onConfirm={() => void save(true)}
        onCancel={() => setConfirmSaveVisible(false)}
      />

      <SuccessSheet
        visible={successVisible}
        message="تم حفظ بيانات الشقة."
        onDismiss={() => setSuccessVisible(false)}
      />

      <ConfirmDialog
        visible={pendingDeactivate !== null}
        title="إيقاف الشقة"
        message={`هل تريد إيقاف الشقة ${pendingDeactivate?.number ?? ''}؟ ستبقى بياناتها السابقة محفوظة.`}
        confirmLabel="نعم، أوقفها"
        destructive
        onConfirm={() => void deactivate()}
        onCancel={() => setPendingDeactivate(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacingScale.sm },
  searchField: { flex: 1 },
  skeletonList: { gap: theme.spacingScale.xs },
  cell: { color: theme.colors.text, fontSize: 13 },
  cellBold: { color: theme.colors.text, fontSize: 13, fontFamily: theme.typography.bold },
  rowActions: { flexDirection: 'row', gap: theme.spacingScale.sm, justifyContent: 'flex-end' },
  actionButton: {
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    color: theme.colors.primary,
    fontSize: 13,
    fontFamily: theme.typography.bold,
  },
  deleteText: {
    color: theme.colors.danger,
    fontSize: 13,
    fontFamily: theme.typography.bold,
  },
  error: {
    color: theme.colors.danger,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
});
