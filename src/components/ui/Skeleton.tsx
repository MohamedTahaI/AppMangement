import { StyleSheet, View } from '@/rn';
import { LinearGradient } from '@/components/ui/LinearGradient';

import { useMotion } from '@/hooks/useMotion';
import { theme } from '@/theme';

export interface SkeletonProps {
  height?: number;
  width?: number | `${number}%`;
  radius?: number;
}

export function Skeleton({ height = 88, width = '100%', radius = theme.radii.md }: SkeletonProps) {
  const motion = useMotion();

  return (
    <View aria-label="جارٍ التحميل" style={[styles.skeleton, { height, width, borderRadius: radius }]}>
      {motion.enabled ? (
        <View
          style={[
            styles.shimmer,
            { animation: `rn-shimmer ${theme.motion.normal}ms linear infinite` },
          ]}>
          <LinearGradient
            colors={[theme.colors.shimmerEdge, theme.colors.shimmerHighlight, theme.colors.shimmerEdge]}
            start={{ x: 1, y: 0 }}
            end={{ x: 0, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: { overflow: 'hidden', backgroundColor: theme.colors.border, position: 'relative' },
  shimmer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    insetInlineEnd: 0,
    width: theme.sizes.specialCardWidth,
  },
});
