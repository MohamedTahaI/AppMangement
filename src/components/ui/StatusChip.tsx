import { AppText } from '@/components/ui/AppText';
import { useEffect, useState } from 'react';
import { MaterialIcons } from '@/components/ui/Icon';
import { StyleSheet, View, type StyleProp, type ViewStyle } from '@/rn';

import { useMotion } from '@/hooks/useMotion';
import type { ChargeStatus } from '@/services/billing';
import { theme } from './theme';

const LABELS: Record<ChargeStatus, string> = {
  paid: 'مدفوع',
  partial: 'جزئي',
  unpaid: 'لم يدفع',
};

const ICONS: Record<ChargeStatus, string> = {
  paid: 'check-circle',
  partial: 'schedule',
  unpaid: 'error-outline',
};

const BACKGROUNDS: Record<ChargeStatus, string> = {
  paid: theme.colors.paidBackground,
  partial: theme.colors.partialBackground,
  unpaid: theme.colors.unpaidBackground,
};

const COLORS: Record<ChargeStatus, string> = {
  paid: theme.colors.success,
  partial: theme.colors.warning,
  unpaid: theme.colors.danger,
};

export interface StatusChipProps {
  status: ChargeStatus;
  style?: StyleProp<ViewStyle>;
}

/** reanimated withSpring bounce-on-change replaced by a CSS transition keyed off status. */
export function StatusChip({ status, style }: StatusChipProps) {
  const motion = useMotion();
  const [bounced, setBounced] = useState(true);

  useEffect(() => {
    if (!motion.enabled) {
      setBounced(true);
      return;
    }
    setBounced(false);
    const raf = requestAnimationFrame(() => setBounced(true));
    return () => cancelAnimationFrame(raf);
  }, [status, motion.enabled]);

  const duration = motion.enabled ? motion.spring.duration : 0;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: BACKGROUNDS[status],
          transform: bounced ? 'scale(1)' : 'scale(0.94)',
          transition: `transform ${duration}ms cubic-bezier(0.34, 1.56, 0.64, 1)`,
        },
        style,
      ]}
    >
      <View style={styles.content}>
        <MaterialIcons name={ICONS[status]} size={theme.sizes.iconSmall} color={COLORS[status]} />
        <AppText style={[styles.label, { color: COLORS[status] }]}>{LABELS[status]}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: theme.sizes.touch - theme.spacingScale.xs,
    paddingHorizontal: theme.spacingScale.xs,
    borderRadius: theme.radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: theme.spacingScale.xs },
  label: {
    fontSize: theme.typography.small,
    fontFamily: theme.typography.extraBold,
    textAlign: 'center',
  },
});
