import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('daily theme fonts self-hosted (poteto-mode perf)', () => {
  it('built /about does not request Google Fonts CSS or preconnect when families are vendored', () => {
    const htmlPath = join(process.cwd(), 'dist/client/about/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).not.toMatch(/<link[^>]+href="https:\/\/fonts\.googleapis\.com\/css2/);
    expect(html).not.toMatch(/rel="preconnect"[^>]+href="https:\/\/fonts\.googleapis\.com/);
    expect(html).toMatch(/\/fonts\/daily-theme\/.+\.woff2/);
  });
});