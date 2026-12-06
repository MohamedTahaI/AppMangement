import { AppText } from '@/components/ui/AppText';
import { MaterialIcons } from '@/components/ui/Icon';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from '@/rn';
import { LinearGradient } from '@/components/ui/LinearGradient';
import * as Haptics from '@/rn/haptics';

import { theme } from './theme';

export interface BigButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'default' | 'compact';
  icon?: string;
  numberOfLines?: number;
  style?: StyleProp<ViewStyle>;
}

const GRADIENT_START = '#0f7a6f';
const GRADIENT_END = '#0d4a5c';

export function BigButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  variant = 'primary',
  size = 'default',
  icon,
  numberOfLines = 1,
  style,
}: BigButtonProps) {
  const compact = size === 'compact';
  const textColor = variant === 'secondary' ? theme.colors.text : theme.colors.surface;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      className="rn-button"
      style={({ pressed }) => [
        styles.button,
        compact && styles.compact,
        variant === 'secondary' && styles.secondary,
        variant === 'danger' && styles.danger,
        pressed && !disabled && !loading && styles.pressed,
        (disabled || loading) && styles.disabled,
        style,
      ]}>
      {variant === 'primary' ? (
        <LinearGradient
          colors={[GRADIENT_START, GRADIENT_END]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <View style={styles.content}>
          {icon ? <MaterialIcons name={icon} size={18} color={textColor} /> : null}
          <AppText numberOfLines={numberOfLines} style={[styles.text, { color: textColor }]}>
            {title}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 40,
    minHeight: 40,
    minWidth: 120,
    flexShrink: 0,
    flexDirection: 'row',
    paddingInline: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  compact: {
    minWidth: 0,
    paddingInline: 12,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    gap: 8,
  },
  secondary: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: '#CFD8DC',
  },
  danger: {
    backgroundColor: theme.colors.danger,
  },
  pressed: {
    filter: 'brightness(0.92)',
  },
  disabled: {
    opacity: 0.5,
    cursor: 'not-allowed',
  },
  text: {
    fontSize: 14,
    fontFamily: theme.typography.bold,
    textAlign: 'center',
    whiteSpace: 'nowrap',
  },
});
