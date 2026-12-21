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

const designResourcesPage = readFileSync(
  join(process.cwd(), 'src/pages/design-resources.astro'),
  'utf8',
);

const pageDescription =
  'A curated collection of design tools, references, and resources I use and recommend.';

describe('/design-resources structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(designResourcesPage).toMatch(/buildWebPageJsonLd/);
    expect(designResourcesPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(designResourcesPage).toMatch(/slot="head"/);
    expect(designResourcesPage).toMatch(/type="application\/ld\+json"/);
    expect(designResourcesPage).toContain(pageDescription);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = `${CANONICAL_SITE}/design-resources`;
    const page = buildWebPageJsonLd({
      name: 'Design Resources',
      description: pageDescription,
      canonicalUrl,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Design Resources', item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(2);
    expect(items[0].name).toBe('Home');
    expect(items[0].item).toBe(CANONICAL_SITE);
    expect(items[1].name).toBe('Design Resources');
    expect(items[1].item).toBe(canonicalUrl);
  });
});