/**
 * Runs `task` once the main thread has nothing better to do, `timeout` ms from
 * now at the latest. Returns a cancel function. iOS WebViews have no
 * `requestIdleCallback`, so there a short timer stands in for it.
 */
export function whenIdle(task: () => void, timeout = 2000): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(task, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(task, Math.min(timeout, 500));
  return () => window.clearTimeout(id);
}
