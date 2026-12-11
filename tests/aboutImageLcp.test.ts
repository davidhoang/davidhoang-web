import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('/about image-led LCP (poteto-mode perf)', () => {
  it('opts MainLayout into imageLedLcp so hero image wins over Diatype preloads', () => {
    const source = readFileSync(join(process.cwd(), 'src/pages/about.astro'), 'utf8');
    expect(source).toMatch(/<MainLayout[^>]*imageLedLcp/);
  });

  it('built /about does not high-priority preload site UI fonts', () => {
    const htmlPath = join(process.cwd(), 'dist/client/about/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).not.toMatch(
      /rel="preload"[^>]*ABCDiatype[^>]*fetchpriority="high"/,
    );
    expect(html).toMatch(/fetchpriority="high"/);
  });
});