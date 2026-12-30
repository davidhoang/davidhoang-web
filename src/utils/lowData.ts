const preferenceKey = 'low-data-mode';
const changeEvent = 'dh:low-data-change';
let sessionPreference: boolean | undefined;

type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };

function connection() {
  return typeof navigator === 'undefined'
    ? undefined
    : (navigator as Navigator & { connection?: Connection }).connection;
}

function reducedDataQuery() {
  if (typeof window !== 'undefined') return window.matchMedia?.('(prefers-reduced-data: reduce)');
}

export function deviceRequestsLowData(): boolean {
  const network = connection();
  return !!(network?.saveData || network?.effectiveType === 'slow-2g' ||
    network?.effectiveType === '2g' || reducedDataQuery()?.matches);
}

export function isLowDataMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (deviceRequestsLowData()) return true;
  if (sessionPreference !== undefined) return sessionPreference;
  try {
    return window.localStorage.getItem(preferenceKey) === 'true';
  } catch {
    return false;
  }
}

export function setLowDataMode(enabled: boolean) {
  try {
    window.localStorage.setItem(preferenceKey, String(enabled));
    sessionPreference = undefined;
  } catch {
    sessionPreference = enabled;
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function subscribeLowDataMode(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const network = connection();
  const media = reducedDataQuery();
  const onStorage = (event: StorageEvent) => {
    if (event.key === preferenceKey || event.key === null) callback();
  };
  window.addEventListener(changeEvent, callback);
  window.addEventListener('storage', onStorage);
  network?.addEventListener?.('change', callback);
  media?.addEventListener?.('change', callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener('storage', onStorage);
    network?.removeEventListener?.('change', callback);
    media?.removeEventListener?.('change', callback);
  };
}
