import { Component, type ReactNode } from 'react';

import { AppText } from '@/components/ui/AppText';
import { BigButton } from '@/components/ui/BigButton';
import { theme } from '@/theme';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack: string }): void {
    void window.desktopApi?.app
      .logError('React render error', `${error.stack ?? error.message}\n${info.componentStack}`)
      .catch(() => undefined);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            alignItems: 'center',
            justifyContent: 'center',
            gap: theme.spacingScale.sm,
            padding: theme.spacingScale.lg,
            backgroundColor: theme.colors.background,
            direction: 'rtl',
            textAlign: 'center',
          }}
        >
          <AppText
            style={{
              color: theme.colors.danger,
              fontSize: theme.typography.title,
              fontFamily: theme.typography.extraBold,
              textAlign: 'center',
            }}
          >
            حدث خطأ غير متوقع
          </AppText>
          <AppText
            style={{
              color: theme.colors.secondaryText,
              fontSize: theme.typography.body,
              textAlign: 'center',
              maxWidth: 480,
            }}
          >
            تم تسجيل تفاصيل الخطأ. اضغط إعادة المحاولة للمتابعة، وإذا تكررت المشكلة أعد تشغيل البرنامج.
          </AppText>
          <BigButton title="إعادة المحاولة" onPress={() => this.setState({ error: null })} />
        </div>
      );
    }
    return this.props.children;
  }
}
