import { useSyncExternalStore } from 'react';
import { isLowDataMode, subscribeLowDataMode } from '../utils/lowData';
import { isPageActive, subscribePageActivity } from '../utils/pageActivity';

const server = () => false;

/** Keep initial server and client renders static until the live policy is known. */
export function useMediaActivity() {
  const pageActive = useSyncExternalStore(subscribePageActivity, isPageActive, server);
  const lowData = useSyncExternalStore(subscribeLowDataMode, isLowDataMode, server);
  return pageActive && !lowData;
}
