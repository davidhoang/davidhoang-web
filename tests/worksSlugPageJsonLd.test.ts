import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { workCaseStudies } from '../src/data/workCaseStudies';
import {
  CANONICAL_SITE,
  PERSON_ID,
  WEBSITE_ID,
  absoluteUrl,
  buildBreadcrumbListJsonLd,
  buildWebPageJsonLd,
} from '../src/utils/structuredData';

const worksSlugPage = readFileSync(
  join(process.cwd(), 'src/pages/works/[slug].astro'),
  'utf8',
);

const sampleStudy = workCaseStudies[0];

describe('/works/[slug] structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(worksSlugPage).toMatch(/buildWebPageJsonLd/);
    expect(worksSlugPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(worksSlugPage).toMatch(/slot="head"/);
    expect(worksSlugPage).toMatch(/type="application\/ld\+json"/);
    expect(worksSlugPage).toMatch(/absoluteUrl/);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = absoluteUrl(`/works/${sampleStudy.slug}`);
    const page = buildWebPageJsonLd({
      name: sampleStudy.title,
      description: sampleStudy.description,
      canonicalUrl,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.name).toBe(sampleStudy.title);
    expect(page.description).toBe(sampleStudy.description);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Works', item: absoluteUrl('/works') },
      { name: sampleStudy.title, item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ position: 1, name: 'Home', item: CANONICAL_SITE });
    expect(items[1].item).toBe(absoluteUrl('/works'));
    expect(items[2]).toMatchObject({ position: 3, name: sampleStudy.title, item: canonicalUrl });
  });

  it('covers every published case study slug with a stable canonical URL', () => {
    for (const study of workCaseStudies) {
      const canonicalUrl = absoluteUrl(`/works/${study.slug}`);
      expect(canonicalUrl).toBe(`${CANONICAL_SITE}/works/${study.slug}`);
    }
  });
});