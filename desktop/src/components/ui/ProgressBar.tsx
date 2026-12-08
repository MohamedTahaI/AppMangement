import { useEffect, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from '@/rn';

import { useMotion } from '@/hooks/useMotion';
import { theme } from '@/theme';

export interface ProgressBarProps {
  progress: number;
  color?: string;
  trackColor?: string;
  height?: number;
  style?: ViewStyle;
}

export function ProgressBar({
  progress,
  color = theme.colors.primary,
  trackColor = theme.colors.border,
  height = theme.sizes.progressBar,
  style,
}: ProgressBarProps) {
  const motion = useMotion();
  const target = Math.max(0, Math.min(100, progress));
  const [width, setWidth] = useState(motion.enabled ? 0 : target);

  useEffect(() => {
    if (!motion.enabled) {
      setWidth(target);
      return;
    }
    const raf = requestAnimationFrame(() => setWidth(target));
    return () => cancelAnimationFrame(raf);
  }, [motion.enabled, target]);

  const duration = motion.enabled ? motion.durations.slow : 0;

  return (
    <View
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={target}
      style={[styles.track, { height, backgroundColor: trackColor }, style]}>
      <View
        style={[
          styles.fill,
          {
            backgroundColor: color,
            insetInlineStart: 0,
            width: `${width}%`,
            transition: `width ${duration}ms ease`,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', overflow: 'hidden', borderRadius: theme.radii.pill, position: 'relative' },
  fill: { height: '100%', borderRadius: theme.radii.pill, position: 'absolute', top: 0 },
});
