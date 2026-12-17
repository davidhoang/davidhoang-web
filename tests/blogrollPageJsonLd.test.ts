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

const blogrollPage = readFileSync(join(process.cwd(), 'src/pages/blogroll.astro'), 'utf8');

const pageDescription =
  'A blogroll of sites I read — the old WordPress habit of listing the people whose work I keep coming back to.';

describe('/blogroll structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(blogrollPage).toMatch(/buildWebPageJsonLd/);
    expect(blogrollPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(blogrollPage).toMatch(/slot="head"/);
    expect(blogrollPage).toMatch(/type="application\/ld\+json"/);
    expect(blogrollPage).toContain(pageDescription);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = `${CANONICAL_SITE}/blogroll`;
    const page = buildWebPageJsonLd({
      name: 'Blogroll',
      description: pageDescription,
      canonicalUrl,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Blogroll', item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(2);
    expect(items[1].item).toBe(canonicalUrl);
  });
});