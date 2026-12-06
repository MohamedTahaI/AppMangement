import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { AppText } from '@/components/ui/AppText';
import { MaterialIcons } from '@/components/ui/Icon';
import { SyncBadge } from '@/components/shell/SyncBadge';
import { Pressable, ScrollView, StyleSheet, View } from '@/rn';
import { getSetting } from '@/db/settings';
import { routes } from '@/router/routes';
import { theme } from '@/theme';

interface SidebarLink {
  label: string;
  icon: string;
  route?: string;
}

const GROUPS: { title: string; links: SidebarLink[] }[] = [
  { title: 'الرئيسية', links: [{ label: 'الرئيسية', icon: 'home', route: routes.home }] },
  {
    title: 'التحصيل',
    links: [
      { label: 'الفاتورة الشهرية', icon: 'payments', route: routes.collection },
      { label: 'التحصيلات الخاصة', icon: 'account-balance-wallet', route: routes.specials },
      { label: 'المتأخرين', icon: 'warning-amber', route: routes.overdue },
    ],
  },
  {
    title: 'المصروفات',
    links: [
      { label: 'مصروفات الشهر', icon: 'receipt-long', route: routes.expenses },
      { label: 'أنواع المصروفات', icon: 'category', route: routes.expenseCategories },
    ],
  },
  { title: 'الشقق', links: [{ label: 'الشقق', icon: 'apartment', route: routes.apartments }] },
  {
    title: 'التقارير',
    links: [
      { label: 'كشف الشهر', icon: 'summarize', route: routes.monthStatement },
      { label: 'سجل العمليات', icon: 'history', route: routes.ledger },
      { label: 'الكشف التاريخي', icon: 'inventory', route: routes.ledgerHistory },
    ],
  },
  {
    title: 'الإدارة',
    links: [
      { label: 'تعديل الرصيد', icon: 'tune', route: routes.adjustments },
      { label: 'قيمة الفاتورة', icon: 'price-change', route: routes.fee },
    ],
  },
  {
    title: 'البيانات',
    links: [
      { label: 'نسخة احتياطية / استعادة', icon: 'backup', route: routes.backup },
      { label: 'تصدير Excel', icon: 'file-download', route: routes.export },
      { label: 'الجدول الأونلاين', icon: 'cloud-sync', route: routes.sync },
    ],
  },
  {
    title: 'الإعدادات',
    links: [
      { label: 'بيانات العمارة', icon: 'business', route: routes.building },
      { label: 'رقم سري', icon: 'lock', route: routes.appPin },
    ],
  },
];

export function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [buildingName, setBuildingName] = useState('');

  useEffect(() => {
    void getSetting('building_name').then((value) => setBuildingName(value ?? ''));
  }, []);

  const activateLink = (link: SidebarLink) => {
    if (!link.route) return;
    navigate(link.route);
    // Clicking a link leaves the browser's own focus/active state on the
    // button; blur it so no stray highlight lingers once the route changes.
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <View className="app-sidebar" style={styles.root}>
      <View style={styles.header}>
        <MaterialIcons name="apartment" size={28} color={theme.colors.onPrimary} />
        <AppText numberOfLines={1} style={styles.headerTitle}>
          {buildingName || 'مدير العمارة'}
        </AppText>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {GROUPS.map((group) => (
          <View key={group.title} style={styles.group}>
            <AppText style={styles.groupTitle}>{group.title}</AppText>
            {group.links.map((link) => {
              const active = Boolean(link.route && link.route === location.pathname);
              return (
                <Pressable
                  key={link.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => activateLink(link)}
                  style={[styles.link, active && styles.linkActive]}
                >
                  <MaterialIcons
                    name={link.icon}
                    size={20}
                    color={active ? theme.colors.primary : theme.colors.secondaryText}
                  />
                  <AppText style={[styles.linkText, active && styles.linkTextActive]} numberOfLines={1}>
                    {link.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
      <SyncBadge className="topbar-sync-sidebar" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexShrink: 0,
    minWidth: 0,
    height: '100%',
    backgroundColor: theme.colors.surface,
    borderInlineStartWidth: theme.borderWidths.hairline,
    borderInlineStartColor: theme.colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacingScale.xs,
    height: 64,
    paddingInline: theme.spacingScale.sm,
    backgroundColor: theme.colors.primary,
    flexShrink: 0,
  },
  headerTitle: {
    flex: 1,
    color: theme.colors.onPrimary,
    fontSize: 16,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
  content: { paddingBlock: theme.spacingScale.sm, direction: 'rtl' },
  group: { paddingInline: theme.spacingScale.xs, paddingBottom: theme.spacingScale.xs },
  groupTitle: {
    paddingInline: theme.spacingScale.xs,
    paddingBottom: 6,
    paddingTop: theme.spacingScale.xs,
    color: theme.colors.muted,
    fontSize: 12,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
  link: {
    minHeight: 38,
    borderRadius: theme.radii.sm,
    paddingInline: theme.spacingScale.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: theme.spacingScale.xs,
    // Always present (not just on the active item) so React's style diff
    // never *removes* backgroundColor between renders - removing it falls
    // back to the browser's native grey button-face color instead of
    // transparent, leaving a stuck grey highlight on a previously-active link.
    backgroundColor: 'transparent',
  },
  linkActive: { backgroundColor: theme.colors.paidBackground },
  linkText: {
    flex: 1,
    color: theme.colors.text,
    fontSize: 13,
    fontFamily: theme.typography.medium,
    textAlign: 'auto',
  },
  linkTextActive: { color: theme.colors.primary, fontFamily: theme.typography.bold },
});
