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

const advisingPage = readFileSync(join(process.cwd(), 'src/pages/advising.astro'), 'utf8');

const pageDescription =
  'Advising for Heads of Design at growth-stage startups — org scale, executive partnership, and design as strategy.';

describe('/advising structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(advisingPage).toMatch(/buildWebPageJsonLd/);
    expect(advisingPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(advisingPage).toMatch(/slot="head"/);
    expect(advisingPage).toMatch(/type="application\/ld\+json"/);
    expect(advisingPage).toContain(pageDescription);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = `${CANONICAL_SITE}/advising`;
    const page = buildWebPageJsonLd({
      name: 'Advising',
      description: pageDescription,
      canonicalUrl,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Advising', item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(2);
    expect(items[1].item).toBe(canonicalUrl);
  });
});