import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Pressable, StyleSheet, Switch, View } from '@/rn';
import { BackButton } from '@/components/ui/BackButton';
import { BigButton } from '@/components/ui/BigButton';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { ScreenTitle } from '@/components/ui/ScreenTitle';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { getSetting, setSetting } from '@/db/settings';
import {
  createDatabaseBackup,
  restoreDatabaseBackup,
  validateDatabaseBackup,
  type DatabaseBackup,
} from '@/services/backup';
import { arabicErrorMessage } from '@/services/errors';
import {
  getNotificationPermission,
  requestNotificationPermission,
  scheduleBackupReminders,
  setBackupRemindersEnabled,
} from '@/services/reminders';
import { routes } from '@/router/routes';
import { theme } from '@/theme';
import { formatDate } from '@/utils/format';

function technicalError(error: unknown): string {
  if (error instanceof Error) {
    const cause = error.cause;
    return [error.message, error.stack, cause instanceof Error ? `السبب: ${cause.message}\n${cause.stack ?? ''}` : '']
      .filter(Boolean)
      .join('\n');
  }
  return String(error);
}

function arabicFailure(error: unknown, fallback: string): string {
  if (error instanceof Error && /[؀-ۿ]/u.test(error.message) && !/[A-Za-z]/u.test(error.message)) {
    return error.message;
  }
  return fallback;
}

