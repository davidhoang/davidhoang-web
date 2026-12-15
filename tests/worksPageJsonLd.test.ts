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

const worksPage = readFileSync(join(process.cwd(), 'src/pages/works.astro'), 'utf8');

const pageDescription = 'Selected work — career chapters, talks, launches, and side projects.';

describe('/works structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(worksPage).toMatch(/buildWebPageJsonLd/);
    expect(worksPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(worksPage).toMatch(/slot="head"/);
    expect(worksPage).toMatch(/type="application\/ld\+json"/);
    expect(worksPage).toContain(pageDescription);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = `${CANONICAL_SITE}/works`;
    const page = buildWebPageJsonLd({
      name: 'Works',
      description: pageDescription,
      canonicalUrl,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Works', item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(2);
    expect(items[1].item).toBe(canonicalUrl);
  });
});