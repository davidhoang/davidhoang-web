import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('/ index hero font preload (poteto-mode PCD-353)', () => {
  it('preloads vendored Karla latin for the hero when theme preloads are skipped', () => {
    const htmlPath = join(process.cwd(), 'dist/client/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toMatch(
      /rel="preload"[^>]*href="\/fonts\/daily-theme\/qkB9XvYC6trAT55ZBi1ueQVIjQTD-JrIH2G7nytkHRyQ8p4wUje6bg\.woff2"/,
    );
    expect(html).not.toMatch(/<link[^>]+href="https:\/\/fonts\.googleapis\.com\/css2\?family=Karla/);
    expect(html).toMatch(/qkB9XvYC6trAT55ZBi1ueQVIjQTD-JrIH2G7nytkHRyQ8p4wUje6bg\.woff2/);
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