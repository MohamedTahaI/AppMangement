import type { CSSProperties, ReactNode } from 'react';
import { flattenStyle, type StyleProp, type ViewStyle } from '@/rn/styles';

export interface LinearGradientProps {
  colors: string[];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'auto' | 'none';
  children?: ReactNode;
}

/** Drop-in replacement for expo-linear-gradient's <LinearGradient>. */
export function LinearGradient({
  colors,
  start = { x: 0, y: 0 },
  end = { x: 0, y: 1 },
  style,
  pointerEvents,
  children,
}: LinearGradientProps) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const angleDeg = (Math.atan2(dx, -dy) * (180 / Math.PI) + 360) % 360;
  const css: CSSProperties = {
    backgroundImage: `linear-gradient(${angleDeg}deg, ${colors.join(', ')})`,
    pointerEvents,
    ...flattenStyle(style),
  };
  return <div style={css}>{children}</div>;
}
