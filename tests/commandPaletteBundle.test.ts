import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('command palette bundle (poteto-mode perf)', () => {
  it('defines command-palette manual chunk after utils', () => {
    const config = readFileSync(join(process.cwd(), 'astro.config.mjs'), 'utf8');
    expect(config).toMatch(/['"]command-palette['"]/);
    const paletteIdx = config.indexOf("'command-palette'");
    const utilsIdx = config.indexOf("['utils'");
    expect(paletteIdx).toBeGreaterThan(-1);
    expect(utilsIdx).toBeGreaterThan(-1);
    expect(paletteIdx).toBeGreaterThan(utilsIdx);
  });

  it('Navigation lazy-loads the palette via bootstrap, not a static import', () => {
    const nav = readFileSync(join(process.cwd(), 'src/components/Navigation.astro'), 'utf8');
    expect(nav).not.toMatch(/from\s+['"]\.\.\/scripts\/command-palette['"]/);
    expect(nav).toMatch(/command-palette-bootstrap/);
    const bootstrap = readFileSync(
      join(process.cwd(), 'src/scripts/command-palette-bootstrap.ts'),
      'utf8',
    );
    expect(bootstrap).toMatch(/import\(['"]\.\/command-palette['"]\)/);
  });

  it('built pages do not static-import the command-palette chunk', () => {
    const astroDir = join(process.cwd(), 'dist/client/_astro');
    if (!existsSync(astroDir)) {
      if (assertBuild) {
        throw new Error(`Expected production build at ${astroDir}. Run npm run build first.`);
      }
      return;
    }

    const paletteChunk = readdirSync(astroDir).find(
      (name) => name.startsWith('command-palette.') && name.endsWith('.js'),
    );
    expect(paletteChunk).toBeTruthy();

    const aboutHtml = join(process.cwd(), 'dist/client/about/index.html');
    if (!existsSync(aboutHtml)) return;

    const html = readFileSync(aboutHtml, 'utf8');
    expect(html).not.toMatch(/command-palette\./);

    const bootstrapNav = readdirSync(astroDir).find(
      (name) =>
        name.startsWith('Navigation.astro_astro_type_script_index_1_lang.') && name.endsWith('.js'),
    );
    expect(bootstrapNav).toBeTruthy();
    const bootstrapSource = readFileSync(join(astroDir, bootstrapNav!), 'utf8');
    expect(bootstrapSource).not.toMatch(/from"\.\/command-palette/);
    expect(bootstrapSource).toMatch(/import\("\.\/command-palette/);
  });
});