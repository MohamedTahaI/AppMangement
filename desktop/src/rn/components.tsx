import React, { forwardRef, useEffect, useState, Fragment } from 'react';
import { flattenStyle, type StyleProp, type ViewStyle, type TextStyle } from './styles';

/* ----------------------------- View ----------------------------- */

export interface ViewProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'style'> {
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
}

export const View = forwardRef<HTMLDivElement, ViewProps>(function View(
  { style, pointerEvents, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      {...rest}
      style={{
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        position: 'relative',
        pointerEvents: pointerEvents === 'box-none' || pointerEvents === 'none' ? 'none' : 'auto',
        ...flattenStyle(style),
      }}
    />
  );
});

/* ----------------------------- Text ----------------------------- */

export interface TextProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'style'> {
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  accessibilityRole?: string;
  accessibilityLabel?: string;
}

export const Text = forwardRef<HTMLSpanElement, TextProps>(function Text(
  { style, numberOfLines, accessibilityRole, accessibilityLabel, ...rest },
  ref,
) {
  const clampStyle: React.CSSProperties =
    numberOfLines && numberOfLines > 0
      ? numberOfLines === 1
        ? { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
        : {
            display: '-webkit-box',
            WebkitLineClamp: numberOfLines,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }
      : {};
  return (
    <span
      ref={ref}
      role={accessibilityRole}
      aria-label={accessibilityLabel}
      {...rest}
      style={{
        flexShrink: 1,
        minWidth: 0,
        ...clampStyle,
        ...flattenStyle(style),
      }}
    />
  );
});

/* --------------------------- Pressable --------------------------- */

type PressState = { pressed: boolean };

export interface PressableProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'style' | 'onClick' | 'children'> {
  style?: StyleProp<ViewStyle> | ((state: PressState) => StyleProp<ViewStyle>);
  children?: React.ReactNode | ((state: PressState) => React.ReactNode);
  onPress?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onLongPress?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  accessibilityRole?: string;
  accessibilityLabel?: string;
  accessibilityState?: Record<string, unknown>;
  hitSlop?: unknown;
}

export const Pressable = forwardRef<HTMLButtonElement, PressableProps>(function Pressable(
  {
    style,
    children,
    onPress,
    onLongPress,
    disabled,
    accessibilityLabel,
    accessibilityRole,
    accessibilityState,
    hitSlop,
    ...rest
  },
  ref,
) {
  const [pressed, setPressed] = useState(false);
  const resolvedStyle = typeof style === 'function' ? style({ pressed }) : style;
  const resolvedChildren = typeof children === 'function' ? children({ pressed }) : children;
  let longPressTimer: number | undefined;

  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      aria-label={accessibilityLabel}
      onMouseDown={() => {
        setPressed(true);
        if (onLongPress) {
          longPressTimer = window.setTimeout(() => onLongPress, 500);
        }
      }}
      onMouseUp={() => {
        setPressed(false);
        if (longPressTimer) window.clearTimeout(longPressTimer);
      }}
      onMouseLeave={() => {
        setPressed(false);
        if (longPressTimer) window.clearTimeout(longPressTimer);
      }}
      onClick={(event) => {
        if (!disabled) onPress?.(event);
      }}
      {...rest}
      style={{
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        position: 'relative',
        background: 'none',
        // Always present (not just when an owner's conditional "selected"
        // style supplies one) so React's style diff always *updates* this
        // key instead of *removing* it when a toggle flips off - removing
        // it lets the real <button>'s native grey button-face color show
        // through instead of staying transparent.
        backgroundColor: 'transparent',
        border: 'none',
        padding: 0,
        margin: 0,
        font: 'inherit',
        color: 'inherit',
        textAlign: 'inherit',
        outline: 'none',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        ...flattenStyle(resolvedStyle),
      }}
    >
      {resolvedChildren}
    </button>
  );
});

/* -------------------------- ScrollView -------------------------- */

export interface ScrollViewProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'style'> {
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  horizontal?: boolean;
  showsVerticalScrollIndicator?: boolean;
  showsHorizontalScrollIndicator?: boolean;
  refreshControl?: React.ReactNode;
  keyboardShouldPersistTaps?: string;
}

