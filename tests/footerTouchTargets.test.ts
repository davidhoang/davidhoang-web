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