export type WakeLockRequester = {
  wakeLock?: {
    request(type: 'screen'): Promise<WakeLockSentinel>;
  };
};

export function createNoopWakeLockSentinel(): WakeLockSentinel {
  let released = false;
  return {
    get released() {
      return released;
    },
    type: 'screen',
    release() {
      released = true;
      return Promise.resolve();
    },
    onrelease: null,
    addEventListener(_type: 'release', listener: EventListenerOrEventListenerObject) {
      if (released) {
        const event = new Event('release');
        if (typeof listener === 'function') listener(event);
        else listener.handleEvent(event);
      }
    },
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  } as WakeLockSentinel;
}

/**
 * EmulatorJS NES cores call `navigator.wakeLock.request('screen')` inside a
 * synchronous try/catch (Emscripten glue). That does not handle promise
 * rejections (hidden tab, unsupported API), which surface as pageerrors.
 */
export function installNavigatorWakeLockRequestGuard(
  nav: WakeLockRequester = globalThis.navigator,
): boolean {
  const wakeLock = nav.wakeLock;
  if (!wakeLock?.request) return false;

  const originalRequest = wakeLock.request.bind(wakeLock);

  wakeLock.request = (type: 'screen') =>
    originalRequest(type).catch(() => createNoopWakeLockSentinel());

  return true;
}

type VisibilityDocument = Pick<
  Document,
  'visibilityState' | 'addEventListener' | 'removeEventListener'
>;

export function bindWakeLockVisibilityRetry(options: {
  shouldAcquire: () => boolean;
  nav?: WakeLockRequester;
  document?: VisibilityDocument;
}): () => void {
  const nav = options.nav ?? globalThis.navigator;
  const doc = options.document ?? globalThis.document;

  const onVisibility = () => {
    if (doc.visibilityState !== 'visible' || !options.shouldAcquire()) return;
    if (!nav.wakeLock?.request) return;
    void nav.wakeLock.request('screen').catch(() => {});
  };

  doc.addEventListener('visibilitychange', onVisibility);
  return () => doc.removeEventListener('visibilitychange', onVisibility);
}