export const ScrollView = forwardRef<HTMLDivElement, ScrollViewProps>(function ScrollView(
  {
    style,
    contentContainerStyle,
    horizontal,
    children,
    refreshControl,
    showsVerticalScrollIndicator: _showsVerticalScrollIndicator,
    showsHorizontalScrollIndicator: _showsHorizontalScrollIndicator,
    keyboardShouldPersistTaps: _keyboardShouldPersistTaps,
    ...rest
  },
  ref,
) {
  const { className, ...divRest } = rest as { className?: string } & typeof rest;
  return (
    <div
      ref={ref}
      {...divRest}
      className={horizontal ? className : ['rtl-scroll', className].filter(Boolean).join(' ')}
      style={{
        display: 'flex',
        flexDirection: horizontal ? 'row' : 'column',
        position: 'relative',
        overflowX: horizontal ? 'auto' : 'hidden',
        overflowY: horizontal ? 'hidden' : 'auto',
        ...flattenStyle(style),
      }}
    >
      <div
        className={horizontal ? undefined : 'rtl-scroll-inner'}
        style={{
          display: 'flex',
          flexDirection: horizontal ? 'row' : 'column',
          position: 'relative',
          width: horizontal ? undefined : '100%',
          flex: horizontal ? '0 0 auto' : '1 0 auto',
          ...flattenStyle(contentContainerStyle),
        }}
      >
        {children}
      </div>
    </div>
  );
});

/* ---------------------------- FlatList ---------------------------- */

export interface FlatListProps<T> extends Omit<ScrollViewProps, 'children'> {
  data: readonly T[] | null | undefined;
  renderItem: (info: { item: T; index: number }) => React.ReactNode;
  keyExtractor?: (item: T, index: number) => string;
  ListEmptyComponent?: React.ComponentType | React.ReactElement | null;
  ListHeaderComponent?: React.ComponentType | React.ReactElement | null;
  ListFooterComponent?: React.ComponentType | React.ReactElement | null;
  ItemSeparatorComponent?: React.ComponentType | React.ReactElement | null;
}

function renderMaybeComponent(
  Comp: React.ComponentType | React.ReactElement | null | undefined,
): React.ReactNode {
  if (!Comp) return null;
  if (React.isValidElement(Comp)) return Comp;
  const C = Comp as React.ComponentType;
  return <C />;
}

export function FlatList<T>({
  data,
  renderItem,
  keyExtractor,
  ListEmptyComponent,
  ListHeaderComponent,
  ListFooterComponent,
  ItemSeparatorComponent,
  ...scrollProps
}: FlatListProps<T>) {
  if (!data || data.length === 0) {
    return <>{renderMaybeComponent(ListEmptyComponent)}</>;
  }
  return (
    <ScrollView {...scrollProps}>
      {renderMaybeComponent(ListHeaderComponent)}
      {data.map((item, index) => (
        <Fragment key={keyExtractor ? keyExtractor(item, index) : index}>
          {index > 0 ? renderMaybeComponent(ItemSeparatorComponent) : null}
          {renderItem({ item, index })}
        </Fragment>
      ))}
      {renderMaybeComponent(ListFooterComponent)}
    </ScrollView>
  );
}

/* ----------------------------- Switch ----------------------------- */

export interface SwitchProps {
  value?: boolean;
  onValueChange?: (value: boolean) => void;
  disabled?: boolean;
  trackColor?: { false?: string; true?: string };
  thumbColor?: string;
  accessibilityLabel?: string;
}

