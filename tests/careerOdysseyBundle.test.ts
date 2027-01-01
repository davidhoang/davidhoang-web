import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const readSource = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

describe('Career Odyssey bundle', () => {
  it('loads the interactive page and 3D scene in separate chunks', () => {
    const page = readSource('src/pages/career-odyssey.astro');
    const wrapper = readSource('src/components/CareerOdysseyWrapper.tsx');
    const canvas = readSource('src/components/career-odyssey/CareerCanvas.tsx');
    const scene = readSource('src/components/career-odyssey/CareerArchipelagoScene.tsx');

    expect(page).toContain('<CareerOdysseyWrapper client:idle');
    expect(wrapper).toMatch(/lazy\(loadCareerCanvas\)/);
    expect(wrapper).toContain('<Suspense fallback=');
    expect(canvas).toMatch(/lazy\(\(\) => import\('\.\/CareerArchipelagoScene'\)\)/);
    expect(canvas).toContain('<Suspense fallback=');
    expect(canvas).not.toMatch(/from ['"]@react-three\/fiber['"]/);
    expect(scene).toMatch(/from ['"]@react-three\/fiber['"]/);
  });

  it('provides readable content when JavaScript or the sea view is unavailable', () => {
    const page = readSource('src/pages/career-odyssey.astro');
    const canvas = readSource('src/components/career-odyssey/CareerCanvas.tsx');

    expect(page).toContain('<noscript>');
    expect(page).toContain('careerData.nodes.map');
    expect(canvas).toContain('The sea view is unavailable. Choose an island to read its story.');
  });
});
