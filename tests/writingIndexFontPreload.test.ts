import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('Index font preloads', () => {
  it.each(['notes', 'writing'])('keeps theme font preloads on /%s', (route) => {
    const htmlPath = join(process.cwd(), 'dist/client', route, 'index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toMatch(/rel="preload"[^>]*as="font"/);
    expect(/<div\b[^>]*class="hero-graphic"/.test(html)).toBe(route === 'notes');
  });
});
