import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CANONICAL_SITE,
  PERSON_ID,
  WEBSITE_ID,
  buildBreadcrumbListJsonLd,
  buildWebPageJsonLd,
} from '../src/utils/structuredData';

const dailyThemesPage = readFileSync(join(process.cwd(), 'src/pages/daily-themes.astro'), 'utf8');

const pageDescription =
  'Explore AI-generated daily themes for davidhoang.com — color palettes, typography, and layouts rendered with json-render.';

describe('/daily-themes structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(dailyThemesPage).toMatch(/buildWebPageJsonLd/);
    expect(dailyThemesPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(dailyThemesPage).toMatch(/slot="head"/);
    expect(dailyThemesPage).toMatch(/type="application\/ld\+json"/);
    expect(dailyThemesPage).toContain(pageDescription);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = `${CANONICAL_SITE}/daily-themes`;
    const page = buildWebPageJsonLd({
      name: 'Daily Themes',
      description: pageDescription,
      canonicalUrl,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Daily Themes', item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(2);
    expect(items[1].item).toBe(canonicalUrl);
  });
});