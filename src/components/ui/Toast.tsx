import { useEffect, useState } from 'react';

import { AppText } from '@/components/ui/AppText';
import { useMotion } from '@/hooks/useMotion';
import { theme } from './theme';

export interface ToastProps {
  visible: boolean;
  message: string;
  variant?: 'success' | 'error' | 'info';
  duration?: number;
  onDismiss?: () => void;
}

const BACKGROUND: Record<NonNullable<ToastProps['variant']>, string> = {
  success: theme.colors.success,
  error: theme.colors.danger,
  info: theme.colors.primary,
};

export function Toast({ visible, message, variant = 'info', duration = 2500, onDismiss }: ToastProps) {
  const motion = useMotion();
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (!visible) {
      setEntered(false);
      return;
    }
    const raf = requestAnimationFrame(() => setEntered(true));
    if (!onDismiss) return () => cancelAnimationFrame(raf);
    const timer = setTimeout(onDismiss, duration);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [duration, onDismiss, visible]);

  if (!visible) return null;
  const transitionMs = motion.enabled ? theme.motion.fast : 0;

  return (
    <div
      role="alert"
      style={{
        position: 'fixed',
        insetInlineStart: theme.spacingScale.md,
        insetInlineEnd: theme.spacingScale.md,
        bottom: theme.spacingScale.xl,
        zIndex: 300,
        minHeight: theme.sizes.touch,
        padding: theme.spacingScale.md,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        borderRadius: theme.radii.md,
        backgroundColor: BACKGROUND[variant],
        boxShadow: '0 6px 16px rgba(15,23,42,0.25)',
        opacity: entered ? 1 : 0,
        transform: entered ? 'translateY(0)' : 'translateY(18px)',
        transition: `opacity ${transitionMs}ms ease, transform ${transitionMs}ms ease`,
      }}
    >
      <AppText
        style={{
          color: theme.colors.onPrimary,
          fontSize: theme.typography.body,
          fontFamily: theme.typography.bold,
          textAlign: 'center',
        }}
      >
        {message}
      </AppText>
    </div>
  );
}
