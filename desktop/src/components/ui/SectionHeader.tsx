import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from '@/rn';

import { AppText } from './AppText';
import { theme } from '@/theme';

export interface SectionHeaderProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  style?: ViewStyle;
  size?: 'screen' | 'section';
  /** Overrides the title's font size for a page with its own spec, without affecting every other caller's default. */
  titleSize?: number;
}

export function SectionHeader({ title, subtitle, action, style, size = 'section', titleSize }: SectionHeaderProps) {
  return (
    <View style={[styles.container, style]}>
      <View style={styles.titleContainer}>
        {title ? (
          <AppText
            accessibilityRole="header"
            numberOfLines={2}
            style={[styles.title, size === 'screen' && styles.screenTitle, titleSize !== undefined && { fontSize: titleSize }]}>
            {title}
          </AppText>
        ) : null}
        {subtitle ? <AppText style={styles.subtitle}>{subtitle}</AppText> : null}
      </View>
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacingScale.sm,
    direction: 'rtl',
  },
  titleContainer: {
    flex: 1,
    minWidth: 0,
    gap: theme.spacingScale.xs,
  },
  title: {
    color: theme.colors.text,
    fontSize: theme.typography.heading,
    fontFamily: theme.typography.extraBold,
  },
  screenTitle: {
    fontSize: theme.typography.title,
  },
  subtitle: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.fontFamily,
  },
  action: {
    flexShrink: 0,
    maxWidth: '55%',
    minWidth: 0,
    alignItems: 'flex-end',
  },
});
