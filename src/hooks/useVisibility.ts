import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Hook that tracks document visibility state.
 * Returns true when the document is visible, false when hidden (tab in background).
 */
export function useDocumentVisibility(): boolean {
  const [isVisible, setIsVisible] = useState(() => {
    if (typeof document === 'undefined') return true;
    return document.visibilityState === 'visible';
  });

  useEffect(() => {
    const handleVisibilityChange = (): void => {
      setIsVisible(document.visibilityState === 'visible');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return isVisible;
}

interface UseVisibilityPollingOptions {
  /** Polling interval in milliseconds */
  interval: number;
  /** Whether to trigger immediately on mount */
  immediate?: boolean;
  /** Whether to trigger immediately when tab becomes visible again */
  refreshOnVisible?: boolean;
}

/**
 * Hook for visibility-aware polling.
 * Pauses polling when the tab is in the background, resumes when visible.
 *
 * @param callback - The function to call on each interval
 * @param options - Polling configuration options
 */
export function useVisibilityPolling(
  callback: () => void | Promise<void>,
  options: UseVisibilityPollingOptions
): {
  isPolling: boolean;
  triggerNow: () => void;
} {
  const { interval, immediate = true, refreshOnVisible = true } = options;
  const isVisible = useDocumentVisibility();
  const callbackRef = useRef(callback);
  const [isPolling, setIsPolling] = useState(false);

  // Keep callback ref updated
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  // Trigger function (can be called manually)
  const triggerNow = useCallback(() => {
    const result = callbackRef.current();
    if (result instanceof Promise) {
      result.catch(console.error);
    }
  }, []);

  // Immediate execution on mount
  useEffect(() => {
    if (immediate) {
      triggerNow();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh when becoming visible again
  useEffect(() => {
    if (isVisible && refreshOnVisible) {
      triggerNow();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisible]);

  // Polling interval - only runs when visible
  useEffect(() => {
    if (!isVisible) {
      setIsPolling(false);
      return;
    }

    setIsPolling(true);
    const intervalId = setInterval(() => {
      triggerNow();
    }, interval);

    return () => {
      clearInterval(intervalId);
      setIsPolling(false);
    };
  }, [isVisible, interval, triggerNow]);

  return { isPolling, triggerNow };
}

export default useDocumentVisibility;
