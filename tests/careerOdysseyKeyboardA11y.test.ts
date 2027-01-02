import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CareerCanvas from '../src/components/career-odyssey/CareerCanvas';
import type { CareerOdysseyData } from '../src/components/career-odyssey/types';

const careerData = JSON.parse(
  readFileSync(join(process.cwd(), 'src/data/career-odyssey.json'), 'utf8'),
) as CareerOdysseyData;
const markup = renderToStaticMarkup(createElement(CareerCanvas, { careerData }));
const canvasSource = readFileSync(
  join(process.cwd(), 'src/components/career-odyssey/CareerCanvas.tsx'),
  'utf8',
);
const sceneSource = readFileSync(
  join(process.cwd(), 'src/components/career-odyssey/CareerArchipelagoScene.tsx'),
  'utf8',
);
const odysseyCss = readFileSync(
  join(process.cwd(), 'src/styles/modules/career-odyssey.css'),
  'utf8',
);

describe('/career-odyssey navigation accessibility', () => {
  it('renders a focusable, named sea region with keyboard instructions', () => {
    expect(markup).toMatch(/class="co-world" role="region" tabindex="0" aria-labelledby="co-world-heading" aria-describedby="co-world-instructions"/);
    expect(markup).toContain('id="co-world-heading"');
    expect(markup).toContain('id="co-world-instructions"');
    expect(markup).toContain('W, A, S, D or the arrow keys');
    expect(sceneSource).toContain("canvas.tabIndex = 0");
    expect(sceneSource).toContain("canvas.setAttribute('aria-label'");
  });

  it('renders one chart with a numbered, labeled button for every island', () => {
    expect(markup).toContain('<nav class="co-map" aria-label="Choose a career island">');
    expect(markup).not.toContain('co-chapters');
    expect(markup.match(/class="co-map__island(?: is-active)?"/g)).toHaveLength(careerData.nodes.length);
    for (const [index, chapter] of careerData.nodes.entries()) {
      expect(markup).toContain(`aria-label="Sail to ${chapter.label}, ${chapter.dateRange}"`);
      expect(markup).toContain(`>${String(index + 1).padStart(2, '0')}</button>`);
    }
    expect(markup).toContain('aria-current="location"');
    expect(markup).toContain('class="co-map__preview" aria-live="polite"');
    expect(canvasSource).toContain('onMouseEnter={() => setPreviewId(chapter.id)}');
    expect(canvasSource).toContain('onFocus={() => setPreviewId(chapter.id)}');
  });

  it('opens the map with stories closed until the boat reaches an island', () => {
    expect(markup).toContain('class="career-odyssey-wrapper is-map-view"');
    expect(markup).toContain('aria-label="Switch to boat view"');
    expect(markup).not.toContain('class="co-story"');
    expect(markup).not.toContain('co-reopen');
    expect(canvasSource).toContain("(showStory ? ' is-story-open' : '')");
    expect(canvasSource).toContain('onClick={() => chooseIsland(chapter.id)}');
  });

  it('provides labeled touch controls and stops steering when the pointer is released', () => {
    expect(markup).toContain('aria-label="Boat controls"');
    for (const direction of ['left', 'forward', 'backward', 'right']) {
      expect(markup).toContain(`aria-label="Steer ${direction}"`);
    }
    expect(canvasSource).toContain('onPointerDown=');
    expect(canvasSource).toContain('onPointerUp=');
    expect(canvasSource).toContain('onPointerCancel=');
    expect(canvasSource).toContain('onLostPointerCapture=');
    expect(canvasSource).toContain('onBlur=');
    expect(sceneSource).toContain("const isFocused = () => document.activeElement === stage || stage.contains(document.activeElement)");
  });

  it('keeps focus visible and honors reduced motion', () => {
    expect(odysseyCss).toMatch(/\.co-world:focus-visible,[\s\S]*outline:\s*var\(--focus-ring\)/);
    expect(odysseyCss).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(sceneSource).toContain("window.matchMedia('(prefers-reduced-motion: reduce)')");
    expect(sceneSource).toMatch(/if \(autoSailing && reducedMotion\)/);
  });
});
