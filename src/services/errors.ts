interface SafeMessageError extends Error {
  safeMessage?: boolean;
}

/**
 * The underlying technical message/stack of an unexpected error, for a
 * collapsible "تفاصيل" line under a short Arabic message - never shown as
 * the main message itself, since it may be in English or reference internal
 * names (a table, a query, an IPC channel).
 */
export function errorDetails(error: unknown): string | null {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return null;
}

/**
 * Logs the full error (message, stack, and the calling context, e.g. which
 * loader or query failed) to the console in dev mode, and always to
 * error.log in the Electron userData folder (see electron/main.cjs
 * logErrorToFile) - so a failure can be diagnosed even when the on-screen
 * message is a short, generic Arabic fallback. Never throws itself.
 */
function logErrorEverywhere(context: string, error: unknown): void {
  const details = error instanceof Error ? (error.stack ?? error.message) : String(error);
  if (import.meta.env.DEV) console.error(`[${context}]`, error);
  try {
    void window.desktopApi?.app?.logError(context, details);
  } catch {
    // best effort only - logging must never crash the caller
  }
}

export function arabicErrorMessage(error: unknown, fallback: string, context = 'app'): string {
  logErrorEverywhere(context, error);
  if (!(error instanceof Error)) return fallback;

  // Messages built on purpose (they may contain technical hints like /exec).
  if ((error as SafeMessageError).safeMessage === true) return error.message;

  if (/unique constraint/i.test(error.message)) {
    return 'هذه البيانات مسجلة من قبل.';
  }
  if (/no monthly fee is configured/i.test(error.message)) {
    return 'لا توجد قيمة اشتراك مسجلة لهذا الشهر.';
  }
  if (/start_month setting is missing/i.test(error.message)) {
    return 'حدد شهر بداية تسجيل الاشتراكات من بيانات العمارة.';
  }
  if (/payment exceeds the remaining amount/i.test(error.message)) {
    return 'المبلغ أكبر من المتبقي على الشهور المحددة.';
  }
  if (/[؀-ۿ]/u.test(error.message) && !/[A-Za-z]/u.test(error.message)) {
    return error.message;
  }
  return fallback;
}
