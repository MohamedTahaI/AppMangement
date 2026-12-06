import type { ReactNode } from 'react';

import { Sidebar } from '@/components/shell/Sidebar';
import { TopBar } from '@/components/shell/TopBar';
import { theme } from '@/theme';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'row', height: '100%', minWidth: 0, direction: 'rtl' }}>
      <Sidebar />
      <div
        style={{
          flex: '1 1 auto',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          backgroundColor: theme.colors.background,
        }}
      >
        <TopBar />
        {/* The only vertically-scrolling element in the app shell: every page
            renders inside it and relies on it for scrolling, instead of
            scrolling itself. */}
        <div className="rtl-scroll app-content-scroll" style={{ flex: '1 1 auto', minHeight: 0, minWidth: 0, overflowY: 'auto', overflowX: 'hidden' }}>
          <div className="rtl-scroll-inner" style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', paddingBottom: 32 }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
