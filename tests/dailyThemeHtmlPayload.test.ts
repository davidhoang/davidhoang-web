import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('daily theme calendar HTML payload (poteto-mode perf)', () => {
  it('does not embed full theme JSON in data-theme-data attributes', () => {
    const htmlPath = join(process.cwd(), 'dist/client/about/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).not.toMatch(/data-theme-data=/);
    expect(html).not.toContain('data-theme-data="');
  });

  it('keeps about HTML lean versus duplicated per-theme JSON blobs', () => {
    const htmlPath = join(process.cwd(), 'dist/client/about/index.html');
    if (!existsSync(htmlPath)) return;
    const bytes = readFileSync(htmlPath).length;
    // Before dedupe, about/index.html was ~173 KiB with ~62 KiB of data-theme-data alone.
    expect(bytes).toBeLessThan(130_000);
  });
});