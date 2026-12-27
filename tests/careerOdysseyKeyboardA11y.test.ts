import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const canvasSource = readFileSync(
  join(process.cwd(), 'src/components/career-odyssey/CareerCanvas.tsx'),
  'utf8',
);
const odysseyCss = readFileSync(
  join(process.cwd(), 'src/styles/modules/career-odyssey.css'),
  'utf8',
);

describe('/career-odyssey pan region keyboard (PCD-371)', () => {
  it('exposes the horizontal scroll canvas in the tab order with a region label', () => {
    expect(canvasSource).toMatch(/tabIndex=\{0\}/);
    expect(canvasSource).toContain('role="region"');
    expect(canvasSource).toContain('co-milestones-heading');
  });

  it('shows a focus ring on the scroll region and clears the nav safe area on the canvas', () => {
    expect(odysseyCss).toMatch(/\.career-odyssey-container:focus-visible/);
    expect(odysseyCss).toMatch(/var\(--focus-ring\)/);
    expect(odysseyCss).toMatch(
      /\.co-year-marker[\s\S]*top:\s*calc\(var\(--nav-height\) \+ var\(--nav-offset-top\)/,
    );
  });
});