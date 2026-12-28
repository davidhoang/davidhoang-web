import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('daily theme FAB scroll clearance (PCD-370)', () => {
  it('reserves block space from fab size, bottom offset, and spacing token', () => {
    const variables = readFileSync(
      join(process.cwd(), 'src/styles/modules/variables.css'),
      'utf8',
    );
    expect(variables).toMatch(/--daily-theme-fab-offset-bottom:/);
    expect(variables).toMatch(
      /--daily-theme-fab-block-reserve:\s*calc\(\s*var\(--daily-theme-fab-size\)\s*\+\s*var\(--daily-theme-fab-offset-bottom\)\s*\+\s*var\(--spacing-sm\)/,
    );
  });

  it('adds FAB clearance to standard footers on mobile', () => {
    const footer = readFileSync(join(process.cwd(), 'src/styles/modules/footer.css'), 'utf8');
    expect(footer).toMatch(
      /@media \(max-width: 767px\)[\s\S]*\.site-footer:not\(\.site-footer--landmark-minimal\)[\s\S]*padding-bottom:\s*calc\(var\(--section-spacing,\s*4rem\) \+ var\(--daily-theme-fab-block-reserve\)\)/,
    );
  });

  it('extends inline reserve to writing surfaces', () => {
    const layout = readFileSync(join(process.cwd(), 'src/styles/modules/layout.css'), 'utf8');
    expect(layout).toMatch(/\.writing-editorial/);
    expect(layout).toMatch(/\.writing-post/);
  });
});