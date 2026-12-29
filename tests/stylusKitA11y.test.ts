import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('stylus kit touch and naming (poteto-mode a11y)', () => {
  it('gives tool buttons explicit aria-labels when narrow CSS hides span labels', () => {
    const markup = readFileSync(join(process.cwd(), 'src/components/StylusKit.astro'), 'utf8');
    for (const tool of ['sketch', 'highlight'] as const) {
      const block = markup.match(
        new RegExp(`data-stylus-tool="${tool}"[\\s\\S]*?>[\\s\\S]*?</button>`, 'm'),
      )?.[0];
      expect(block, `${tool} button`).toBeTruthy();
      expect(block).toMatch(/aria-label="/);
    }
  });
});