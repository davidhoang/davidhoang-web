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

  it('shows a focus ring on the scroll region and shifts canvas content below the nav', () => {
    expect(odysseyCss).toMatch(/\.career-odyssey-container:focus-visible/);
    expect(odysseyCss).toMatch(/var\(--focus-ring\)/);
    expect(odysseyCss).toContain('--co-safe-top');
    expect(odysseyCss).toMatch(/env\(safe-area-inset-top/);
    expect(odysseyCss).toMatch(/\.co-canvas-inner[\s\S]*margin-top:\s*var\(--co-safe-top\)/);
    expect(odysseyCss).not.toMatch(/\.co-canvas-inner[\s\S]*translateY\(var\(--co-safe-top\)\)/);
  });

  it('focuses the pan region when empty canvas is clicked', () => {
    expect(canvasSource).toMatch(/\.focus\(\{\s*preventScroll:\s*true\s*\}\)/);
  });

  it('accounts for canvas layout inset when centering on mount', () => {
    expect(canvasSource).toContain('co-canvas-inner');
    expect(canvasSource).toMatch(/layoutInset/);
    expect(canvasSource).toMatch(/nodeCanvasY \+ layoutInset/);
    expect(canvasSource).toMatch(/getBoundingClientRect\(\)\.top/);
    expect(odysseyCss).toMatch(/\.co-canvas[\s\S]*display:\s*flow-root/);
  });
});