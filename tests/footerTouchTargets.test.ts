import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('footer touch targets (poteto-mode a11y)', () => {
  it('expands footer column links to 44px minimum on mobile and coarse pointers', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/modules/touch-targets.css'), 'utf8');
    expect(css).toMatch(/\.footer-nav \.footer-col \.footer-link/);
    expect(css).toMatch(/min-height:\s*44px/);
    expect(css).toMatch(/@media \(pointer: coarse\), \(max-width: 767px\)/);
  });
});