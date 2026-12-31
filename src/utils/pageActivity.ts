// A modal game shares the page's rendering budget even though the tab is visible.
let arcadeOpen = false;
const listeners = new Set<() => void>();

export function isPageActive() {
  return !arcadeOpen && !document.hidden;
}

export function setArcadeOpen(open: boolean) {
  if (arcadeOpen === open) return;
  arcadeOpen = open;
  for (const notify of listeners) notify();
}

export function subscribePageActivity(notify: () => void) {
  listeners.add(notify);
  document.addEventListener('visibilitychange', notify);
  return () => {
    listeners.delete(notify);
    document.removeEventListener('visibilitychange', notify);
  };
}
