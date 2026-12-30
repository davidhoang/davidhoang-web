import { useSyncExternalStore } from 'react';
import { isLowDataMode, subscribeLowDataMode } from '../utils/lowData';

function subscribeVisibility(notify: () => void) {
  document.addEventListener('visibilitychange', notify);
  return () => document.removeEventListener('visibilitychange', notify);
}

const visible = () => !document.hidden;
const server = () => false;

/** Keep initial server and client renders static until the live policy is known. */
export function useMediaActivity() {
  const pageVisible = useSyncExternalStore(subscribeVisibility, visible, server);
  const lowData = useSyncExternalStore(subscribeLowDataMode, isLowDataMode, server);
  return pageVisible && !lowData;
}
