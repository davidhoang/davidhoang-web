import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { siteBioMetaThirdPerson } from '../src/data/siteCopy';
import {
  CANONICAL_SITE,
  PERSON_ID,
  SITE_LANGUAGE,
  WEBSITE_ID,
  buildWebPageJsonLd,
} from '../src/utils/structuredData';

const HOME_TITLE = 'David Hoang — Designer, Investor & Builder';

describe('Homepage JSON-LD', () => {
  it('models the homepage as a WebPage whose main entity is the site Person', () => {
    const json = buildWebPageJsonLd({
      name: HOME_TITLE,
      description: siteBioMetaThirdPerson,
      canonicalUrl: CANONICAL_SITE,
      mainEntityId: PERSON_ID,
    });

    expect(json['@type']).toBe('WebPage');
    expect(json['@id']).toBe(`${CANONICAL_SITE}#webpage`);
    expect(json.url).toBe(CANONICAL_SITE);
    expect(json.name).toBe(HOME_TITLE);
    expect(json.description).toBe(siteBioMetaThirdPerson);
    expect(json.inLanguage).toBe(SITE_LANGUAGE);
    expect(json.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(json.mainEntity).toEqual({ '@id': PERSON_ID });
  });

  it('emits homepage WebPage JSON-LD in built HTML when dist/ exists', () => {
    const indexPath = join(process.cwd(), 'dist/client/index.html');
    if (!existsSync(indexPath)) {
      return;
    }

    const html = readFileSync(indexPath, 'utf8');
    const blocks = [
      ...html.matchAll(
        /<script[^>]*type="application\/ld\+json"[^>]*>([^<]+)<\/script>/g,
      ),
    ].map((match) => JSON.parse(match[1]));

    const homePage = blocks.find(
      (block) =>
        block['@type'] === 'WebPage' &&
        block['@id'] === `${CANONICAL_SITE}#webpage`,
    );

    expect(homePage).toBeDefined();
    expect(homePage?.mainEntity).toEqual({ '@id': PERSON_ID });
    expect(homePage?.description).toBe(siteBioMetaThirdPerson);
  });
});