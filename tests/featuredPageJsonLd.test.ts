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

const featuredPage = readFileSync(join(process.cwd(), 'src/pages/featured.astro'), 'utf8');

const pageDescription =
  'A collection of conference talks, podcasts, and interviews. Speaking engagements at Config, Hatch Conference, UX Cambridge, and more.';

describe('/featured structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(featuredPage).toMatch(/buildWebPageJsonLd/);
    expect(featuredPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(featuredPage).toMatch(/slot="head"/);
    expect(featuredPage).toMatch(/type="application\/ld\+json"/);
    expect(featuredPage).toContain(pageDescription);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = `${CANONICAL_SITE}/featured`;
    const page = buildWebPageJsonLd({
      name: 'Featured',
      description: pageDescription,
      canonicalUrl,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Featured', item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(2);
    expect(items[1].item).toBe(canonicalUrl);
  });
});