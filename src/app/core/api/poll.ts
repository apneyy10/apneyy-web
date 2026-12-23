/**
 * Calls `task` now (unless `later`) and then every `ms` while the tab is
 * visible, and once more when someone comes back to it. Returns the function
 * that stops it.
 */
export function poll(task: () => Promise<unknown>, ms: number, later = false): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let running = false;
  const run = async () => {
    clearTimeout(timer);
    if (stopped || running) return;
    if (!document.hidden) {
      running = true;
      // A missed round isn't worth interrupting anyone for; the next one tries again.
      await task().catch(() => undefined);
      running = false;
    }
    if (!stopped) timer = setTimeout(run, ms);
  };
  const onVisible = () => {
    if (!document.hidden) run();
  };
  document.addEventListener('visibilitychange', onVisible);
  if (later) timer = setTimeout(run, ms);
  else run();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
