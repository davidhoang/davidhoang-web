import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const mainLayout = readFileSync(join(process.cwd(), 'src/layouts/MainLayout.astro'), 'utf-8');
const accessibilityCss = readFileSync(
  join(process.cwd(), 'src/styles/modules/accessibility-responsive.css'),
  'utf-8',
);

describe('page landmarks (PCD-276)', () => {
  it('wraps site nav in a banner and renders minimal contentinfo when hideFooter is set', () => {
    expect(mainLayout).toMatch(/<header class="site-header" role="banner">/);
    expect(mainLayout).toMatch(/hideFooter \? <FooterLandmark/);
  });

  it('suppresses programmatic main focus outline after skip link without removing :focus-visible rings', () => {
    expect(accessibilityCss).toMatch(/main#main-content:focus/);
    expect(accessibilityCss).toMatch(/:focus-visible\)/);
  });
});