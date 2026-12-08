import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from '@/rn';
import * as Haptics from '@/rn/haptics';

import { useMotion } from '@/hooks/useMotion';
import { Card } from './Card';

export interface PressableCardProps extends Omit<PressableProps, 'style'> {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  cardStyle?: StyleProp<ViewStyle>;
}

/** reanimated spring-on-press replaced by a CSS transform transition keyed off Pressable's `pressed` render state. */
export function PressableCard({ children, style, cardStyle, onPress, ...props }: PressableCardProps) {
  const motion = useMotion();
  const duration = motion.enabled ? motion.spring.duration : 0;

  return (
    <Pressable
      {...props}
      onPress={(event) => {
        if (onPress) {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPress(event);
        }
      }}
      style={({ pressed }) => [
        {
          transform: pressed ? 'scale(0.97)' : 'scale(1)',
          transition: `transform ${duration}ms cubic-bezier(0.34, 1.56, 0.64, 1)`,
        },
        style,
      ]}>
      <Card style={cardStyle}>{children}</Card>
    </Pressable>
  );
}
