import { useEffect, useRef, useState } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';

import { AppText } from '@/components/ui/AppText';
import { BigButton } from '@/components/ui/BigButton';
import { FormField } from '@/components/ui/FormField';
import { AppShell } from '@/components/shell/AppShell';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';
import { initializeDatabase } from '@/db/schema';
import { applyOwnerFactoryReset } from '@/db/ownerFactoryReset';
import { applyStagingSeed } from '@/db/stagingSeed';
import { applyStagingSeedPhase2 } from '@/db/stagingSeedPhase2';
import { applyStagingSeedPhase2Fix } from '@/db/stagingSeedPhase2Fix';
import { isAppPinEnabled, verifyAppPin } from '@/services/appPin';
import { ensureMonthlyCharges } from '@/services/billing';
import { arabicErrorMessage } from '@/services/errors';
import { scheduleBackupReminders } from '@/services/reminders';
import { startAutoSync } from '@/services/sync';
import { routes } from '@/router/routes';
import { theme } from '@/theme';

import Home from '@/pages/Home';
import Collection from '@/pages/Collection';
import Expenses from '@/pages/Expenses';
import Apartments from '@/pages/Apartments';
import Fee from '@/pages/Fee';
import Building from '@/pages/Building';
import ExpenseCategories from '@/pages/ExpenseCategories';
import Adjustments from '@/pages/Adjustments';
import Payment from '@/pages/Payment';
import Specials from '@/pages/Specials';
import SpecialDetails from '@/pages/SpecialDetails';
import Overdue from '@/pages/Overdue';
import ExportScreen from '@/pages/Export';
import Backup from '@/pages/Backup';
import SyncScreen from '@/pages/Sync';
import AppPin from '@/pages/AppPin';
import ChooseApartment from '@/pages/ChooseApartment';
import ApartmentAccount from '@/pages/ApartmentAccount';
import MonthStatement from '@/pages/MonthStatement';
import Ledger from '@/pages/Ledger';

export function App() {
  const [startupError, setStartupError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [pinLocked, setPinLocked] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const initialized = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    return window.desktopApi?.menu.onAction((action) => {
      if (action === 'backup' || action === 'restore') navigate(routes.backup);
      if (action === 'export') navigate(routes.export);
    });
  }, [navigate]);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    let active = true;
    let stopAutoSync: (() => void) | undefined;
    void (async () => {
      try {
        await initializeDatabase();
        // One-time, owner-requested wipe back to a blank project. Safe to
        // leave in: it no-ops once already applied (see ownerFactoryReset.ts).
        await applyOwnerFactoryReset();
        // One-time staging seed (20 apartments + 10 months of the paper
        // ledger's month-level figures). Safe to leave in: it no-ops once
        // already applied (see stagingSeed.ts).
        await applyStagingSeed();
        // One-time continuation of the above: per-apartment payment detail
        // for months 2-9. Safe to leave in: it no-ops once already applied
        // (see stagingSeedPhase2.ts) and never re-runs applyStagingSeed's
        // month-level figures.
        await applyStagingSeedPhase2();
        // One-time correction of phase 2's "bare apartment" misreading for
        // months 2,3,5,6,7,8,9 (see stagingSeedPhase2Fix.ts). Month 4 is
        // deliberately excluded pending one more clarification.
        await applyStagingSeedPhase2Fix();
        await ensureMonthlyCharges();
        if (!active) return;
        setPinLocked(await isAppPinEnabled());
        stopAutoSync = startAutoSync();
        void scheduleBackupReminders().catch(() => undefined);
        setReady(true);
      } catch (error) {
        console.error('Startup failed:', error);
        if (active) {
          setStartupError(
            arabicErrorMessage(error, 'تعذر تجهيز بيانات التطبيق. أغلق التطبيق وافتحه مرة أخرى.'),
          );
        }
      }
    })();
    return () => {
      active = false;
      stopAutoSync?.();
    };
  }, []);

  if (startupError) {
    return (
      <div style={styles.pinScreen}>
        <AppText style={{ color: theme.colors.danger, fontSize: theme.typography.section, fontFamily: theme.typography.fontFamily }}>
          تعذر تشغيل قاعدة البيانات: {startupError}
        </AppText>
      </div>
    );
  }

  if (!ready) {
    return (
      <div style={styles.pinScreen}>
        <AppText style={{ color: theme.colors.text, fontSize: theme.typography.section, textAlign: 'center', fontFamily: theme.typography.fontFamily }}>
          جارٍ تجهيز التطبيق...
        </AppText>
      </div>
    );
  }

  if (pinLocked) {
    return (
      <div style={styles.pinScreen}>
        <AppText style={styles.pinTitle}>مدير العمارة</AppText>
        <AppText style={styles.pinMessage}>اكتب رمز الدخول لفتح التطبيق</AppText>
        <FormField
          label="رمز الدخول"
          value={pin}
          onChangeText={(value: string) => {
            setPin(value.replace(/\D/g, '').slice(0, 4));
            setPinError(null);
          }}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={4}
          autoFocus
        />
        {pinError ? <AppText style={styles.pinError}>{pinError}</AppText> : null}
        <BigButton
          title="فتح التطبيق"
          onPress={() => {
            void verifyAppPin(pin)
              .then((valid) => {
                if (valid) {
                  setPin('');
                  setPinLocked(false);
                } else {
                  setPinError('رمز الدخول غير صحيح. حاول مرة أخرى.');
                  setPin('');
                }
              })
              .catch((error: unknown) => {
                setPinError(arabicErrorMessage(error, 'تعذر التحقق من رمز الدخول.'));
              });
          }}
        />
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <AppShell>
        <Routes>
          <Route path={routes.home} element={<Home />} />
          <Route path={routes.collection} element={<Collection />} />
          <Route path={routes.expenses} element={<Expenses />} />
          <Route path={routes.apartments} element={<Apartments />} />
          <Route path={routes.fee} element={<Fee />} />
          <Route path={routes.building} element={<Building />} />
          <Route path={routes.expenseCategories} element={<ExpenseCategories />} />
          <Route path={routes.adjustments} element={<Adjustments />} />
          <Route path={routes.payment} element={<Payment />} />
          <Route path={routes.specials} element={<Specials />} />
          <Route path="/special-details/:id" element={<SpecialDetails />} />
          <Route path={routes.overdue} element={<Overdue />} />
          <Route path={routes.export} element={<ExportScreen />} />
          <Route path={routes.backup} element={<Backup />} />
          <Route path={routes.sync} element={<SyncScreen />} />
          <Route path={routes.appPin} element={<AppPin />} />
          <Route path={routes.chooseApartment} element={<ChooseApartment />} />
          <Route path="/apartment-account/:id" element={<ApartmentAccount />} />
          <Route path={routes.monthStatement} element={<MonthStatement />} />
          <Route path={routes.ledger} element={<Ledger />} />
        </Routes>
      </AppShell>
    </ErrorBoundary>
  );
}

const styles: Record<string, React.CSSProperties> = {
  pinScreen: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacingScale.md,
    gap: theme.spacingScale.sm,
    backgroundColor: theme.colors.background,
    direction: 'rtl',
  },
  pinTitle: {
    color: theme.colors.text,
    fontSize: theme.typography.title,
    fontFamily: theme.typography.extraBold,
    textAlign: 'center',
  },
  pinMessage: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.section,
    fontFamily: theme.typography.fontFamily,
    textAlign: 'center',
  },
  pinError: {
    color: theme.colors.danger,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
  },
};
