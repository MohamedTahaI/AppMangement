import { useEffect, useState } from 'react';

import { AppText } from '@/components/ui/AppText';
import { useMotion } from '@/hooks/useMotion';
import { MoneyText } from './MoneyText';
import { AppBottomSheet } from './AppBottomSheet';
import { theme } from './theme';

export interface SuccessSheetProps {
  visible: boolean;
  title?: string;
  amount?: number;
  message?: string;
  duration?: number;
  onDismiss: () => void;
}

const STROKE_LENGTH = 42;

export function SuccessSheet({
  visible,
  title = 'تم الحفظ بنجاح',
  amount,
  message,
  duration = 1500,
  onDismiss,
}: SuccessSheetProps) {
  const motion = useMotion();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setChecked(false);
    const raf = requestAnimationFrame(() => setChecked(true));
    const timer = setTimeout(onDismiss, duration);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [duration, onDismiss, visible]);

  const transitionMs = motion.enabled ? theme.motion.normal : 0;

  return (
    <AppBottomSheet visible={visible} onClose={onDismiss} snapPoints={['38%']}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: theme.spacingScale.sm,
          paddingBlock: theme.spacingScale.md,
        }}
      >
        <svg width={82} height={82} viewBox="0 0 82 82">
          <circle cx="41" cy="41" r="37" fill={theme.colors.successBackground} />
          <path
            d="M22 42l13 13 26-29"
            fill="none"
            stroke={theme.colors.success}
            strokeWidth={7}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={STROKE_LENGTH}
            strokeDashoffset={checked ? 0 : STROKE_LENGTH}
            style={{ transition: `stroke-dashoffset ${transitionMs}ms ease` }}
          />
        </svg>
        <AppText
          style={{
            color: theme.colors.success,
            fontSize: theme.typography.heading,
            fontFamily: theme.typography.extraBold,
            textAlign: 'center',
          }}
        >
          {title}
        </AppText>
        {amount !== undefined ? (
          <MoneyText
            amount={amount}
            size={theme.typography.number}
            style={{ color: theme.colors.text, fontFamily: theme.typography.extraBold, textAlign: 'center' }}
          />
        ) : null}
        {message ? (
          <AppText
            style={{
              color: theme.colors.secondaryText,
              fontSize: theme.typography.body,
              fontFamily: theme.typography.fontFamily,
              textAlign: 'center',
            }}
          >
            {message}
          </AppText>
        ) : null}
      </div>
    </AppBottomSheet>
  );
}
