import { getSetting, setSetting } from '@/db/settings';

const DEFAULT_HOUR = 10;

/**
 * expo-notifications scheduled days of future OS notifications ahead of
 * time. A desktop Electron app isn't guaranteed to be running continuously,
 * so there is no equivalent to "schedule a notification for 9 days from
 * now" — instead this is called once per app launch (see src/App.tsx) and
 * shows an immediate browser/Electron Notification if a backup reminder is
 * due, capped at once per calendar day so it doesn't nag on every launch.
 */

export async function getNotificationPermission(): Promise<{ granted: boolean; canAskAgain: boolean }> {
  if (!('Notification' in window)) return { granted: false, canAskAgain: false };
  const permission = Notification.permission;
  return {
    granted: permission === 'granted',
    canAskAgain: permission !== 'denied',
  };
}

export async function requestNotificationPermission(): Promise<boolean> {
  return ensureNotificationPermission(true);
}

export async function ensureNotificationPermission(request: boolean): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (!request || Notification.permission === 'denied') return false;
  const result = await Notification.requestPermission();
  return result === 'granted';
}

function addDaysAtHour(base: Date, days: number): Date {
  const date = new Date(base);
  date.setDate(date.getDate() + days);
  date.setHours(DEFAULT_HOUR, 0, 0, 0);
  return date;
}

/**
 * Same windows as the mobile version (last backup + 7/14/21/28 days, or
 * tomorrow + 1/8/15/22 days with no backup yet / first window already
 * passed) — but here we only need the earliest one to decide "is a
 * reminder due today".
 */
function firstReminderDate(lastBackupAt: string | null): Date {
  const parsed = lastBackupAt ? new Date(lastBackupAt) : null;
  const last = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
  if (last) {
    const firstReminder = addDaysAtHour(last, 7);
    if (firstReminder.getTime() > Date.now()) return firstReminder;
  }
  return addDaysAtHour(new Date(), 1);
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function scheduleBackupReminders(): Promise<void> {
  const enabled = (await getSetting('backup_reminders_enabled')) !== '0';
  if (!enabled) return;
  const allowed = await ensureNotificationPermission(false).catch(() => false);
  if (!allowed) return;

  const lastBackupAt = await getSetting('last_backup_at');
  const due = firstReminderDate(lastBackupAt).getTime() <= Date.now();
  if (!due) return;

  const shownOn = await getSetting('backup_reminder_shown_on');
  const today = todayKey();
  if (shownOn === today) return;

  try {
    new Notification('نسخة احتياطية', {
      body: 'مر أسبوع على آخر نسخة احتياطية. احفظ نسخة الآن عشان بياناتك ما تضيعش',
    });
  } catch {
    // Notifications blocked at the OS level; the Home dashboard's own
    // backup-reminder banner still covers this.
  }
  await setSetting('backup_reminder_shown_on', today);
}

export async function setBackupRemindersEnabled(enabled: boolean): Promise<void> {
  await setSetting('backup_reminders_enabled', enabled ? '1' : '0');
  if (enabled) {
    await ensureNotificationPermission(true).catch(() => false);
    await scheduleBackupReminders();
  }
}

/**
 * There is no scheduled-OS-notification click-through on desktop in this
 * redesign (see module comment above), so this always returns false. Kept
 * only so the App shell's existing startup check still compiles.
 */
export function isBackupReminderResponse(_response: unknown): boolean {
  return false;
}
