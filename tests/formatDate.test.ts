import { describe, expect, it, vi } from 'vitest';
import { formatListDate, formatLongDate, formatRelative } from '../src/utils/formatDate';

describe('formatListDate', () => {
  const now = new Date('2026-09-28T12:00:00.000Z').getTime();

  it('uses relative labels within 14 days', () => {
    const today = new Date('2026-09-28T08:00:00.000Z');
    expect(formatListDate(today, now)).toBe('Today');
  });

  it('uses long date beyond 14 days', () => {
    const old = new Date('2026-08-01T12:00:00.000Z');
    expect(formatListDate(old, now)).toBe(formatLongDate(old));
  });

  it('preserves publication calendar dates when the build runs in Pacific time', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    try {
      const january10 = Date.parse('2026-01-10T12:00:00Z');
      expect(formatListDate(new Date('2024-03-21'), january10)).toBe('March 21, 2024');
      expect(formatListDate(new Date('2026-01-01'), january10)).toBe('Jan 1');
      expect(formatListDate(new Date('2025-12-31'), january10)).toBe('Dec 31, 2025');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('matches formatRelative for recent week', () => {
    const threeDaysAgo = new Date('2026-09-25T12:00:00.000Z');
    expect(formatListDate(threeDaysAgo, now)).toBe(formatRelative(threeDaysAgo, now));
  });
});
