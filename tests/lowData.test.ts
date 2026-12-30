import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceRequestsLowData, isLowDataMode, setLowDataMode, subscribeLowDataMode } from '../src/utils/lowData';

function mockDevice() {
  const values = new Map<string, string>();
  const connection = Object.assign(new EventTarget(), { saveData: false, effectiveType: '4g' });
  const media = Object.assign(new EventTarget(), { matches: false });
  const localStorage = {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value),
  };
  vi.stubGlobal('navigator', { connection });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage, matchMedia: () => media }));
  return { connection, media, values };
}

afterEach(() => vi.unstubAllGlobals());

describe('low data preference', () => {
  it('works during server rendering', () => {
    expect(isLowDataMode()).toBe(false);
  });

  it('persists an explicit choice and observes updates until unsubscribed', () => {
    const { connection, media, values } = mockDevice();
    const changed = vi.fn();
    const unsubscribe = subscribeLowDataMode(changed);
    setLowDataMode(true);
    expect(values.get('low-data-mode')).toBe('true');
    expect(isLowDataMode()).toBe(true);
    expect(deviceRequestsLowData()).toBe(false);
    setLowDataMode(false);
    expect(isLowDataMode()).toBe(false);
    connection.dispatchEvent(new Event('change'));
    media.dispatchEvent(new Event('change'));
    expect(changed).toHaveBeenCalledTimes(4);
    unsubscribe();
    connection.dispatchEvent(new Event('change'));
    media.dispatchEvent(new Event('change'));
    setLowDataMode(false);
    expect(changed).toHaveBeenCalledTimes(4);
  });

  it('honors Data Saver, slow networks and reduced-data media preferences independently', () => {
    const { connection, media } = mockDevice();
    connection.saveData = true;
    expect(isLowDataMode()).toBe(true);
    connection.saveData = false;
    for (const type of ['2g', 'slow-2g']) {
      connection.effectiveType = type;
      expect(isLowDataMode()).toBe(true);
    }
    connection.effectiveType = '4g';
    expect(isLowDataMode()).toBe(false);
    media.matches = true;
    expect(isLowDataMode()).toBe(true);
  });
});
