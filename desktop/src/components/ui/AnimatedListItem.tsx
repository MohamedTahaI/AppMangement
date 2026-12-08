import { useEffect, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from '@/rn';

import { useMotion } from '@/hooks/useMotion';
import { theme } from '@/theme';

export interface AnimatedListItemProps {
  index: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** reanimated withDelay+withTiming replaced by a CSS transition fired after a setTimeout. */
export function AnimatedListItem({ index, children, style }: AnimatedListItemProps) {
  const motion = useMotion();
  const shouldAnimate = index < 10 && motion.enabled;
  const [entered, setEntered] = useState(!shouldAnimate);

  useEffect(() => {
    if (!shouldAnimate) {
      setEntered(true);
      return;
    }
    setEntered(false);
    const delay = Math.min(index, 9) * theme.motion.stagger;
    const timer = window.setTimeout(() => setEntered(true), delay);
    return () => window.clearTimeout(timer);
  }, [index, shouldAnimate]);

  const duration = motion.enabled ? motion.durations.normal : 0;

  return (
    <View
      style={[
        style,
        {
          opacity: entered ? 1 : 0,
          transform: entered ? 'translateY(0)' : 'translateY(10px)',
          transition: `opacity ${duration}ms ease, transform ${duration}ms ease`,
        },
      ]}
    >
      {children}
    </View>
  );
}
