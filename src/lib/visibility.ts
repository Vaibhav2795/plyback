// For connections that should only be open while the page is on screen.
//
// Phones freeze a backgrounded tab and often drop its network connections without closing them,
// so a stream left open reads nothing forever and the page looks stuck until it is reloaded.
// Streams close while the tab is hidden and reconnect straight away when it comes back.

/** Resolves when the page is visible (now, if it already is), or when `signal` aborts. */
export function untilVisible(signal: AbortSignal): Promise<void> {
  if (typeof document === 'undefined' || !document.hidden || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      document.removeEventListener('visibilitychange', check);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const check = () => !document.hidden && done();
    document.addEventListener('visibilitychange', check);
    signal.addEventListener('abort', done, { once: true });
  });
}

/**
 * An AbortSignal for one connection: aborted with the outer `signal`, or as soon as the page is
 * hidden. `hidden()` says whether hiding was the reason, so the caller reconnects instead of
 * reporting an error.
 */
export function whileVisible(signal: AbortSignal) {
  const controller = new AbortController();
  let wentHidden = false;
  const onVisibility = () => {
    if (!document.hidden) return;
    wentHidden = true;
    controller.abort();
  };
  const onAbort = () => controller.abort();
  document.addEventListener('visibilitychange', onVisibility);
  signal.addEventListener('abort', onAbort, { once: true });
  if (signal.aborted) controller.abort();
  return {
    signal: controller.signal,
    hidden: () => wentHidden,
    dispose: () => {
      document.removeEventListener('visibilitychange', onVisibility);
      signal.removeEventListener('abort', onAbort);
    },
  };
}

/** Waits `ms`, ending early when `signal` aborts or the page comes back after being hidden. */
export function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const onVisibility = () => !document.hidden && done();
    const timer = setTimeout(done, ms);
    document.addEventListener('visibilitychange', onVisibility);
    signal.addEventListener('abort', done, { once: true });
  });
}
