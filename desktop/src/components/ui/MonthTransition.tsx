import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, I18nManager, type StyleProp, type ViewStyle } from '@/rn';

import { useMotion } from '@/hooks/useMotion';

export interface MonthTransitionProps {
  month: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function MonthTransition({ month, children, style }: MonthTransitionProps) {
  const motion = useMotion();
  const previousMonth = useRef(month);
  const [opacity, setOpacity] = useState(1);
  const [translateX, setTranslateX] = useState(0);

  useEffect(() => {
    if (previousMonth.current === month) return;
    const direction = month > previousMonth.current ? 1 : -1;
    previousMonth.current = month;
    if (!motion.enabled) {
      setOpacity(1);
      setTranslateX(0);
      return;
    }
    const offset = (I18nManager.isRTL ? -1 : 1) * direction * 14;
    setOpacity(0);
    setTranslateX(offset);
    const raf = requestAnimationFrame(() => {
      setOpacity(1);
      setTranslateX(0);
    });
    return () => cancelAnimationFrame(raf);
  }, [month, motion.enabled]);

  const duration = motion.enabled ? motion.durations.normal : 0;

  return (
    <View
      style={[
        style,
        {
          opacity,
          transform: `translateX(${translateX}px)`,
          transition: `opacity ${duration}ms ease, transform ${duration}ms ease`,
        },
      ]}
    >
      {children}
    </View>
  );
}
