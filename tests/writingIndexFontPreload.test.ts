import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('/writing index font preloads (poteto-mode)', () => {
  it('built /notes skips theme font preloads (image PageHeader hero)', () => {
    const htmlPath = join(process.cwd(), 'dist/client/notes/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).not.toMatch(/rel="preload"[^>]*as="font"/);
  });

  it('built /writing keeps theme font preloads (text-led hub)', () => {
    const htmlPath = join(process.cwd(), 'dist/client/writing/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toMatch(/rel="preload"[^>]*as="font"/);
  });
});