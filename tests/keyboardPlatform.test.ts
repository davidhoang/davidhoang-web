import { afterEach, describe, expect, it } from 'vitest';
import {
  applyModifierKeyLabels,
  isApplePlatform,
  modifierKeyLabel,
} from '../src/utils/keyboardPlatform';

function mockNavigator(platform: string, userAgent = '') {
  const original = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      platform,
      userAgent,
      userAgentData: { platform },
    },
  });
  return () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: original,
    });
  };
}

describe('keyboardPlatform', () => {
  afterEach(() => {
    if ('navigator' in globalThis) {
      // restore handled per test via mockNavigator return
    }
  });

  it('treats macOS and iOS as Apple', () => {
    const restoreMac = mockNavigator('macOS', 'Mozilla/5.0 (Macintosh; Intel Mac OS X)');
    expect(isApplePlatform()).toBe(true);
    expect(modifierKeyLabel()).toBe('⌘');
    restoreMac();

    const restoreIos = mockNavigator('iOS', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
    expect(isApplePlatform()).toBe(true);
    restoreIos();
  });

  it('falls back to userAgent when userAgentData is absent', () => {
    const original = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      },
    });
    expect(isApplePlatform()).toBe(true);
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: original,
    });
  });

  it('treats Windows and Linux as non-Apple', () => {
    const restoreWin = mockNavigator('Windows');
    expect(isApplePlatform()).toBe(false);
    expect(modifierKeyLabel()).toBe('Ctrl');
    restoreWin();

    const restoreLinux = mockNavigator('Linux');
    expect(isApplePlatform()).toBe(false);
    expect(modifierKeyLabel()).toBe('Ctrl');
    restoreLinux();
  });

  it('updates elements matched by data-modifier-key', () => {
    const restore = mockNavigator('Windows');
    const el = { textContent: '' };
    const root = {
      querySelectorAll: () => [el],
    } as unknown as ParentNode;
    applyModifierKeyLabels(root);
    expect(el.textContent).toBe('Ctrl');
    restore();
  });
});