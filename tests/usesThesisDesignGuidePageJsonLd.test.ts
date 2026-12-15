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

const pages = [
  {
    path: 'src/pages/uses.astro',
    slug: 'uses',
    name: 'Uses',
    description:
      'Tools, hardware, and services David Hoang uses for design leadership, writing, and building davidhoang.com.',
  },
  {
    path: 'src/pages/thesis.astro',
    slug: 'thesis',
    name: 'Thesis',
    description:
      'Convictions on software design, AI-native teams, and human × AI collaboration — with linked essays and notes.',
  },
  {
    path: 'src/pages/design-guide.astro',
    slug: 'design-guide',
    name: 'Design Guide',
    description:
      'Visual reference for theme-responsive design primitives and CSS classes. Toggle the daily theme in the nav to see how components adapt.',
  },
] as const;

describe('uses / thesis / design-guide structured data wiring', () => {
  for (const { path, slug, name, description } of pages) {
    const source = readFileSync(join(process.cwd(), path), 'utf8');

    describe(`/${slug}`, () => {
      it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
        expect(source).toMatch(/buildWebPageJsonLd/);
        expect(source).toMatch(/buildBreadcrumbListJsonLd/);
        expect(source).toMatch(/slot="head"/);
        expect(source).toMatch(/type="application\/ld\+json"/);
        expect(source).toContain(description);
      });

      it('builds graph nodes linked to the site WebSite and Person entities', () => {
        const canonicalUrl = `${CANONICAL_SITE}/${slug}`;
        const page = buildWebPageJsonLd({
          name,
          description,
          canonicalUrl,
        });
        expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
        expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
        expect(page.author).toEqual({ '@id': PERSON_ID });

        const crumbs = buildBreadcrumbListJsonLd([
          { name: 'Home', item: CANONICAL_SITE },
          { name, item: canonicalUrl },
        ]);
        const items = crumbs.itemListElement as Array<{
          position: number;
          name: string;
          item: string;
        }>;
        expect(items).toHaveLength(2);
        expect(items[1].item).toBe(canonicalUrl);
      });
    });
  }
});