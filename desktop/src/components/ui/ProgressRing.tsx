import { AppText } from '@/components/ui/AppText';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from '@/rn';

import { useMotion } from '@/hooks/useMotion';
import { theme } from '@/theme';

export interface ProgressRingProps {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
  style?: ViewStyle;
}

export function ProgressRing({
  progress,
  size = theme.sizes.progressRing,
  strokeWidth = theme.sizes.progressStroke,
  color = theme.colors.primary,
  label,
  style,
}: ProgressRingProps) {
  const motion = useMotion();
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const target = Math.max(0, Math.min(100, progress));
  const [percentage, setPercentage] = useState(motion.enabled ? 0 : target);

  useEffect(() => {
    if (!motion.enabled) {
      setPercentage(target);
      return;
    }
    const raf = requestAnimationFrame(() => setPercentage(target));
    return () => cancelAnimationFrame(raf);
  }, [motion.enabled, target]);

  const duration = motion.enabled ? motion.durations.slow : 0;

  return (
    <View
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={target}
      style={[styles.container, { width: size, height: size }, style]}>
      <svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <circle cx={size / 2} cy={size / 2} r={radius} stroke={theme.colors.border} strokeWidth={strokeWidth} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - percentage / 100)}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: `stroke-dashoffset ${duration}ms ease` }}
        />
      </svg>
      <AppText style={styles.label}>{label ?? `${Math.round(progress)}٪`}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center' },
  label: { color: theme.colors.text, fontSize: theme.typography.body, fontFamily: theme.typography.extraBold },
});
