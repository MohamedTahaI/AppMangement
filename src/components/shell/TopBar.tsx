import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';

import { AppText } from '@/components/ui/AppText';
import { MaterialIcons } from '@/components/ui/Icon';
import { SyncBadge } from '@/components/shell/SyncBadge';
import { Pressable, StyleSheet, TextInput, View } from '@/rn';
import { listApartments } from '@/db/apartments';
import { routes } from '@/router/routes';
import { theme } from '@/theme';

const PAGE_TITLES: Record<string, string> = {
  [routes.home]: 'الرئيسية',
  [routes.collection]: 'الفاتورة الشهرية',
  [routes.specials]: 'التحصيلات الخاصة',
  [routes.overdue]: 'المتأخرين',
  [routes.expenses]: 'المصروفات',
  [routes.expenseCategories]: 'أنواع المصروفات',
  [routes.apartments]: 'الشقق',
  [routes.monthStatement]: 'كشف الشهر',
  [routes.ledger]: 'سجل العمليات',
  [routes.adjustments]: 'تعديل الرصيد',
  [routes.fee]: 'قيمة الفاتورة',
  [routes.backup]: 'نسخة احتياطية واستعادة',
  [routes.export]: 'تصدير التقارير',
  [routes.sync]: 'الجدول الأونلاين',
  [routes.building]: 'بيانات العمارة',
  [routes.appPin]: 'الرقم السري',
  [routes.payment]: 'تسجيل دفعة',
  [routes.chooseApartment]: 'اختيار شقة',
};

function pageTitleFor(pathname: string): string {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  if (pathname.startsWith('/apartment-account/')) return 'حساب الشقة';
  if (pathname.startsWith('/special-details/')) return 'تفاصيل التحصيل';
  return 'مدير العمارة';
}

const ACTIONS = [
  { key: 'payment', label: 'تسجيل دفعة', icon: 'payments', primary: true, path: routes.chooseApartment },
  { key: 'expense', label: 'إضافة مصروف', icon: 'receipt-long', primary: false, path: `${routes.expenses}?add=1` },
  { key: 'special', label: 'تحصيل جديد', icon: 'account-balance-wallet', primary: false, path: `${routes.specials}?create=1` },
  { key: 'adjustment', label: 'تعديل الرصيد', icon: 'tune', primary: false, path: routes.adjustments },
] as const;

