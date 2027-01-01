import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CANONICAL_SITE,
  PERSON_ID,
  WEBSITE_ID,
  buildBreadcrumbListJsonLd,
  buildNowPageJsonLd,
  buildPublicationJsonLd,
  buildWebPageJsonLd,
  NOW_LAST_UPDATED,
} from '../src/utils/structuredData';

const webPages = [
  {
    path: 'src/pages/investing.astro',
    slug: 'investing',
    name: 'Investing',
    description:
      'Angel investor in design, AI, and creative tools — Visual Electric, Sublime, Galileo AI, and others.',
  },
  {
    path: 'src/pages/newsletter.astro',
    slug: 'newsletter',
    name: 'Proof of Concept: a weekly newsletter on design, AI, and building products',
    description:
      'Proof of Concept is David Hoang’s weekly newsletter on design, AI, and building products — for designers, product builders, and leaders. Free every Sunday.',
  },
  {
    path: 'src/pages/now.astro',
    slug: 'now',
    name: 'Now',
    description:
      'What David Hoang is focused on now — AI at Atlassian, Proof of Concept, agent experience, angel investing, and life in Palm Springs, San Francisco, and Sydney.',
    nowPage: true,
  },
] as const;

describe('investing / subscribe / now / about structured data wiring', () => {
  it('connects the newsletter page and the external newsletter in both directions', () => {
    const url = 'https://www.proofofconcept.pub';
    const publication = buildPublicationJsonLd(url, 'Sunday newsletter');
    const page = buildWebPageJsonLd({
      name: 'Proof of Concept',
      description: publication.description,
      canonicalUrl: `${CANONICAL_SITE}/newsletter`,
      mainEntityId: publication['@id'],
    });
    expect(publication['@type']).toBe('Periodical');
    expect(publication.author).toEqual({ '@id': PERSON_ID });
    expect(publication.mainEntityOfPage).toEqual({ '@id': page['@id'] });
    expect(page.mainEntity).toEqual({ '@id': `${url}/#publication` });
  });

  for (const entry of webPages) {
    const { path, slug, name, description } = entry;
    const source = readFileSync(join(process.cwd(), path), 'utf8');
    const nowPage = 'nowPage' in entry && entry.nowPage;

    describe(`/${slug}`, () => {
      it('emits page-scoped JSON-LD and BreadcrumbList in head slot', () => {
        if (nowPage) {
          expect(source).toMatch(/buildNowPageJsonLd/);
        } else {
          expect(source).toMatch(/buildWebPageJsonLd/);
        }
        expect(source).toMatch(/buildBreadcrumbListJsonLd/);
        expect(source).toMatch(/slot="head"/);
        expect(source).toMatch(/type="application\/ld\+json"/);
        expect(source).toContain(description);
      });

      it('uses a generated OG card instead of the stock header WebP', () => {
        if (slug !== 'newsletter') return;
        expect(source).toMatch(/buildOgImageUrl/);
        expect(source).not.toContain("ogImage = '/images/header-images/img-header-subscribe.webp'");
      });

      it('builds breadcrumb items on canonical URLs', () => {
        const canonicalUrl = `${CANONICAL_SITE}/${slug}`;
        if (nowPage) {
          const page = buildNowPageJsonLd({
            description,
            dateModified: NOW_LAST_UPDATED,
            canonicalUrl,
          });
          expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
          expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
          expect(page.author).toEqual({ '@id': PERSON_ID });
        } else {
          const page = buildWebPageJsonLd({
            name,
            description,
            canonicalUrl,
          });
          expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
          expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
          expect(page.author).toEqual({ '@id': PERSON_ID });
        }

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

  describe('/about', () => {
    const source = readFileSync(join(process.cwd(), 'src/pages/about.astro'), 'utf8');

    it('emits ProfilePage and BreadcrumbList JSON-LD in head slot', () => {
      expect(source).toMatch(/buildProfilePageJsonLd/);
      expect(source).toMatch(/buildBreadcrumbListJsonLd/);
      expect(source).toMatch(/slot="head"/);
      expect(source).toMatch(/type="application\/ld\+json"/);
      expect(source).toContain('siteBioMetaFirstPerson');
    });

    it('builds Home → About breadcrumb on the canonical URL', () => {
      const canonicalUrl = `${CANONICAL_SITE}/about`;
      const crumbs = buildBreadcrumbListJsonLd([
        { name: 'Home', item: CANONICAL_SITE },
        { name: 'About', item: canonicalUrl },
      ]);
      const items = crumbs.itemListElement as Array<{ item: string }>;
      expect(items).toHaveLength(2);
      expect(items[1].item).toBe(canonicalUrl);
    });
  });
});
