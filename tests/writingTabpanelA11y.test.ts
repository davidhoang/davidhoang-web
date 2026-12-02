import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('writing index tabpanels (PCD-276)', () => {
  it('does not put writing tabpanels in the tab order when panels hold focusable links', () => {
    const source = readFileSync(join(process.cwd(), 'src/pages/writing/index.astro'), 'utf8');
    expect(source).not.toMatch(/role="tabpanel"[^>]*tabindex/);
  });
});