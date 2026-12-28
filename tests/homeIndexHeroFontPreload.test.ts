import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import dailyThemes from '../src/data/daily-themes.json';
import { homeIndexHeroBodyPreloadPath } from '../src/utils/font-preload';
import { latinWoff2ForThemeFont } from '../src/utils/theme-daily-google-preload';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

/** Keep in sync with SELF_HOSTED_LEGACY in MainLayout.astro */
const SELF_HOSTED_LEGACY = new Set([
  'Inter',
  'Space Grotesk',
  'Cormorant Garamond',
  'Source Serif 4',
]);

function todayThemeFromArchive() {
  const currentDate = dailyThemes.currentDate;
  return dailyThemes.themes.find((t) => t.date === currentDate) ?? dailyThemes.themes[0];
}

function vendoredGoogleFontNames(): string[] {
  return JSON.parse(
    readFileSync(join(process.cwd(), 'src/data/theme-daily-google-font-names.json'), 'utf8'),
  );
}

describe('/ index hero font preload (poteto-mode PCD-353)', () => {
  it('preloads vendored today-theme body latin for the hero when theme preloads are skipped', () => {
    const htmlPath = join(process.cwd(), 'dist/client/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    const theme = todayThemeFromArchive();
    const bodyName = theme?.fonts?.body?.name;
    const vendored = new Set(vendoredGoogleFontNames());

    if (!bodyName || SELF_HOSTED_LEGACY.has(bodyName) || !vendored.has(bodyName)) {
      // MainLayout only adds homeHeroBodyPreloadPath for vendored Google body latin.
      expect(html).not.toMatch(/fonts\.googleapis\.com\/css2/);
      return;
    }

    const latinPaths = latinWoff2ForThemeFont(bodyName, 'body', theme.typography);
    const expectedPreload = homeIndexHeroBodyPreloadPath(
      bodyName,
      latinPaths,
      theme.typography,
    );
    expect(expectedPreload, 'vendored body should resolve a latin preload path').toBeTruthy();

    const woff2File = expectedPreload!.split('/').pop()!;
    expect(html).toMatch(
      new RegExp(`rel="preload"[^>]*href="/fonts/daily-theme/${woff2File.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`),
    );
    const familyQuery = encodeURIComponent(bodyName).replace(/%20/g, '\\+');
    expect(html).not.toMatch(
      new RegExp(`fonts\\.googleapis\\.com\\/css2\\?family=${familyQuery}`),
    );
    expect(html).toMatch(new RegExp(woff2File));
  });

  it('client theme bundle includes Karla when vendored in theme-daily-google-font-names', () => {
    const bundlePath = join(process.cwd(), 'public/daily-theme-google-fonts.css');
    const names = JSON.parse(
      readFileSync(join(process.cwd(), 'src/data/theme-daily-google-font-names.json'), 'utf8'),
    );
    if (!names.includes('Karla')) return;
    const bundle = readFileSync(bundlePath, 'utf8');
    expect(bundle).toMatch(/font-family: 'Karla'/);
    expect(bundle).toMatch(/qkB9XvYC6trAT55ZBi1ueQVIjQTD-JrIH2G7nytkHRyQ8p4wUje6bg\.woff2/);
  });
});