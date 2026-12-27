import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  join(process.cwd(), 'src/styles/modules/daily-theme-toggle.css'),
  'utf-8',
);

describe('theme calendar focus ring (PCD-369)', () => {
  it('uses focus-ring tokens on calendar controls', () => {
    expect(css).toMatch(/\.theme-calendar[\s\S]*:focus-visible[\s\S]*outline:\s*var\(--focus-ring\)/);
    expect(css).toMatch(/outline-offset:\s*var\(--focus-ring-offset\)/);
  });

  it('drops selection box-shadow while focused so the ring stays distinct', () => {
    expect(css).toMatch(/\.calendar-day\.selected:focus-visible[\s\S]*box-shadow:\s*none/);
  });
});