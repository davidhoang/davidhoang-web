import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('/ index hero font preload (poteto-mode PCD-353)', () => {
  it('preloads vendored today-theme heading latin for the hero when theme preloads are skipped', () => {
    const htmlPath = join(process.cwd(), 'dist/client/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    // 2026-12-26 (Lacquer & Reed): home defers heading preloads for LCP; preloads vendored body Literata.
    const literataLatin = 'or3PQ6P12-iJxAIgLa78DkTtAoDhk0oVpaK3YLanFLHpPf2TbLi4J_HWTA.woff2';
    expect(html).toMatch(
      new RegExp(`rel="preload"[^>]*href="/fonts/daily-theme/${literataLatin}"`),
    );
    expect(html).not.toMatch(/<link[^>]+href="https:\/\/fonts\.googleapis\.com\/css2\?family=Literata/);
    expect(html).toMatch(new RegExp(literataLatin));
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