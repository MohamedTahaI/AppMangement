import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { AppText } from '@/components/ui/AppText';
import { MaterialIcons } from '@/components/ui/Icon';
import { Pressable } from '@/rn';
import { useMotion } from '@/hooks/useMotion';
import { theme } from '@/theme';

export interface AppBottomSheetProps {
  visible: boolean;
  title?: string;
  children: ReactNode;
  /** Footer content (usually the action buttons): stays outside the scroll area and is always visible. */
  footer?: ReactNode;
  /** Pass true while the form holds unsaved input, so clicking the overlay asks for confirmation instead of closing immediately. */
  isDirty?: boolean;
  /** @deprecated kept for existing call sites; the dialog now always sizes to content up to a fixed max-height. */
  snapPoints?: (string | number)[];
  onClose: () => void;
  onConfirm?: () => void;
  maxWidth?: number;
  enableDynamicSizing?: boolean;
}

const FOCUSABLE_SELECTOR =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

const DIALOG_DURATION = 150;

/**
 * Shared desktop dialog: centered overlay, header (title + close button),
 * a scrollable body, and an always-visible footer. Used for every modal in
 * the app (forms, confirmations, success messages). Closes on Escape,
 * confirms on Enter when onConfirm is supplied and focus is in a
 * single-line input, and traps Tab focus while open. (Kept the historical
 * "AppBottomSheet" name to avoid touching the many call sites across the
 * app that already import it; the component no longer renders as a bottom
 * sheet.)
 */
export function AppBottomSheet({
  visible,
  title,
  children,
  footer,
  isDirty = false,
  onClose,
  onConfirm,
  maxWidth = 560,
}: AppBottomSheetProps) {
  const motion = useMotion();
  const [mounted, setMounted] = useState(visible);
  const [entered, setEntered] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      const raf = requestAnimationFrame(() => setEntered(true));
      return () => cancelAnimationFrame(raf);
    }
    setEntered(false);
    const timer = setTimeout(() => setMounted(false), motion.enabled ? DIALOG_DURATION : 0);
    return () => clearTimeout(timer);
  }, [visible, motion.enabled]);

  // Callers pass onClose/onConfirm as fresh inline arrows on every render,
  // so their identity changes on every keystroke that updates the caller's
  // state (e.g. typing in any field in the dialog). Reading them through a
  // ref - instead of listing them as effect dependencies - keeps the
  // keydown handler calling the latest callback without re-running the
  // effect (and re-focusing the first field, stealing focus from whatever
  // the user is actively typing in) on every keystroke.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;

  useEffect(() => {
    if (!mounted) return;
    const panel = panelRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const firstField =
      bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
      ?? footerRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    firstField?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key === 'Enter' && onConfirmRef.current) {
        const target = event.target as HTMLElement;
        if (target.tagName !== 'TEXTAREA') {
          event.preventDefault();
          onConfirmRef.current();
        }
        return;
      }
      if (event.key === 'Tab' && panel) {
        const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
          (el) => !el.hasAttribute('disabled'),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onClose/onConfirm read via ref, intentionally excluded
  }, [mounted]);

  if (!mounted) return null;

  const duration = motion.enabled ? DIALOG_DURATION : 0;

  const requestClose = () => {
    if (isDirty) {
      if (window.confirm('هناك تغييرات غير محفوظة. هل تريد إغلاق النافذة دون حفظها؟')) {
        onClose();
      }
      return;
    }
    onClose();
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
      }}
    >
      <div
        onClick={requestClose}
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: 'rgba(0,0,0,0.4)',
          opacity: entered ? 1 : 0,
          transition: `opacity ${duration}ms ease`,
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth,
          maxHeight: 'calc(100vh - 48px)',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: theme.colors.surface,
          borderRadius: 12,
          boxShadow: '0 20px 50px rgba(15,23,42,0.25)',
          transform: entered ? 'scale(1)' : 'scale(0.97)',
          opacity: entered ? 1 : 0,
          transition: `transform ${duration}ms ease, opacity ${duration}ms ease`,
          overflow: 'hidden',
        }}
      >
        {title ? (
          <div
            style={{
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 20,
              borderBottom: `1px solid ${theme.colors.border}`,
            }}
          >
            <AppText
              style={{
                color: theme.colors.text,
                fontSize: 18,
                fontFamily: theme.typography.extraBold,
                textAlign: 'auto',
              }}
            >
              {title}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="إغلاق"
              onPress={requestClose}
              style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radii.sm }}
            >
              <MaterialIcons name="close" size={20} color={theme.colors.secondaryText} />
            </Pressable>
          </div>
        ) : null}
        <div ref={bodyRef} className="dialog-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 24 }}>
          <div
            className="dialog-scroll-inner"
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            {children}
          </div>
        </div>
        {footer ? (
          <div
            ref={footerRef}
            style={{
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'row',
              justifyContent: 'flex-start',
              gap: 12,
              padding: '16px 24px',
              borderTop: `1px solid ${theme.colors.border}`,
            }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
