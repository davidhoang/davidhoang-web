import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const toggleSource = readFileSync(
  join(process.cwd(), 'src/components/DailyThemeToggle.astro'),
  'utf-8',
);

describe('DailyThemeToggle closed panel (PCD-286)', () => {
  it('marks the theme calendar inert and aria-hidden by default', () => {
    expect(toggleSource).toMatch(
      /id="theme-calendar"[\s\S]*?aria-hidden="true"[\s\S]*?inert/,
    );
  });

  it('syncs inert and aria-hidden in setCalendarOpen', () => {
    expect(toggleSource).toMatch(/cal\.setAttribute\('aria-hidden', open \? 'false' : 'true'\)/);
    expect(toggleSource).toMatch(/cal\.inert = !open/);
  });

  it('skips redundant setCalendarOpen so navigation does not pop foreign locks', () => {
    expect(toggleSource).toMatch(/const wasOpen = cal\.classList\.contains\('open'\)/);
    expect(toggleSource).toMatch(/if \(wasOpen === open\) return/);
  });

  it('locks the page behind the open calendar via pageInertLock (PCD-369)', () => {
    expect(toggleSource).toMatch(/__dhDailyThemePageInertPending/);
    expect(toggleSource).toMatch(/__dhDailyThemePageInert\.lock\(cal\)/);
    expect(toggleSource).toMatch(/__dhDailyThemePageInert\?\.release\(\)/);
    expect(toggleSource).toMatch(/daily-theme-calendar-page-inert/);
  });

  it('defers calendar entry focus until after Enter/Space is released on the daily trigger', () => {
    expect(toggleSource).toMatch(/focusCalendarEntry/);
    expect(toggleSource).toMatch(/entryFocus: false/);
    expect(toggleSource).toMatch(/keyboardEntryFocusPending/);
    expect(toggleSource).toMatch(/toggleBtn\.addEventListener\('keyup'/);
  });
});