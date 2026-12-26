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

  it('defers calendar entry focus so keyboard open moves focus into the dialog', () => {
    expect(toggleSource).toMatch(/attemptCalendarEntryFocus/);
    expect(toggleSource).toMatch(/closeBtn instanceof HTMLElement/);
  });
});