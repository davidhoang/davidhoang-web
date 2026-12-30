import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accessibleNameWithVisibleLabel } from '../src/utils/accessibleName';

describe('stylus kit touch and naming (poteto-mode a11y)', () => {
  it('wires label-in-name compliant aria-labels for tool buttons', () => {
    const markup = readFileSync(join(process.cwd(), 'src/components/StylusKit.astro'), 'utf8');
    expect(markup).toMatch(/accessibleNameWithVisibleLabel/);
    expect(accessibleNameWithVisibleLabel('Highlight', 'Drag over words with your pencil')).toBe(
      'Highlight, Drag over words with your pencil',
    );
    expect(accessibleNameWithVisibleLabel('Sketch', 'Sketch on this page')).toBe(
      'Sketch on this page',
    );
  });
});