export default function BackupScreen() {
  const navigate = useNavigate();
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [permissionPromptVisible, setPermissionPromptVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingBackup, setPendingBackup] = useState<DatabaseBackup | null>(null);

  const load = useCallback(async () => {
    const [lastBackup, reminders, permission, permissionAsked] = await Promise.all([
      getSetting('last_backup_at'),
      getSetting('backup_reminders_enabled'),
      getNotificationPermission().catch(() => ({ granted: false, canAskAgain: true })),
      getSetting('backup_permission_asked'),
    ]);
    setLastBackupAt(lastBackup);
    setRemindersEnabled(reminders !== '0');
    setPermissionPromptVisible(!permission.granted && permission.canAskAgain && permissionAsked !== '1');
  }, []);

  useEffect(() => {
    void load().catch((loadError: unknown) => {
      setError(arabicErrorMessage(loadError, 'تعذر تحميل إعدادات النسخة الاحتياطية.'));
    });
    void scheduleBackupReminders().catch(() => undefined);
  }, [load]);

  const toggleReminders = async (value: boolean) => {
    setRemindersEnabled(value);
    setError(null);
    try {
      await setBackupRemindersEnabled(value);
    } catch (toggleError) {
      setRemindersEnabled(!value);
      setError(arabicErrorMessage(toggleError, 'تعذر حفظ إعداد التذكير.'));
    }
  };

  const enableNotifications = async () => {
    setError(null);
    try {
      const granted = await requestNotificationPermission();
      await setSetting('backup_permission_asked', '1');
      setPermissionPromptVisible(false);
      if (granted) {
        await scheduleBackupReminders();
        setNotice('تم تفعيل التذكير الأسبوعي بالنسخة الاحتياطية.');
      } else {
        setError('لم يتم تفعيل الإشعارات. يمكنك تفعيلها من إعدادات ويندوز.');
      }
    } catch (permissionError) {
      setError(arabicErrorMessage(permissionError, 'تعذر طلب إذن الإشعارات.'));
    }
  };

  const dismissPermissionPrompt = async () => {
    setPermissionPromptVisible(false);
    await setSetting('backup_permission_asked', '1').catch(() => undefined);
  };

  const backupNow = async () => {
    setBusy(true);
    setError(null);
    setErrorDetail(null);
    setNotice(null);
    try {
      const backup = await createDatabaseBackup();
      const defaultName = `نسخة-احتياطية-العمارة-${backup.createdAt.slice(0, 10)}.json`;
      const saveResult = await window.desktopApi.dialog.saveFile({
        title: 'حفظ نسخة احتياطية',
        defaultPath: defaultName,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (saveResult.canceled || !saveResult.filePath) return;
      const json = JSON.stringify(backup, null, 2);
      await window.desktopApi.fs.writeFile(saveResult.filePath, new TextEncoder().encode(json));
      await setSetting('last_backup_at', new Date().toISOString());
      await scheduleBackupReminders().catch(() => undefined);
      await load();
      setNotice('تم حفظ النسخة الاحتياطية بنجاح.');
      await window.desktopApi.fs.showItemInFolder(saveResult.filePath);
    } catch (backupError) {
      setError(arabicErrorMessage(backupError, 'تعذر إنشاء النسخة الاحتياطية.'));
    } finally {
      setBusy(false);
    }
  };

  const reportRestoreFailure = (context: string, cause: unknown, fallback: string) => {
    if (import.meta.env.DEV) console.error(context, cause, technicalError(cause));
    setError(arabicFailure(cause, fallback));
    setErrorDetail(technicalError(cause));
    setDetailsOpen(false);
  };

  const chooseBackup = async () => {
    setBusy(true);
    setError(null);
    setErrorDetail(null);
    setNotice(null);
    try {
      const picked = await window.desktopApi.dialog.openFile({
        title: 'اختر ملف النسخة الاحتياطية',
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (picked.canceled || picked.filePaths.length === 0) return;
      const bytes = await window.desktopApi.fs.readFile(picked.filePaths[0]);
      const contents = new TextDecoder('utf-8').decode(bytes);
      let parsed: unknown;
      try {
        parsed = JSON.parse(contents.replace(/^﻿/, '')) as unknown;
      } catch (parseError) {
        throw new Error('الملف ليس نسخة احتياطية من هذا التطبيق.', { cause: parseError });
      }
      const validated = validateDatabaseBackup(parsed);
      setPendingBackup(validated);
    } catch (restoreError) {
      reportRestoreFailure('Backup selection or validation failed', restoreError, 'تعذر قراءة ملف النسخة الاحتياطية.');
    } finally {
      setBusy(false);
    }
  };

  const confirmRestore = async () => {
    if (!pendingBackup) return;
    setBusy(true);
    setError(null);
    setErrorDetail(null);
    setNotice(null);
    try {
      // Safety net: save the data about to be replaced to a dated file
      // before touching it, so an unwanted restore is never unrecoverable.
      const currentData = await createDatabaseBackup();
      const dir = await window.desktopApi.fs.defaultExportDir();
      const safetyPath = `${dir}/نسخة-قبل-الاستعادة-${currentData.createdAt.replace(/[:.]/g, '-')}.json`;
      await window.desktopApi.fs.writeFile(safetyPath, new TextEncoder().encode(JSON.stringify(currentData, null, 2)));

      await restoreDatabaseBackup(pendingBackup);
      setPendingBackup(null);
      navigate(`${routes.home}?restored=${Date.now()}`, { replace: true });
    } catch (restoreError) {
      setPendingBackup(null);
      reportRestoreFailure('Backup restore failed', restoreError, 'تعذرت استعادة النسخة. لم يتم تغيير البيانات.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Screen>
        <BackButton onPress={() => navigate(-1)} label="رجوع" />
        <ScreenTitle title="النسخة الاحتياطية" subtitle="احفظ نسخة من بياناتك أسبوعياً" />
        {permissionPromptVisible ? (
          <Card style={styles.card}>
            <SectionHeader title="تفعيل التذكير الأسبوعي" />
            <AppText style={styles.hint}>
              نحتاج إذن الإشعارات لنذكّرك بالنسخة الاحتياطية مرة كل أسبوع. لن نستخدم الإشعارات لأي شيء آخر.
            </AppText>
            <BigButton title="تفعيل التنبيهات" onPress={() => void enableNotifications()} />
            <Pressable accessibilityRole="button" onPress={() => void dismissPermissionPrompt()} style={styles.restoreLink}>
              <AppText style={styles.restoreText}>ليس الآن</AppText>
            </Pressable>
          </Card>
        ) : null}
        <Section title="آخر نسخة احتياطية">
          <Card style={styles.card}>
            <AppText style={styles.date}>
              {lastBackupAt ? formatDate(lastBackupAt) : 'لا توجد نسخة احتياطية بعد'}
            </AppText>
            <View style={styles.switchRow}>
              <AppText style={styles.switchLabel}>تنبيه أسبوعي بالنسخة الاحتياطية</AppText>
              <View style={styles.switchState}>
                <AppText style={styles.switchStateText}>{remindersEnabled ? 'نعم' : 'لا'}</AppText>
                <Switch
                  value={remindersEnabled}
                  onValueChange={(value) => void toggleReminders(value)}
                  trackColor={{ true: theme.colors.primary, false: theme.colors.border }}
                  accessibilityLabel="تنبيه أسبوعي بالنسخة الاحتياطية"
                />
              </View>
            </View>
          </Card>
          <BigButton title={busy ? 'جارٍ التجهيز...' : 'حفظ نسخة الآن'} disabled={busy} onPress={() => void backupNow()} />
          <AppText style={styles.hint}>
            بعد حفظ النسخة، ارفعها على Google Drive أو فلاشة خارجية حتى تبقى محفوظة خارج هذا الكمبيوتر.
          </AppText>
        </Section>
        <Section title="استعادة نسخة قديمة">
          <BigButton
            title={busy ? 'جارٍ الفتح...' : 'استعادة نسخة احتياطية قديمة'}
            variant="secondary"
            disabled={busy}
            onPress={() => void chooseBackup()}
          />
        </Section>
        {error ? (
          <View style={styles.errorBox}>
            <AppText style={styles.error}>{error}</AppText>
            {errorDetail ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: detailsOpen }}
                  onPress={() => setDetailsOpen((open) => !open)}
                  style={styles.detailsToggle}>
                  <AppText style={styles.detailsLabel}>{detailsOpen ? 'إخفاء التفاصيل' : 'تفاصيل'}</AppText>
                </Pressable>
                {detailsOpen ? <AppText style={styles.errorDetail}>{errorDetail}</AppText> : null}
              </>
            ) : null}
          </View>
        ) : null}
        {notice ? <AppText style={styles.success}>{notice}</AppText> : null}
      </Screen>

      <ConfirmDialog
        visible={pendingBackup !== null}
        title="تحذير: استبدال جميع البيانات"
        message={`سيتم مسح البيانات الحالية واستبدالها بالكامل بمحتوى النسخة الاحتياطية المؤرخة ${pendingBackup?.createdAt.slice(0, 10) ?? ''}. لا يمكن التراجع عن ذلك. لا تتابع إلا إذا كنت متأكداً أن هذه هي النسخة الصحيحة.`}
        confirmLabel="استبدال كل البيانات"
        cancelLabel="إلغاء"
        destructive
        onConfirm={() => void confirmRestore()}
        onCancel={() => setPendingBackup(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: theme.spacingScale.sm },
  date: {
    color: theme.colors.text,
    fontSize: theme.typography.section,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
  switchRow: {
    minHeight: theme.sizes.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacingScale.sm,
  },
  switchLabel: {
    flex: 1,
    color: theme.colors.text,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.medium,
    textAlign: 'auto',
  },
  switchState: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacingScale.xs,
  },
  switchStateText: {
    color: theme.colors.secondaryText,
    fontSize: 14,
    fontFamily: theme.typography.bold,
  },
  hint: {
    color: theme.colors.secondaryText,
    fontSize: theme.typography.body,
    textAlign: 'auto',
  },
  restoreLink: {
    minHeight: theme.sizes.touch,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  restoreText: {
    color: theme.colors.primary,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
    textDecorationLine: 'underline',
  },
  error: {
    color: theme.colors.danger,
    fontSize: theme.typography.body,
    writingDirection: 'rtl',
  },
  errorBox: {
    gap: theme.spacingScale.xs,
    padding: theme.spacingScale.sm,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.dangerBackground,
  },
  detailsToggle: { alignSelf: 'flex-start', minHeight: theme.sizes.touchCompact, justifyContent: 'center' },
  detailsLabel: { color: theme.colors.primary, fontSize: theme.typography.body, fontFamily: theme.typography.bold },
  errorDetail: { color: theme.colors.text, fontSize: theme.typography.small, writingDirection: 'ltr' },
  success: {
    color: theme.colors.success,
    fontSize: theme.typography.body,
    fontFamily: theme.typography.bold,
    textAlign: 'auto',
  },
});
