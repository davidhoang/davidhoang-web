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

const experimentsPage = readFileSync(
  join(process.cwd(), 'src/pages/experiments/index.astro'),
  'utf8',
);

const pageDescription =
  'Live experiments on davidhoang.com — the daily theme generator, typed model output, WebGL scenes, and editorial prototypes.';

describe('/experiments structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(experimentsPage).toMatch(/buildWebPageJsonLd/);
    expect(experimentsPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(experimentsPage).toMatch(/slot="head"/);
    expect(experimentsPage).toMatch(/type="application\/ld\+json"/);
    expect(experimentsPage).toContain(pageDescription);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = `${CANONICAL_SITE}/experiments`;
    const page = buildWebPageJsonLd({
      name: 'Experiments',
      description: pageDescription,
      canonicalUrl,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Experiments', item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(2);
    expect(items[1].item).toBe(canonicalUrl);
  });
});