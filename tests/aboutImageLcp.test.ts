import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('/about illustrated hero', () => {
  it('keeps font loading enabled for the illustrated header', () => {
    const source = readFileSync(join(process.cwd(), 'src/pages/about.astro'), 'utf8');
    expect(source).not.toMatch(/<MainLayout[^>]*imageLedLcp/);
    expect(source).toMatch(/<PageHeader[^>]*illustration=/);
  });

  it('preloads the site font without requesting a hero image', () => {
    const htmlPath = join(process.cwd(), 'dist/client/about/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toMatch(/rel="preload"[^>]*as="font"[^>]*fetchpriority="high"/);
    expect(html).not.toMatch(/rel="preload"[^>]*as="image"/);
    expect(html).not.toMatch(/<img[^>]*page-header__image/);
  });
});
