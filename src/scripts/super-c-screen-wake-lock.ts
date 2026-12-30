import { bindWakeLockVisibilityRetry } from '../utils/screenWakeLock';

declare global {
  interface Window {
    EJS_emulator?: { started?: boolean };
  }
}

bindWakeLockVisibilityRetry({
  shouldAcquire: () => window.EJS_emulator?.started === true,
});