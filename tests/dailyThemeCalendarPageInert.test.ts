import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
  join(process.cwd(), 'src/scripts/daily-theme-calendar-page-inert.ts'),
  'utf-8',
);

describe('daily theme calendar page inert (PCD-369)', () => {
  it('excludes the FAB shell and nav chrome from the inert lock', () => {
    expect(source).toMatch(/modalChromeExclusions/);
    expect(source).toMatch(/daily-theme-toggle/);
    expect(source).toMatch(/parent !== document\.body/);
    expect(source).toMatch(/pushPageBackgroundInert/);
    expect(source).toMatch(/calendarPageLockHeld/);
    expect(source).toMatch(/__dhDailyThemePageInertPending/);
  });
});