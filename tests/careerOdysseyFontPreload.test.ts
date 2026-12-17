import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('/career-odyssey font preloads (poteto-mode perf)', () => {
  it('built /career-odyssey skips theme font preloads (interactive canvas LCP)', () => {
    const htmlPath = join(process.cwd(), 'dist/client/career-odyssey/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).not.toMatch(/rel="preload"[^>]*as="font"/);
  });
});