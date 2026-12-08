import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('Writing default cover listing bundles (poteto-mode perf)', () => {
  it('uses staticOnly on writing index and tag templates', () => {
    const writingIndex = readFileSync(join(process.cwd(), 'src/pages/writing/index.astro'), 'utf8');
    expect(writingIndex).toMatch(/WritingDefaultCover[^>]*staticOnly/);
    const tagPage = readFileSync(
      join(process.cwd(), 'src/pages/writing/tag/[tag].astro'),
      'utf8',
    );
    expect(tagPage).toMatch(/WritingDefaultCover[^>]*staticOnly/);
  });

  it('built /writing has no TextureCardShader islands', () => {
    const htmlPath = join(process.cwd(), 'dist/client/writing/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).not.toMatch(/TextureCardShader/);
  });
});