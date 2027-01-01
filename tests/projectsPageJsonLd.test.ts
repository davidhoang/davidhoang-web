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

const projectsPage = readFileSync(
  join(process.cwd(), 'src/pages/projects.astro'),
  'utf8',
);

const pageDescription =
  'Ongoing projects David Hoang is exploring across design recruiting, independent publishing, and his garage studio.';

describe('/projects structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(projectsPage).toMatch(/buildWebPageJsonLd/);
    expect(projectsPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(projectsPage).toMatch(/slot="head"/);
    expect(projectsPage).toMatch(/type="application\/ld\+json"/);
    expect(projectsPage).toContain(pageDescription);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = `${CANONICAL_SITE}/projects`;
    const page = buildWebPageJsonLd({
      name: 'Projects',
      description: pageDescription,
      canonicalUrl,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Projects', item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(2);
    expect(items[1].item).toBe(canonicalUrl);
  });
});
