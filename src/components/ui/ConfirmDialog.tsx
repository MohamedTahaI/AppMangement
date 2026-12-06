import { AppText } from '@/components/ui/AppText';
import { Pressable, StyleSheet, View } from '@/rn';
import * as Haptics from '@/rn/haptics';

import { AppBottomSheet } from './AppBottomSheet';
import { FormField } from './FormField';
import { theme } from './theme';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  variant?: 'default' | 'danger';
  confirmDisabled?: boolean;
  input?: {
    label: string;
    value: string;
    onChangeText: (value: string) => void;
    placeholder?: string;
  };
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'تأكيد',
  cancelLabel = 'رجوع',
  destructive = false,
  variant = 'default',
  confirmDisabled = false,
  input,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const isDanger = destructive || variant === 'danger';
  return (
    <AppBottomSheet
      visible={visible}
      title={title}
      onClose={onCancel}
      onConfirm={confirmDisabled ? undefined : onConfirm}
      footer={
        <>
          <Pressable
            accessibilityRole="button"
            disabled={confirmDisabled}
            onPress={() => {
              void Haptics.impactAsync(
                isDanger ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
              );
              onConfirm();
            }}
            style={[
              styles.confirm,
              isDanger && styles.danger,
              confirmDisabled && styles.disabled,
            ]}>
            <AppText style={styles.confirmText}>{confirmLabel}</AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onCancel();
            }}
            style={styles.cancel}>
            <AppText style={styles.cancelText}>{cancelLabel}</AppText>
          </Pressable>
        </>
      }>
      <AppText style={styles.message}>{message}</AppText>
      {input ? (
        <FormField
          label={input.label}
          value={input.value}
          onChangeText={input.onChangeText}
          placeholder={input.placeholder}
        />
      ) : null}
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  message: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.body,
    lineHeight: theme.typography.lineHeightBody,
    fontFamily: theme.typography.fontFamily,
    textAlign: 'auto',
  },
  cancel: {
    minHeight: 40,
    paddingHorizontal: theme.spacingScale.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderColor: theme.colors.border,
    borderWidth: theme.borderWidths.hairline,
  },
  cancelText: {
    color: theme.colors.text,
    fontSize: 14,
    fontFamily: theme.typography.bold,
  },
  confirm: {
    minHeight: 40,
    paddingHorizontal: theme.spacingScale.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: theme.colors.primary,
  },
  danger: { backgroundColor: theme.colors.danger },
  disabled: { opacity: 0.45 },
  confirmText: {
    color: theme.colors.surface,
    fontSize: 14,
    fontFamily: theme.typography.bold,
  },
});