export function TopBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuRect, setMenuRect] = useState<{ top: number; right: number } | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const updateRect = () => {
      const rect = menuButtonRef.current?.getBoundingClientRect();
      if (rect) setMenuRect({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
    };
    updateRect();
    const onDocClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        menuButtonRef.current && !menuButtonRef.current.contains(target)
        && menuPanelRef.current && !menuPanelRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updateRect);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updateRect);
    };
  }, [menuOpen]);

  const runSearch = async () => {
    const query = search.trim();
    if (!query) return;
    setSearchError(null);
    const apartments = await listApartments();
    const match = apartments.find(
      (apartment) => apartment.number === query || apartment.owner_name.includes(query),
    ) ?? apartments.find((apartment) => apartment.number.includes(query));
    if (match) {
      setSearch('');
      navigate(routes.apartmentAccount(match.id));
    } else {
      setSearchError('لا توجد شقة مطابقة.');
    }
  };

  return (
    <View style={styles.root}>
      <AppText numberOfLines={1} style={styles.title}>
        {pageTitleFor(location.pathname)}
      </AppText>

      <View className="topbar-actions-full" style={styles.actions}>
        {ACTIONS.map((action) => (
          <Pressable
            key={action.key}
            accessibilityRole="button"
            onPress={() => navigate(action.path)}
            style={[styles.actionButton, action.primary && styles.actionPrimary]}
          >
            <MaterialIcons name={action.icon} size={18} color={action.primary ? theme.colors.onPrimary : theme.colors.primary} />
            <AppText className="topbar-action-label" style={action.primary ? styles.actionPrimaryText : styles.actionText}>
              {action.label}
            </AppText>
          </Pressable>
        ))}
      </View>

      <div className="topbar-actions-menu" style={{ position: 'relative' }}>
        <Pressable
          ref={menuButtonRef}
          accessibilityRole="button"
          accessibilityLabel="إجراءات"
          onPress={() => setMenuOpen((value) => !value)}
          style={[styles.actionButton, styles.actionPrimary]}
        >
          <MaterialIcons name="add" size={18} color={theme.colors.onPrimary} />
          <AppText style={styles.actionPrimaryText}>إجراءات</AppText>
        </Pressable>
        {menuOpen && menuRect
          ? createPortal(
              <View
                ref={menuPanelRef}
                style={[styles.menuDropdown, { position: 'fixed', top: menuRect.top, insetInlineEnd: menuRect.right }]}
              >
                {ACTIONS.map((action) => (
                  <Pressable
                    key={action.key}
                    accessibilityRole="button"
                    onPress={() => {
                      setMenuOpen(false);
                      navigate(action.path);
                    }}
                    style={styles.menuItem}
                  >
                    <MaterialIcons name={action.icon} size={18} color={theme.colors.primary} />
                    <AppText style={styles.menuItemText}>{action.label}</AppText>
                  </Pressable>
                ))}
              </View>,
              document.body,
            )
          : null}
      </div>

      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <MaterialIcons name="search" size={18} color={theme.colors.secondaryText} />
          <TextInput
            value={search}
            onChangeText={(value) => {
              setSearch(value);
              setSearchError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void runSearch();
            }}
            placeholder="بحث برقم الشقة أو اسم المالك"
            accessibilityLabel="بحث"
            style={styles.searchInput}
          />
        </View>
        {searchError ? <AppText style={styles.searchError}>{searchError}</AppText> : null}
      </View>

      <SyncBadge className="topbar-sync-inline" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    height: 64,
    flexShrink: 0,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacingScale.sm,
    paddingInline: theme.spacingScale.md,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: theme.borderWidths.hairline,
    borderBottomColor: theme.colors.border,
    overflow: 'hidden',
  },
  title: {
    color: theme.colors.text,
    fontSize: 22,
    fontFamily: theme.typography.extraBold,
    textAlign: 'auto',
    flexShrink: 1,
    minWidth: 80,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacingScale.xs, flexShrink: 0 },
  actionButton: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingInline: theme.spacingScale.sm,
    borderRadius: theme.radii.sm,
    borderWidth: theme.borderWidths.hairline,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  actionPrimary: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  actionText: { color: theme.colors.primary, fontSize: 13, fontFamily: theme.typography.bold },
  actionPrimaryText: { color: theme.colors.onPrimary, fontSize: 13, fontFamily: theme.typography.bold },
  menuDropdown: {
    minWidth: 180,
    paddingBlock: theme.spacingScale.xs,
    borderRadius: theme.radii.sm,
    borderWidth: theme.borderWidths.hairline,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    boxShadow: '0 12px 28px rgba(15,23,42,0.18)',
    // Above the header and page content (rendered in a portal attached to
    // document.body, so it is never clipped by TopBar's own overflow:hidden);
    // still below dialogs (AppBottomSheet uses 200).
    zIndex: 150,
  },
  menuItem: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacingScale.xs,
    paddingInline: theme.spacingScale.sm,
  },
  menuItemText: { color: theme.colors.text, fontSize: 13, fontFamily: theme.typography.medium },
  searchWrap: { flex: '1 1 180px', minWidth: 0, position: 'relative' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingInline: theme.spacingScale.sm,
    borderRadius: theme.radii.sm,
    borderWidth: theme.borderWidths.hairline,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
    minWidth: 0,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 13 },
  searchError: {
    position: 'absolute',
    top: 40,
    insetInlineStart: 0,
    color: theme.colors.danger,
    fontSize: 12,
    fontFamily: theme.typography.bold,
  },
});
