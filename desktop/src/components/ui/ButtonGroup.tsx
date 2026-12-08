import { StyleSheet, View, type StyleProp, type ViewStyle } from '@/rn';
import type { ReactNode } from 'react';

export interface ButtonGroupProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Lays out a set of buttons in one horizontal, wrapping row instead of the
 * full-width stacked column every page got by default (a plain View is a
 * flex column whose children stretch to its width - see rn/components.tsx).
 * Each button keeps its own natural width.
 */
export function ButtonGroup({ children, style }: ButtonGroupProps) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 12,
  },
});
