import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('photos feed naming (PCD-377)', () => {
  it('uses decorative alt on feed images; the open button carries the accessible name', () => {
    const markup = readFileSync(join(process.cwd(), 'src/pages/photos/index.astro'), 'utf8');
    expect(markup).toMatch(/class="photo-feed__open"[\s\S]*?aria-label=\{`View \$\{photo\.caption/);
    expect(markup).toMatch(/class="photo-feed__image"[\s\S]*?alt=""/);
    expect(markup).toMatch(/data-photo-alt=\{photo\.alt\}/);
    expect(markup).not.toMatch(/class="photo-feed__image"[\s\S]*?alt=\{photo\.alt\}/);
  });
});

describe('konami arcade focus restore (PCD-377)', () => {
  it('captures opener focus before showModal and restores it on close', () => {
    const source = readFileSync(join(process.cwd(), 'src/scripts/konami-arcade.ts'), 'utf8');
    expect(source).toMatch(/let returnFocus: HTMLElement \| null = null/);
    expect(source).toMatch(/returnFocus = active instanceof HTMLElement \? active : null/);
    expect(source).toMatch(/target\.focus\(\{ preventScroll: true \}\)/);
  });
});