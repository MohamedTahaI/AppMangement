import type { CSSProperties } from 'react';
import glyphMap from '../../assets/fonts/materialicons.json';

const glyphs: Record<string, number> = glyphMap as Record<string, number>;

export interface IconProps {
  name: string;
  size?: number;
  color?: string;
  style?: CSSProperties;
}

/**
 * Drop-in replacement for <MaterialIcons name=... /> from @expo/vector-icons.
 * Uses the same MaterialIcons.ttf font and glyph map, copied verbatim from
 * the mobile app's node_modules, so every existing icon name still works.
 */
export function MaterialIcons({ name, size = 24, color = 'currentColor', style }: IconProps) {
  const codepoint = glyphs[name];
  const char = codepoint ? String.fromCodePoint(codepoint) : '?';
  return (
    <span
      role="img"
      aria-label={name}
      style={{
        fontFamily: 'MaterialIcons',
        fontSize: size,
        lineHeight: 1,
        color,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        flexShrink: 0,
        ...style,
      }}
    >
      {char}
    </span>
  );
}
