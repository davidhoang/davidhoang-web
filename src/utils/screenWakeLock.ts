const NOOP_WAKE_LOCK_SENTINEL = Symbol('noopWakeLockSentinel');

export type WakeLockRequester = {
  wakeLock?: {
    request(type: 'screen'): Promise<WakeLockSentinel>;
  };
};

export function isNoopWakeLockSentinel(sentinel: WakeLockSentinel): boolean {
  return (
    (sentinel as WakeLockSentinel & { [NOOP_WAKE_LOCK_SENTINEL]?: boolean })[
      NOOP_WAKE_LOCK_SENTINEL
    ] === true
  );
}

type VisibilityDocument = Pick<
  Document,
  'visibilityState' | 'addEventListener' | 'removeEventListener'
>;

export function createNoopWakeLockSentinel(): WakeLockSentinel {
  let released = false;
  const sentinel = {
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
    [NOOP_WAKE_LOCK_SENTINEL]: true as const,
  };
  return sentinel as WakeLockSentinel;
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

export function createManagedScreenWakeLock(options: {
  nav?: WakeLockRequester;
  document?: VisibilityDocument;
} = {}) {
  const nav = options.nav ?? globalThis.navigator;
  const doc = options.document ?? globalThis.document;
  let sentinel: WakeLockSentinel | null = null;

  async function release(): Promise<void> {
    try {
      await sentinel?.release();
    } catch {
      /* platform may already have released */
    }
    sentinel = null;
  }

  async function acquire(): Promise<void> {
    if (doc.visibilityState !== 'visible') return;
    if (!nav.wakeLock?.request) return;
    if (sentinel && !sentinel.released) return;

    await release();
    try {
      const next = await nav.wakeLock.request('screen');
      if (isNoopWakeLockSentinel(next)) {
        sentinel = null;
        return;
      }
      sentinel = next;
      sentinel.addEventListener(
        'release',
        () => {
          sentinel = null;
        },
        { once: true },
      );
    } catch {
      sentinel = null;
    }
  }

  return { acquire, release };
}

export function bindWakeLockVisibilityRetry(options: {
  shouldAcquire: () => boolean;
  wakeLock?: ReturnType<typeof createManagedScreenWakeLock>;
  nav?: WakeLockRequester;
  document?: VisibilityDocument;
}): () => void {
  const doc = options.document ?? globalThis.document;
  const wakeLock =
    options.wakeLock ??
    createManagedScreenWakeLock({ nav: options.nav, document: doc });

  const sync = () => {
    if (doc.visibilityState === 'hidden' || !options.shouldAcquire()) {
      void wakeLock.release();
      return;
    }
    void wakeLock.acquire();
  };

  doc.addEventListener('visibilitychange', sync);
  sync();

  return () => {
    doc.removeEventListener('visibilitychange', sync);
    void wakeLock.release();
  };
}