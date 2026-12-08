import { useEffect, useState, type ReactNode } from 'react';
import { View } from '@/rn';

import { useMotion } from '@/hooks/useMotion';
import { theme } from './theme';

export interface StaggeredEntranceProps {
  index: number;
  children: ReactNode;
}

export function StaggeredEntrance({ index, children }: StaggeredEntranceProps) {
  const motion = useMotion();
  const [entered, setEntered] = useState(!motion.enabled);

  useEffect(() => {
    if (!motion.enabled) {
      setEntered(true);
      return;
    }
    setEntered(false);
    const delay = Math.min(index, 3) * theme.motion.stagger;
    const timer = window.setTimeout(() => setEntered(true), delay);
    return () => window.clearTimeout(timer);
  }, [index, motion.enabled]);

  const duration = motion.enabled ? motion.durations.normal : 0;

  return (
    <View
      style={{
        opacity: entered ? 1 : 0,
        transform: entered ? 'translateY(0)' : 'translateY(10px)',
        transition: `opacity ${duration}ms ease, transform ${duration}ms ease`,
      }}
    >
      {children}
    </View>
  );
}
