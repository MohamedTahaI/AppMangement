import { AppText } from '@/components/ui/AppText';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pressable, StyleSheet, View } from '@/rn';

import { listApartments, type Apartment } from '@/db/apartments';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { theme } from '@/theme';
import { arabicErrorMessage } from '@/services/errors';
import { routes } from '@/router/routes';

export default function ChooseApartmentScreen() {
  const navigate = useNavigate();
  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setApartments(await listApartments());
      setError(null);
    } catch (loadError) {
      setError(arabicErrorMessage(loadError, 'تعذر تحميل الشقق.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = apartments.filter((apartment) =>
    `${apartment.number} ${apartment.owner_name}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );

  return (
    <Screen contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <ScreenHeader subtitle="حدد الشقة لتسجيل دفعة" />
        <FormField label="بحث" value={search} onChangeText={setSearch} placeholder="رقم الشقة أو اسم المالك" />
        {error ? <AppText style={styles.error}>{error}</AppText> : null}
        {loading ? <><Skeleton /><Skeleton /></> : null}
      </View>
      {loading ? null : visible.length === 0 ? (
        <EmptyState message="لا توجد شقق تطابق البحث." />
      ) : (
        <View style={styles.grid}>
          {visible.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              style={styles.cell}
              onPress={() => navigate(`${routes.payment}?apartmentId=${item.id}`)}>
              <Card style={styles.row}>
                <AppText style={styles.number}>شقة {item.number}</AppText>
                <AppText style={styles.owner}>{item.owner_name || 'اسم المالك غير مسجل'}</AppText>
              </Card>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: theme.spacingScale.xs },
  header: { gap: theme.spacingScale.xs, marginBottom: theme.spacingScale.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacingScale.xs },
  cell: { flexGrow: 1, flexBasis: '22%', minWidth: 140 },
  row: { minHeight: theme.sizes.rowLarge, justifyContent: 'center' },
  number: { color: theme.colors.text, fontSize: theme.typography.section, fontFamily: theme.typography.bold, textAlign: 'auto' },
  owner: { color: theme.colors.secondaryText, fontSize: theme.typography.body, fontFamily: theme.typography.fontFamily, textAlign: 'auto' },
  error: { color: theme.colors.danger, fontSize: theme.typography.body, fontFamily: theme.typography.bold, textAlign: 'auto' },
});
