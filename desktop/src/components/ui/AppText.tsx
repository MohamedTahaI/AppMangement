import { Text, type TextProps } from '@/rn';

export function AppText({ style, ...props }: TextProps) {
  return <Text {...props} style={[{ direction: 'rtl' }, style]} />;
}
