import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from '@/rn';

import { theme } from '@/theme';

export interface MotionSettings {
  enabled: boolean;
  durations: {
    fast: number;
    normal: number;
    slow: number;
    stagger: number;
  };
  spring: {
    duration: number;
    dampingRatio: number;
  };
}

let motionEnabled = false;
let initialization: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publishMotion(systemReducedMotion: boolean): void {
  const next = !systemReducedMotion;
  if (next === motionEnabled) return;
  motionEnabled = next;
  listeners.forEach((listener) => listener());
}

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

function initializeMotionState(): Promise<void> {
  if (initialization) return initialization;

  initialization = (async () => {
    const systemReduced = await AccessibilityInfo.isReduceMotionEnabled();
    publishMotion(systemReduced);

    AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      publishMotion(reduced);
    });
  })().catch((error: unknown) => {
    initialization = null;
    if (import.meta.env.DEV) console.log('تعذر قراءة إعداد تقليل الحركة من النظام.', error);
  });
  return initialization;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): boolean {
  return motionEnabled;
}

export function useMotion(): MotionSettings {
  const enabled = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    void initializeMotionState().then(notifyListeners);
  }, []);

  return useMemo(
    () => ({
      enabled,
      durations: enabled
        ? {
            fast: theme.motion.fast,
            normal: theme.motion.normal,
            slow: theme.motion.slow,
            stagger: theme.motion.stagger,
          }
        : { fast: 0, normal: 0, slow: 0, stagger: 0 },
      spring: enabled ? theme.motion.pressSpring : { duration: 0, dampingRatio: 1 },
    }),
    [enabled],
  );
}
