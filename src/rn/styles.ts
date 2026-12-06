import type { CSSProperties } from 'react';

/**
 * A superset of CSSProperties that also accepts the handful of
 * React Native-only style fields this codebase uses (shadow*, elevation,
 * writingDirection, logical start/end, and textAlign: 'auto'). flattenStyle
 * translates those into real CSS at render time.
 */
export type ViewStyle = Omit<CSSProperties, 'textAlign'> & {
  textAlign?: CSSProperties['textAlign'] | 'auto';
  start?: number | string;
  end?: number | string;
  elevation?: number;
  shadowColor?: string;
  shadowOffset?: { width: number; height: number };
  shadowOpacity?: number;
  shadowRadius?: number;
  writingDirection?: 'ltr' | 'rtl' | 'auto';
};
export type TextStyle = ViewStyle;
export type ImageStyle = ViewStyle;
export type StyleProp<T> = T | false | null | undefined | StyleProp<T>[];

/** RN's StyleSheet.create is an identity function for our purposes. */
export const StyleSheet = {
  create<T extends Record<string, ViewStyle>>(styles: T): T {
    return styles;
  },
  hairlineWidth: 1,
  absoluteFillObject: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  } as CSSProperties,
  get absoluteFill(): CSSProperties {
    return StyleSheet.absoluteFillObject;
  },
};

/**
 * Flattens an RN-style array/conditional style prop into one plain object,
 * and translates the handful of RN-only properties (shadow*, elevation)
 * into their closest CSS equivalent.
 */
export function flattenStyle(
  style?: StyleProp<ViewStyle>,
): (CSSProperties & { gap?: number | string }) | undefined {
  if (!style) return undefined;
  if (Array.isArray(style)) {
    const merged: Record<string, unknown> = {};
    for (const entry of style) {
      const flat = flattenStyle(entry);
      if (flat) Object.assign(merged, flat);
    }
    return translateRNOnly(merged);
  }
  return translateRNOnly({ ...(style as Record<string, unknown>) });
}

function translateRNOnly(style: Record<string, unknown>): CSSProperties {
  const {
    shadowColor,
    shadowOffset,
    shadowOpacity,
    shadowRadius,
    elevation,
    writingDirection,
    ...rest
  } = style as Record<string, any>;

  const out: Record<string, unknown> = { ...rest };

  if (shadowColor && (shadowOpacity || elevation)) {
    const offsetX = shadowOffset?.width ?? 0;
    const offsetY = shadowOffset?.height ?? (elevation ? elevation / 2 : 2);
    const radius = shadowRadius ?? (elevation ? elevation : 4);
    const opacity = shadowOpacity ?? 0.3;
    const color = withOpacity(shadowColor, opacity);
    out.boxShadow = `${offsetX}px ${offsetY}px ${radius}px 0px ${color}`;
  } else if (elevation && !out.boxShadow) {
    out.boxShadow = `0px ${elevation / 2}px ${elevation}px 0px rgba(15,23,42,${Math.min(
      0.04 * elevation,
      0.4,
    )})`;
  }

  if (writingDirection) out.direction = writingDirection;
  if (out.textAlign === 'auto') delete out.textAlign;
  applyHorizontalVerticalShorthands(out);
  applyBorderStyles(out);
  if (out.start !== undefined) {
    out.insetInlineStart = out.start;
    delete out.start;
  }
  if (out.end !== undefined) {
    out.insetInlineEnd = out.end;
    delete out.end;
  }

  return out as CSSProperties;
}

// React Native's paddingHorizontal/paddingVertical/marginHorizontal/
// marginVertical have no real CSS equivalent by that name - they are not
// standard properties, so React silently drops them when set via inline
// style (no error, no effect). Translate them to the real, RTL-aware CSS
// logical shorthands before anything reaches the DOM; otherwise every
// style that only sets e.g. paddingHorizontal renders with zero padding.
const HORIZONTAL_VERTICAL_TO_LOGICAL: [string, string][] = [
  ['paddingHorizontal', 'paddingInline'],
  ['paddingVertical', 'paddingBlock'],
  ['marginHorizontal', 'marginInline'],
  ['marginVertical', 'marginBlock'],
];

function applyHorizontalVerticalShorthands(out: Record<string, unknown>): void {
  for (const [rnKey, cssKey] of HORIZONTAL_VERTICAL_TO_LOGICAL) {
    if (out[rnKey] !== undefined) {
      if (out[cssKey] === undefined) out[cssKey] = out[rnKey];
      delete out[rnKey];
    }
  }
}

// Maps each per-side (or logical) border-width key to the specific
// border-*-style property that must be set for that same side.
const BORDER_SIDE_WIDTH_TO_STYLE: [string, string][] = [
  ['borderTopWidth', 'borderTopStyle'],
  ['borderBottomWidth', 'borderBottomStyle'],
  ['borderLeftWidth', 'borderLeftStyle'],
  ['borderRightWidth', 'borderRightStyle'],
  ['borderInlineStartWidth', 'borderInlineStartStyle'],
  ['borderInlineEndWidth', 'borderInlineEndStyle'],
  ['borderStartWidth', 'borderInlineStartStyle'],
  ['borderEndWidth', 'borderInlineEndStyle'],
];

/**
 * CSS leaves a border invisible unless border-style is also set (it has no
 * RN equivalent, so ported styles never set it); default to solid wherever
 * a border width is present. This must be set per side, not as the
 * `border-style` shorthand: the shorthand applies to all four physical
 * sides, so a style that only gives (say) borderBottomWidth would also
 * flip the OTHER three sides' style to solid, and since their width/color
 * were never set, those sides render at the browser's own default border
 * (medium width ~3px, currentColor) - a stray dark frame on every edge the
 * component never asked to have a border on.
 */
function applyBorderStyles(out: Record<string, unknown>): void {
  if (out.borderWidth !== undefined && out.borderWidth !== 0 && out.borderStyle === undefined) {
    out.borderStyle = 'solid';
  }
  for (const [widthKey, styleKey] of BORDER_SIDE_WIDTH_TO_STYLE) {
    if (out[widthKey] !== undefined && out[widthKey] !== 0 && out[styleKey] === undefined) {
      out[styleKey] = 'solid';
    }
  }
}

function withOpacity(hexColor: string, opacity: number): string {
  const hex = hexColor.replace('#', '');
  if (hex.length === 8) {
    // already has an alpha channel baked in (#RRGGBBAA) - leave as-is
    return hexColor;
  }
  if (hex.length !== 6) return hexColor;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}
