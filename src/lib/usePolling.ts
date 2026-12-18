import { useEffect, useRef } from 'react';

/** Runs `task` immediately, then every `ms` while the page is visible, and again when the tab regains focus. */
export function usePolling(task: () => void | Promise<void>, ms: number, enabled = true): void {
  const saved = useRef(task);
  saved.current = task;

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const run = () => {
      if (!stopped && document.visibilityState === 'visible') void saved.current();
    };
    run();
    const timer = window.setInterval(run, ms);
    document.addEventListener('visibilitychange', run);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [ms, enabled]);
}
