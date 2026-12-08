import { AppText } from '@/components/ui/AppText';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, type TextProps } from '@/rn';

import { useMotion } from '@/hooks/useMotion';
import { theme } from './theme';

function formatNumber(amount: number): string {
  return (Math.round(amount * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

interface AnimatedNumberProps extends TextProps {
  value: number;
  duration?: number;
  size?: number;
  suffix?: string;
  suffixColor?: string;
}

export function AnimatedNumber({
  value,
  duration = theme.motion.slow,
  size = 34,
  suffix = '',
  suffixColor = theme.colors.secondaryText,
  style,
  ...props
}: AnimatedNumberProps) {
  const motion = useMotion();
  const currentRef = useRef(0);
  const [displayValue, setDisplayValue] = useState(formatNumber(0));

  useEffect(() => {
    if (!motion.enabled) {
      currentRef.current = value;
      setDisplayValue(formatNumber(value));
      return;
    }
    const start = currentRef.current;
    const effectiveDuration = Math.min(duration, motion.durations.slow);
    const startTime = performance.now();
    let frame: number;
    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = effectiveDuration <= 0 ? 1 : Math.min(1, elapsed / effectiveDuration);
      const current = start + (value - start) * progress;
      currentRef.current = current;
      setDisplayValue(formatNumber(current));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [duration, motion, value]);

  return (
    <AppText {...props} style={[styles.text, { fontSize: size }, style]}>
      <AppText>{displayValue}</AppText>
      {suffix ? <AppText style={[styles.suffix, { color: suffixColor }]}>{suffix}</AppText> : null}
    </AppText>
  );
}

const styles = StyleSheet.create({
  text: {
    color: theme.colors.text,
    fontFamily: theme.typography.extraBold,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  suffix: { fontSize: theme.typography.small, fontFamily: theme.typography.medium },
});
