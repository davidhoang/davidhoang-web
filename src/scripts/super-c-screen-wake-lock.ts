import {
  bindWakeLockVisibilityRetry,
  createManagedScreenWakeLock,
} from '../utils/screenWakeLock';

declare global {
  interface Window {
    EJS_onGameStart?: () => void;
    EJS_emulator?: { started?: boolean };
  }
}

const managedWakeLock = createManagedScreenWakeLock();
const previousOnGameStart = window.EJS_onGameStart;

window.EJS_onGameStart = () => {
  previousOnGameStart?.();
  void managedWakeLock.acquire();
};

bindWakeLockVisibilityRetry({
  wakeLock: managedWakeLock,
  shouldAcquire: () => window.EJS_emulator?.started === true,
});