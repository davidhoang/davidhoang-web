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

const careerOdysseyPage = readFileSync(join(process.cwd(), 'src/pages/career-odyssey.astro'), 'utf8');

const pageDescription =
  'Sail a seven-island career archipelago, from early design work and founding a studio to leading teams at One Medical, Webflow, Replit, and Atlassian.';

describe('/career-odyssey structured data wiring', () => {
  it('emits page-scoped WebPage and BreadcrumbList JSON-LD in head slot', () => {
    expect(careerOdysseyPage).toMatch(/buildWebPageJsonLd/);
    expect(careerOdysseyPage).toMatch(/buildBreadcrumbListJsonLd/);
    expect(careerOdysseyPage).toMatch(/slot="head"/);
    expect(careerOdysseyPage).toMatch(/type="application\/ld\+json"/);
    expect(careerOdysseyPage).toContain('mainEntityId: PERSON_ID');
    expect(careerOdysseyPage).toContain(pageDescription);
  });

  it('builds graph nodes linked to the site WebSite and Person entities', () => {
    const canonicalUrl = `${CANONICAL_SITE}/career-odyssey`;
    const page = buildWebPageJsonLd({
      name: 'Career Odyssey',
      description: pageDescription,
      canonicalUrl,
      mainEntityId: PERSON_ID,
    });
    expect(page['@id']).toBe(`${canonicalUrl}#webpage`);
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.author).toEqual({ '@id': PERSON_ID });
    expect(page.mainEntity).toEqual({ '@id': PERSON_ID });

    const crumbs = buildBreadcrumbListJsonLd([
      { name: 'Home', item: CANONICAL_SITE },
      { name: 'Career Odyssey', item: canonicalUrl },
    ]);
    const items = crumbs.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(2);
    expect(items[1].item).toBe(canonicalUrl);
  });
});
