import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('/labs indexing', () => {
  it('declares noindex so the retired deprecation page stays out of SERPs', () => {
    const source = readFileSync(
      new URL('../src/pages/labs.astro', import.meta.url),
      'utf8',
    );
    expect(source).toMatch(/robots="noindex,\s*follow"/);
  });

  it('emits noindex in built HTML when dist/ exists', () => {
    const htmlPath = join(process.cwd(), 'dist/client/labs/index.html');
    if (!existsSync(htmlPath)) {
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toMatch(/<meta name="robots" content="noindex, follow"\s*\/?>/);
  });
});