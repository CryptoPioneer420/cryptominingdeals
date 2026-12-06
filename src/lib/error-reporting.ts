/**
 * Centralized error reporting utility
 *
 * In production, this can be extended to send errors to:
 * - Sentry
 * - LogRocket
 * - Vercel Analytics
 * - Custom error tracking endpoint
 */

interface ErrorContext {
  componentStack?: string | null;
  source?: string;
  userId?: string;
  url?: string;
  userAgent?: string;
  timestamp?: string;
  [key: string]: unknown;
}

interface ErrorReport {
  message: string;
  name: string;
  stack?: string;
  context: ErrorContext;
}

/**
 * Reports an error to the console with structured context.
 * Can be extended to send to external error tracking services.
 */
export function reportError(error: Error, context: ErrorContext = {}): void {
  const report: ErrorReport = {
    message: error.message,
    name: error.name,
    stack: error.stack,
    context: {
      ...context,
      url: typeof window !== 'undefined' ? window.location.href : undefined,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      timestamp: new Date().toISOString(),
    },
  };

  // Always log to console in structured format
  console.error('[Error Report]', {
    error: report.message,
    name: report.name,
    source: report.context.source,
    url: report.context.url,
    timestamp: report.context.timestamp,
  });

  // In development, also log the full stack trace
  const isDev = (() => {
    try {
      return Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
    } catch {
      return false;
    }
  })();

  if (isDev && report.stack) {
    console.error('[Stack Trace]', report.stack);
    if (report.context.componentStack) {
      console.error('[Component Stack]', report.context.componentStack);
    }
  }

  // TODO: In production, send to error tracking service
  // Example: Sentry.captureException(error, { extra: report.context });
}

/**
 * Reports a warning (non-critical issues)
 */
export function reportWarning(message: string, context: ErrorContext = {}): void {
  console.warn('[Warning]', {
    message,
    source: context.source,
    url: typeof window !== 'undefined' ? window.location.href : undefined,
    timestamp: new Date().toISOString(),
    ...context,
  });
}

/**
 * Wrapper for async functions with automatic error reporting
 */
export async function withErrorReporting<T>(
  fn: () => Promise<T>,
  context: ErrorContext = {}
): Promise<T | null> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof Error) {
      reportError(error, context);
    } else {
      reportError(new Error(String(error)), context);
    }
    return null;
  }
}

/**
 * Creates a wrapped version of an async function with error reporting
 */
export function createSafeAsyncFunction<TArgs extends unknown[], TReturn>(
  fn: (...args: TArgs) => Promise<TReturn>,
  context: ErrorContext = {}
): (...args: TArgs) => Promise<TReturn | null> {
  return async (...args: TArgs) => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof Error) {
        reportError(error, context);
      } else {
        reportError(new Error(String(error)), context);
      }
      return null;
    }
  };
}
