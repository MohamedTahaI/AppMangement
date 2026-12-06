import { View, type ViewStyle } from '@/rn';
import type { ReactElement } from 'react';

import { theme } from '@/theme';

export interface ScreenProps {
  children: React.ReactNode;
  style?: ViewStyle;
  contentContainerStyle?: ViewStyle;
  /** When given, this class drives the content wrapper's padding instead of the default inline 24px - for a page that needs a different/responsive padding (e.g. a wider gutter above 1280px). */
  contentClassName?: string;
  refreshControl?: ReactElement;
  testID?: string;
}

/**
 * Screen wrapper used by every screen in the app.
 * Content is centered with a max width of 1280px and 24px padding, matching
 * the desktop content-area spec. Does not scroll itself - the app shell's
 * content area (AppShell.tsx) is the single scrolling element, so a page can
 * grow taller than the window and still be reached by scrolling up there.
 * refreshControl is accepted for API compatibility but unused (no
 * pull-to-refresh gesture on desktop).
 */
export function Screen({ children, style, contentContainerStyle, contentClassName }: ScreenProps) {
  return (
    <View style={[styles.root, style]}>
      <View
        className={contentClassName}
        style={{
          width: '100%',
          maxWidth: 1280,
          minWidth: 0,
          marginInline: 'auto',
          ...(contentClassName ? null : { padding: theme.spacingScale.md }),
          gap: theme.spacingScale.cardGap,
          ...contentContainerStyle,
        }}
      >
        {children}
      </View>
    </View>
  );
}

const styles = {
  root: { width: '100%', minWidth: 0, flex: '1 0 auto', backgroundColor: theme.colors.background },
};
