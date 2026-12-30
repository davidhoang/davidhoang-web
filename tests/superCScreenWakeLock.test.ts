import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  bindWakeLockVisibilityRetry,
  createManagedScreenWakeLock,
  createNoopWakeLockSentinel,
  installNavigatorWakeLockRequestGuard,
  type WakeLockRequester,
} from '../src/utils/screenWakeLock';

function mockNavigator(
  request: (type: 'screen') => Promise<WakeLockSentinel>,
): WakeLockRequester {
  return { wakeLock: { request } };
}

async function flushWakeLockWork() {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

function createTestWakeLockSentinel(): WakeLockSentinel {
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
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  } as WakeLockSentinel;
}

describe('screen wake lock guard (PCD-376)', () => {
  it('resolves a noop sentinel when wake lock request rejects', async () => {
    const request = vi.fn(() =>
      Promise.reject(new DOMException('The requesting page is not visible', 'NotAllowedError')),
    );
    const nav = mockNavigator(request);
    installNavigatorWakeLockRequestGuard(nav);

    const sentinel = await nav.wakeLock!.request('screen');
    expect(sentinel).not.toBeInstanceOf(DOMException);
    expect(await sentinel.release()).toBeUndefined();
  });

  it('keeps forwarding successful wake lock requests', async () => {
    const real = createNoopWakeLockSentinel();
    const request = vi.fn(() => Promise.resolve(real));
    const nav = mockNavigator(request);
    installNavigatorWakeLockRequestGuard(nav);

    await expect(nav.wakeLock!.request('screen')).resolves.toBe(real);
  });

  it('no-ops when wakeLock is unavailable', () => {
    expect(installNavigatorWakeLockRequestGuard({})).toBe(false);
  });

  it('wires Super C page guard and visibility retry before EmulatorJS loads', () => {
    const page = readFileSync(join(process.cwd(), 'src/pages/games/super-c.astro'), 'utf-8');
    const retry = readFileSync(join(process.cwd(), 'src/scripts/super-c-screen-wake-lock.ts'), 'utf-8');
    const loaderIndex = page.indexOf('loader.js');
    const inlineGuardIndex = page.indexOf('installSuperCWakeLockGuard');
    const moduleIndex = page.indexOf('super-c-screen-wake-lock');
    expect(inlineGuardIndex).toBeGreaterThan(-1);
    expect(moduleIndex).toBeGreaterThan(-1);
    expect(inlineGuardIndex).toBeLessThan(loaderIndex);
    expect(moduleIndex).toBeLessThan(loaderIndex);
    expect(page).toMatch(/wakeLock\.request = function/);
    expect(retry).toMatch(/bindWakeLockVisibilityRetry/);
    expect(retry).toMatch(/createManagedScreenWakeLock/);
    expect(retry).toMatch(/EJS_onGameStart/);
    expect(retry).toMatch(/EJS_emulator\?\.started/);
  });
});

describe('createManagedScreenWakeLock', () => {
  it('does not cache noop sentinels from a guarded request failure', async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('The requesting page is not visible', 'NotAllowedError'))
      .mockResolvedValueOnce(createTestWakeLockSentinel());
    const doc = { visibilityState: 'visible' as DocumentVisibilityState };
    const nav = mockNavigator(request);
    installNavigatorWakeLockRequestGuard(nav);
    const managed = createManagedScreenWakeLock({
      nav,
      document: doc as VisibilityDocument,
    });

    await managed.acquire();
    await managed.acquire();

    expect(request).toHaveBeenCalledTimes(2);
  });

  it('releases a held sentinel before requesting again', async () => {
    const first = createTestWakeLockSentinel();
    const second = createTestWakeLockSentinel();
    const releaseFirst = vi.spyOn(first, 'release');
    const request = vi
      .fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);
    const doc = { visibilityState: 'visible' as DocumentVisibilityState };
    const managed = createManagedScreenWakeLock({
      nav: mockNavigator(request),
      document: doc as VisibilityDocument,
    });

    await managed.acquire();
    await managed.release();
    await managed.acquire();

    expect(releaseFirst).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(2);
  });
});

describe('bindWakeLockVisibilityRetry', () => {
  it('retries wake lock when the tab becomes visible again', async () => {
    let visible = false;
    const listeners = new Map<string, EventListener>();
    const doc = {
      get visibilityState() {
        return visible ? 'visible' : 'hidden';
      },
      addEventListener(type: string, listener: EventListener) {
        listeners.set(type, listener);
      },
      removeEventListener(type: string) {
        listeners.delete(type);
      },
    };
    const request = vi.fn(() => Promise.resolve(createTestWakeLockSentinel()));
    const nav = mockNavigator(request);
    installNavigatorWakeLockRequestGuard(nav);

    visible = true;
    const teardown = bindWakeLockVisibilityRetry({
      nav,
      document: doc,
      shouldAcquire: () => true,
    });

    await flushWakeLockWork();
    expect(request).toHaveBeenCalledTimes(1);

    request.mockClear();
    listeners.get('visibilitychange')?.(new Event('visibilitychange'));
    await flushWakeLockWork();
    expect(request).not.toHaveBeenCalled();

    teardown();
  });

  it('runs an initial sync when the document is already visible', async () => {
    const request = vi.fn(() => Promise.resolve(createTestWakeLockSentinel()));
    const doc = {
      visibilityState: 'visible' as DocumentVisibilityState,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    bindWakeLockVisibilityRetry({
      nav: mockNavigator(request),
      document: doc,
      shouldAcquire: () => true,
    });
    await flushWakeLockWork();
    expect(request).toHaveBeenCalled();
  });
});

type VisibilityDocument = Pick<
  Document,
  'visibilityState' | 'addEventListener' | 'removeEventListener'
>;