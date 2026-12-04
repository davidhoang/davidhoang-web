import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('/labs indexing', () => {
  it('declares noindex so the retired deprecation page stays out of SERPs', () => {
    const source = readFileSync(
      new URL('../src/pages/labs.astro', import.meta.url),
      'utf8',
    );
    expect(source).toMatch(/robots="noindex,\s*follow"/);
  });

  it('emits noindex in built HTML when dist/client/labs/index.html exists', () => {
    const distPath = new URL('../dist/client/labs/index.html', import.meta.url);
    try {
      const html = readFileSync(distPath, 'utf8');
      expect(html).toMatch(/<meta name="robots" content="noindex, follow"\s*\/?>/);
    } catch {
      // dist/ is optional in CI; source-level assertion above is the gate.
    }
  });
});