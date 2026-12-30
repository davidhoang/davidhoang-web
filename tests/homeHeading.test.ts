import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CardStackHeroLazy from '../src/components/CardStackHeroLazy';
import { CardCopy } from '../src/components/hero/CardFace';
import { cards, heroCardSources, presentHeroCard } from '../src/components/hero/types';

const pageTitle = 'David Hoang — Designer, Investor & Builder';

describe('homepage heading', () => {
  it('server-renders the visible headline and investing link before hydration', () => {
    const page = readFileSync('src/pages/index.astro', 'utf8');
    const preview = renderToStaticMarkup(createElement(CardStackHeroLazy));

    expect(page).toContain(`const pageTitle = '${pageTitle}';`);
    expect(page).toContain('<h1 class="sr-only">{pageTitle}</h1>');
    expect(page).not.toMatch(/<h1(?![^>]*sr-only)/);
    expect(preview).toContain('<h2 class="hero-title">');
    expect(preview).toContain('David Hoang is a');
    expect(preview).toContain('href="/investing"');
    expect(preview).not.toContain('opacity:0');
    expect(preview).not.toContain('Loading hero section');
    expect(preview).not.toContain('<h1');
  });

  it('paints the front card with its live copy and crop before the deal', () => {
    const preview = renderToStaticMarkup(createElement(CardStackHeroLazy, { cards }));
    expect(preview).toContain('class="card-hero-image-wrap"');
    expect(preview).toContain(`<a href="${cards[0].link}" target="_blank" rel="noopener noreferrer"`);
    expect(preview).not.toContain('card-stack-hero-skeleton__cards" aria-hidden="true"');
    expect(preview).toContain(`src="${cards[0].heroImage}"`);
    expect(preview).toContain(`card-presentation--${cards[0].variant}`);
    expect(preview).toContain(`class="card-title">${cards[0].title}</h2>`);
    expect(preview.match(/<img /g)).toHaveLength(1);
    expect(preview).not.toContain('<video');
  });

  it('keeps the illustrated newsletter masthead first in each daily presentation', () => {
    const source = heroCardSources.find((card) => card.id === 'poc')!;
    expect(existsSync(`src/assets${source.heroImage}`)).toBe(true);
    for (const presentation of [
      { variant: 'brief' },
      { variant: 'feature' },
      { variant: 'spotlight', usePersonalContext: true },
    ] as const) {
      const card = presentHeroCard(source, presentation);
      const copy = renderToStaticMarkup(createElement(CardCopy, { card }));
      const text = copy.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      expect(text).toMatch(/^Newsletter Proof of Concept/);
    }
  });
});
