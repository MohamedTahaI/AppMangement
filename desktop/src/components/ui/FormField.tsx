import { AppText } from '@/components/ui/AppText';
import { MaterialIcons } from '@/components/ui/Icon';
import { I18nManager, StyleSheet, TextInput, View, type TextInputProps } from '@/rn';
import { useEffect, useState } from 'react';

import { theme as designTheme } from '@/theme';
import { useMotion } from '@/hooks/useMotion';
import { theme } from './theme';

export interface FormFieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  icon?: string;
}

/** reanimated shake sequence replaced by a CSS keyframe-less 4-step state shake. */
export function FormField({ label, error, icon, style, ...props }: FormFieldProps) {
  const motion = useMotion();
  const [shakeStep, setShakeStep] = useState(0);

  useEffect(() => {
    if (!error || !motion.enabled) {
      setShakeStep(0);
      return;
    }
    const stepDuration = Math.max(motion.durations.fast / 3, 1);
    const steps = [1, 2, 3, 0];
    const timers = steps.map((step, i) =>
      window.setTimeout(() => setShakeStep(step), stepDuration * (i + 1)),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [error, motion]);

  const direction = I18nManager.isRTL ? 1 : -1;
  const SHAKE_OFFSETS = [0, direction * 7, direction * -7, direction * 4];
  const shakeDuration = motion.enabled ? motion.durations.fast / 3 : 0;

  return (
    <View
      style={[
        styles.container,
        {
          transform: `translateX(${SHAKE_OFFSETS[shakeStep]}px)`,
          transition: `transform ${shakeDuration}ms ease`,
        },
      ]}
    >
      <AppText style={styles.label}>{label}</AppText>
      <View
        className="form-field-shell"
        style={[styles.inputShell, error ? styles.invalidInput : null]}
      >
        {icon ? <MaterialIcons name={icon} size={18} color={theme.colors.secondaryText} /> : null}
        <TextInput
          {...props}
          placeholderTextColor={theme.colors.secondaryText}
          style={[styles.input, style]}
        />
      </View>
      {error ? <AppText style={styles.error}>{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  label: {
    width: '100%',
    color: theme.colors.text,
    fontSize: 13,
    fontFamily: designTheme.typography.bold,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  inputShell: {
    minHeight: 40,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacingScale.xs,
    borderRadius: 8,
    borderWidth: theme.borderWidths.hairline,
    borderColor: '#CFD8DC',
    backgroundColor: theme.colors.surface,
  },
  input: {
    flex: 1,
    minHeight: 38,
    paddingHorizontal: 0,
    color: theme.colors.text,
    fontSize: 14,
    fontFamily: designTheme.typography.fontFamily,
    writingDirection: 'rtl',
  },
  invalidInput: { borderColor: theme.colors.danger },
  error: {
    width: '100%',
    color: theme.colors.danger,
    fontSize: 13,
    fontFamily: designTheme.typography.bold,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
});
