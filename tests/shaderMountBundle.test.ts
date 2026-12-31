import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

function clientAstroDir(): string | null {
  const astroDir = join(process.cwd(), 'dist/client/_astro');
  if (!existsSync(astroDir)) {
    if (assertBuild) {
      throw new Error(
        `Expected production build at ${astroDir}. Run npm run build or set ASSERT_BUILD_OUTPUT only in post-build CI.`,
      );
    }
    return null;
  }
  return astroDir;
}

function findLayoutScript(astroDir: string, marker: string): string | undefined {
  return readdirSync(astroDir).find((name) =>
    name.startsWith('MainLayout.astro_astro_type_script_index_') &&
    name.endsWith('.js') &&
    readFileSync(join(astroDir, name), 'utf8').includes(marker),
  );
}

/**
 * When data-shader is "none", shader mounts must not static-import react-vendor
 * (Vite preload helper used to live in career-components).
 */
describe('shader-mount bundle (poteto-mode perf)', () => {
  it('does not top-level await Speed Insights in MainLayout', () => {
    const mainLayout = readFileSync(join(process.cwd(), 'src/layouts/MainLayout.astro'), 'utf8');
    expect(mainLayout).not.toMatch(/await\s+import\(['"]@vercel\/speed-insights['"]\)/);
    expect(mainLayout).toMatch(/void\s+import\(['"]@vercel\/speed-insights['"]\)/);
  });

  it('lazy-loads experimental WebMCP instead of static-importing the script', () => {
    const mainLayout = readFileSync(join(process.cwd(), 'src/layouts/MainLayout.astro'), 'utf8');
    expect(mainLayout).not.toMatch(
      /import\s+\{\s*initWebMcp\s*\}\s+from\s+['"]\.\.\/scripts\/webmcp['"]/,
    );
    expect(mainLayout).toMatch(/void\s+import\(['"]\.\.\/scripts\/webmcp['"]\)/);
  });

  it('defines webmcp manual chunk ahead of utils', () => {
    const config = readFileSync(join(process.cwd(), 'astro.config.mjs'), 'utf8');
    expect(config).toMatch(/['"]webmcp['"]/);
    const webmcpIdx = config.indexOf("'webmcp'");
    const utilsIdx = config.indexOf("['utils'");
    expect(webmcpIdx).toBeGreaterThan(-1);
    expect(utilsIdx).toBeGreaterThan(webmcpIdx);
  });

  it('defines shader-mount manual chunk ahead of utils', () => {
    const config = readFileSync(join(process.cwd(), 'astro.config.mjs'), 'utf8');
    expect(config).toMatch(/['"]shader-mount['"]/);
    const shaderIdx = config.indexOf("'shader-mount'");
    const utilsIdx = config.indexOf("['utils'");
    expect(shaderIdx).toBeGreaterThan(-1);
    expect(utilsIdx).toBeGreaterThan(shaderIdx);
  });

  it('shaderBootstrap stays import-free (isolates shader-bootstrap chunk on every layout)', () => {
    const source = readFileSync(join(process.cwd(), 'src/utils/shaderBootstrap.ts'), 'utf8');
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).toMatch(/function heroShaderTypeNeedsOverlay/);
  });

  it('layout shader init script does not static-import react-vendor on notes', () => {
    const astroDir = clientAstroDir();
    if (!astroDir) return;

    const layoutShader = findLayoutScript(astroDir, 'shader-bootstrap.');
    expect(layoutShader).toBeTruthy();

    const source = readFileSync(join(astroDir, layoutShader!), 'utf8');
    expect(source).not.toMatch(/react-vendor\./);
    expect(source).not.toMatch(/career-components\./);
    expect(source).toMatch(/shader-bootstrap\./);
    expect(source).not.toMatch(/shader-mount\./);

    const bootstrap = readdirSync(astroDir).find(
      (name) => name.startsWith('shader-bootstrap.') && name.endsWith('.js'),
    );
    expect(bootstrap).toBeTruthy();
    const bootstrapSource = readFileSync(join(astroDir, bootstrap!), 'utf8');
    expect(bootstrapSource).not.toMatch(/from"\.\/career-components/);
    expect(bootstrapSource).not.toMatch(/from"\.\/react-vendor/);
  });

  it('keeps the arcade keyboard listener independent of the animated hero', () => {
    const astroDir = clientAstroDir();
    if (!astroDir) return;

    const arcade = findLayoutScript(astroDir, 'data-konami-arcade');
    expect(arcade).toBeTruthy();
    const source = readFileSync(join(astroDir, arcade!), 'utf8');
    expect(source).not.toMatch(/from"\.\/(?:hero-components|react-vendor|motion)\./);
  });

  it('keeps Navigation nav-FX script off career-components preload', () => {
    const astroDir = clientAstroDir();
    if (!astroDir) return;

    const navChunk = readdirSync(astroDir).find(
      (name) => name.startsWith('Navigation.astro_astro_type_script_index_0_lang.') && name.endsWith('.js'),
    );
    expect(navChunk).toBeTruthy();
    const source = readFileSync(join(astroDir, navChunk!), 'utf8');
    expect(source).not.toMatch(/from"\.\/career-components/);
  });

  it('defers FeaturedSpeakingPreviewPanel hydration on /featured (not client:load)', () => {
    const featured = readFileSync(join(process.cwd(), 'src/pages/featured.astro'), 'utf8');
    expect(featured).not.toMatch(/FeaturedSpeakingPreviewPanel client:load/);
    expect(featured).toMatch(/FeaturedSpeakingPreviewPanel client:idle/);
  });

  it('layout WebMCP bootstrap script does not static-import the webmcp chunk on /about', () => {
    const astroDir = clientAstroDir();
    if (!astroDir) return;

    const layoutWebMcp = findLayoutScript(astroDir, 'webmcp.');
    expect(layoutWebMcp).toBeTruthy();

    const source = readFileSync(join(astroDir, layoutWebMcp!), 'utf8');
    expect(source).toMatch(/import\([^)]*webmcp/);
    expect(source).not.toMatch(/^import\{[^}]*\}from"\.\/webmcp/);
  });

  it('built /featured has no client:load islands', () => {
    const featuredHtml = join(process.cwd(), 'dist/client/featured/index.html');
    if (!existsSync(featuredHtml)) {
      if (assertBuild) {
        throw new Error(`Expected ${featuredHtml}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(featuredHtml, 'utf8');
    expect(html).not.toMatch(/client="load"/);
    expect(html).toMatch(/FeaturedSpeakingPreviewPanel[^>]*client="idle"/);
  });
});
