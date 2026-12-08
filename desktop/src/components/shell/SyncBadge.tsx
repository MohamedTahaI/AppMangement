import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { AppText } from '@/components/ui/AppText';
import { Pressable, StyleSheet, View } from '@/rn';
import { getSyncStatus, type SyncStatus } from '@/services/sync';
import { routes } from '@/router/routes';
import { theme } from '@/theme';

function syncLabel(status: SyncStatus): string {
  if (status.state === 'unbound') return 'غير مربوط';
  if (status.state === 'failed') return 'فشل';
  if (status.state === 'waiting') return 'في انتظار التحديث';
  return 'متزامن';
}

/** Sync-status indicator: shown inline in the TopBar above 1100px, and in the sidebar footer below it (see global.css .topbar-sync-*). */
export function SyncBadge({ className }: { className?: string }) {
  const navigate = useNavigate();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    state: 'unbound',
    lastSyncedAt: null,
    error: null,
    pendingCount: 0,
  });
  const refreshTimer = useRef<number>();

  useEffect(() => {
    const refresh = () => void getSyncStatus().then(setSyncStatus).catch(() => undefined);
    refresh();
    refreshTimer.current = window.setInterval(refresh, 15000);
    return () => window.clearInterval(refreshTimer.current);
  }, []);

  return (
    <View className={className}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`حالة المزامنة: ${syncLabel(syncStatus)}`}
        onPress={() => navigate(routes.sync)}
        style={styles.syncIndicator}
      >
        <View
          style={[
            styles.syncDot,
            syncStatus.state === 'synced' && styles.synced,
            syncStatus.state === 'waiting' && styles.waiting,
            syncStatus.state === 'failed' && styles.failed,
          ]}
        />
        <AppText style={styles.syncText} numberOfLines={1}>{syncLabel(syncStatus)}</AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  syncIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingInline: theme.spacingScale.sm,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.background,
  },
  syncDot: { width: 10, height: 10, borderRadius: theme.radii.pill, backgroundColor: theme.colors.unbound },
  synced: { backgroundColor: theme.colors.success },
  waiting: { backgroundColor: theme.colors.warning },
  failed: { backgroundColor: theme.colors.danger },
  syncText: { color: theme.colors.secondaryText, fontSize: 12, fontFamily: theme.typography.medium },
});
