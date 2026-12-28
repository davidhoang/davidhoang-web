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

  it('applies writing post FAB reserve on header and grid only', () => {
    const postCss = readFileSync(join(process.cwd(), 'src/styles/pages/writing-post.css'), 'utf8');
    expect(postCss).toMatch(
      /\.writing-post\s*:is\(\.writing-post__header,\s*\.writing-post__grid\)[\s\S]*padding-inline-end:\s*var\(--daily-theme-fab-inline-reserve\)/,
    );
    const editorial = readFileSync(
      join(process.cwd(), 'src/styles/pages/writing-editorial.css'),
      'utf8',
    );
    expect(editorial).toMatch(/padding-inline-end:\s*max\(var\(--writing-gutter\),\s*var\(--daily-theme-fab-inline-reserve\)\)/);
  });

  it('preserves themed footer FAB clearance on mobile', () => {
    const themeFooter = readFileSync(
      join(process.cwd(), 'src/styles/modules/footer-themes.css'),
      'utf8',
    );
    expect(themeFooter).toMatch(
      /\[data-footer-style\][\s\S]*padding-bottom:\s*calc\(var\(--section-spacing,\s*4rem\) \+ var\(--daily-theme-fab-block-reserve\)\)/,
    );
  });
});