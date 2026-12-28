import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function footerColumnTouchTargetBlock(css: string): string | null {
  const marker = '/* Footer column links';
  const start = css.indexOf(marker);
  if (start < 0) return null;
  const slice = css.slice(start);
  const match = slice.match(
    /@media \(pointer: coarse\), \(max-width: 767px\) \{\s*\.footer-nav \.footer-col \.footer-link \{([^}]+)\}/,
  );
  return match ? match[1] : null;
}

function worksTouchTargetBlock(css: string): string | null {
  const marker = '/* Works — case study nav';
  const start = css.indexOf(marker);
  if (start < 0) return null;
  const slice = css.slice(start);
  const match = slice.match(
    /@media \(pointer: coarse\), \(max-width: 767px\) \{\s*\.work-case-study__back,\s*\.work-case-study__meta a \{([^}]+)\}/,
  );
  return match ? match[1] : null;
}

describe('works touch targets (poteto-mode a11y)', () => {
  it('scopes case study and projects links to 44px on mobile/coarse', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/modules/touch-targets.css'), 'utf8');
    const ruleBody = worksTouchTargetBlock(css);
    expect(ruleBody, 'works touch-target block').not.toBeNull();
    expect(ruleBody).toMatch(/min-height:\s*44px/);
    expect(ruleBody).toMatch(/display:\s*inline-flex/);
    expect(css).toMatch(/\.works-projects__link[\s\S]*min-height:\s*44px/);
  });
});

describe('footer touch targets (poteto-mode a11y)', () => {
  it('scopes footer column 44px sizing inside the mobile/coarse media query', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/modules/touch-targets.css'), 'utf8');
    const ruleBody = footerColumnTouchTargetBlock(css);
    expect(ruleBody, 'footer column touch-target block').not.toBeNull();
    expect(ruleBody).toMatch(/min-height:\s*44px/);
    expect(ruleBody).toMatch(/min-width:\s*44px/);
    expect(ruleBody).toMatch(/display:\s*inline-flex/);
  });
});

describe('primary nav touch targets (PCD-365)', () => {
  it('scopes desktop nav links to 44px inside the floating pill breakpoint', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/modules/nav.css'), 'utf8');
    expect(css).toMatch(
      /@media \(min-width: 640px\) \{[\s\S]*\.site-nav \.nav-links a \{[\s\S]*min-width:\s*44px[\s\S]*min-height:\s*44px/,
    );
    expect(css).toMatch(/\.nav-links a\.rss-link[\s\S]*min-width:\s*44px[\s\S]*min-height:\s*44px/);
  });
});

describe('daily themes touch targets (PCD-365)', () => {
  it('scopes calendar credit links to 44px on mobile/coarse', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/modules/touch-targets.css'), 'utf8');
    expect(css).toMatch(/Daily themes calendar[\s\S]*\.theme-calendar \.credit-link[\s\S]*min-height:\s*44px/);
    expect(css).toMatch(/\.theme-calendar \.credit-link[\s\S]*display:\s*inline-flex/);
    const toggleCss = readFileSync(
      join(process.cwd(), 'src/styles/modules/daily-theme-toggle.css'),
      'utf8',
    );
    expect(toggleCss).toMatch(/\.credit-link[\s\S]*border-bottom:\s*none/);
    expect(toggleCss).toMatch(/\.credit-link::after[\s\S]*display:\s*none/);
    const themeCss = readFileSync(join(process.cwd(), 'src/styles/modules/theme-variations.css'), 'utf8');
    expect(themeCss).toMatch(
      /\[data-link-style="bracket"\][\s\S]*:not\(\.credit-link\)/,
    );
  });
});