export function Switch({
  value,
  onValueChange,
  disabled,
  trackColor,
  accessibilityLabel,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!value}
      aria-label={accessibilityLabel}
      disabled={disabled}
      onClick={() => onValueChange?.(!value)}
      className="rn-switch"
      style={{
        backgroundColor: value ? trackColor?.true ?? '#0F766E' : trackColor?.false ?? '#CBD5E1',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {/* Thumb's CSS base (.rn-switch-thumb) sits at the ON (left) position;
          OFF slides it 20px right - see the comment there for the math. */}
      <span className="rn-switch-thumb" style={{ transform: value ? 'translateX(0)' : 'translateX(20px)' }} />
    </button>
  );
}

/* --------------------------- TextInput --------------------------- */

export interface TextInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'style' | 'onChange' | 'value' | 'autoCorrect'> {
  style?: StyleProp<TextStyle>;
  value?: string;
  onChangeText?: (text: string) => void;
  multiline?: boolean;
  numberOfLines?: number;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'numeric' | 'number-pad' | 'decimal-pad' | 'email-address' | 'phone-pad';
  editable?: boolean;
  placeholderTextColor?: string;
  returnKeyType?: string;
  autoCorrect?: boolean;
  autoFocus?: boolean;
  accessibilityLabel?: string;
}

export const TextInput = forwardRef<HTMLInputElement | HTMLTextAreaElement, TextInputProps>(
  function TextInput(
    {
      style,
      value,
      onChangeText,
      multiline,
      numberOfLines,
      secureTextEntry,
      keyboardType,
      editable,
      placeholderTextColor,
      returnKeyType,
      autoCorrect,
      accessibilityLabel,
      ...rest
    },
    ref,
  ) {
    const sharedStyle: React.CSSProperties = {
      fontFamily: 'inherit',
      fontSize: 'inherit',
      color: 'inherit',
      border: 'none',
      outline: 'none',
      background: 'transparent',
      boxSizing: 'border-box',
      width: '100%',
      ...flattenStyle(style),
    };
    if (multiline) {
      return (
        <textarea
          ref={ref as React.Ref<HTMLTextAreaElement>}
          rows={numberOfLines || 3}
          value={value}
          disabled={editable === false}
          onChange={(event) => onChangeText?.(event.target.value)}
          style={sharedStyle}
          aria-label={accessibilityLabel}
          autoCorrect={autoCorrect === false ? 'off' : 'on'}
          {...(rest as React.TextareaHTMLAttributes<HTMLTextAreaElement>)}
        />
      );
    }
    const type = secureTextEntry ? 'password' : 'text';
    const inputMode =
      keyboardType === 'numeric' || keyboardType === 'number-pad' || keyboardType === 'decimal-pad'
        ? 'numeric'
        : keyboardType === 'email-address'
          ? 'email'
          : keyboardType === 'phone-pad'
            ? 'tel'
            : 'text';
    return (
      <input
        ref={ref as React.Ref<HTMLInputElement>}
        type={type}
        inputMode={inputMode}
        value={value}
        disabled={editable === false}
        onChange={(event) => onChangeText?.(event.target.value)}
        style={sharedStyle}
        aria-label={accessibilityLabel}
        autoCorrect={autoCorrect === false ? 'off' : 'on'}
        {...rest}
      />
    );
  },
);

/* ------------------------ ActivityIndicator ------------------------ */

export function ActivityIndicator({
  size = 'small',
  color = '#0F766E',
}: {
  size?: 'small' | 'large' | number;
  color?: string;
}) {
  const px = typeof size === 'number' ? size : size === 'large' ? 36 : 20;
  return (
    <span
      className="rn-spinner"
      style={{ width: px, height: px, borderColor: `${color}33`, borderTopColor: color }}
    />
  );
}

/* ----------------------------- Platform ----------------------------- */

export const Platform = {
  OS: 'windows' as const,
  select<T>(spec: { windows?: T; web?: T; native?: T; default?: T }): T | undefined {
    return spec.windows ?? spec.default ?? spec.native;
  },
};

/* --------------------------- I18nManager --------------------------- */

export const I18nManager = {
  isRTL: true,
  allowRTL(_value?: boolean) {},
  swapLeftAndRightInRTL(_value?: boolean) {},
  forceRTL(_value?: boolean) {},
};

/* ------------------------ useWindowDimensions ------------------------ */

export function useWindowDimensions(): { width: number; height: number } {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  useEffect(() => {
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return size;
}

/* ------------------------------ AppState ------------------------------ */

export type AppStateStatus = 'active' | 'background' | 'inactive';

export const AppState = {
  get currentState(): AppStateStatus {
    return document.visibilityState === 'visible' ? 'active' : 'background';
  },
  addEventListener(_type: 'change', handler: (state: AppStateStatus) => void) {
    const listener = () => handler(document.visibilityState === 'visible' ? 'active' : 'background');
    document.addEventListener('visibilitychange', listener);
    return { remove: () => document.removeEventListener('visibilitychange', listener) };
  },
};

/* -------------------------- AccessibilityInfo -------------------------- */

export const AccessibilityInfo = {
  isReduceMotionEnabled(): Promise<boolean> {
    return Promise.resolve(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  },
  addEventListener(_type: 'reduceMotionChanged', handler: (reduced: boolean) => void) {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return { remove() {} };
    const listener = (event: MediaQueryListEvent) => handler(event.matches);
    media.addEventListener('change', listener);
    return { remove: () => media.removeEventListener('change', listener) };
  },
};

/* ----------------------------- RefreshControl ----------------------------- */
// Desktop has no pull-to-refresh gesture; screens that used it get a manual
// refresh affordance instead. This component renders nothing.
export interface RefreshControlProps {
  refreshing?: boolean;
  onRefresh?: () => void;
  tintColor?: string;
  colors?: string[];
}
export function RefreshControl(_props: RefreshControlProps) {
  return null;
}
