import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CareerCanvas from '../src/components/career-odyssey/CareerCanvas';
import careerData from '../src/data/career-odyssey.json';

describe('First passage', () => {
  it('exposes just two labeled destinations in the opt-in sea view', () => {
    const view = renderToStaticMarkup(createElement(CareerCanvas, { careerData, prototype: true }));
    expect(view.match(/aria-label="Sail to /g)).toHaveLength(2);
    expect(view).toContain('class="career-odyssey-wrapper is-map-view co-passage"');
    expect(view).toContain('aria-label="Switch to boat view"');
    expect(view).toContain('Sail to ExactTarget');
    expect(view).toContain('Sail to Xhatch');
    expect(view).toContain('href="/career-odyssey"');
    expect(view).not.toContain('Sail to Black Pixel');
  });

  it('keeps all seven stops and excludes Godot by default', () => {
    const view = renderToStaticMarkup(createElement(CareerCanvas, { careerData }));
    expect(view.match(/aria-label="Sail to /g)).toHaveLength(7);
    expect(view).not.toContain('odyssey-godot');
    expect(view).not.toContain('co-passage');
  });
});
