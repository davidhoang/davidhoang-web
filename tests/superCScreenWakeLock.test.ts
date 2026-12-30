import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  bindWakeLockVisibilityRetry,
  createNoopWakeLockSentinel,
  installNavigatorWakeLockRequestGuard,
  type WakeLockRequester,
} from '../src/utils/screenWakeLock';

function mockNavigator(
  request: (type: 'screen') => Promise<WakeLockSentinel>,
): WakeLockRequester {
  return { wakeLock: { request } };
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
    expect(retry).toMatch(/EJS_emulator\?\.started/);
  });
});

describe('bindWakeLockVisibilityRetry', () => {
  it('retries wake lock when the tab becomes visible again', () => {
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
    const request = vi.fn(() => Promise.resolve(createNoopWakeLockSentinel()));
    const nav = mockNavigator(request);
    installNavigatorWakeLockRequestGuard(nav);

    const teardown = bindWakeLockVisibilityRetry({
      nav,
      document: doc,
      shouldAcquire: () => true,
    });

    visible = true;
    listeners.get('visibilitychange')?.(new Event('visibilitychange'));
    expect(request).toHaveBeenCalled();

    teardown();
  });
});