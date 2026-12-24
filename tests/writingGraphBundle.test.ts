import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('writing graph bundle (poteto-mode perf)', () => {
  it('serves graph JSON from /writing-graph.json instead of inlining in HTML', () => {
    const component = readFileSync(
      join(process.cwd(), 'src/components/WritingGraph.astro'),
      'utf8',
    );
    expect(component).toMatch(/data-graph-url="\/writing-graph\.json"/);
    expect(component).not.toMatch(/define:vars=\{\{\s*graph\s*\}\}/);
    expect(component).toMatch(/addEventListener\(['"]graph:show['"]/);
    expect(component).not.toMatch(/graph:show['"][\s\S]*once:\s*true/);
  });

  it('built /writing omits inlined graph nodes payload', () => {
    const htmlPath = join(process.cwd(), 'dist/client/writing/index.html');
    const graphPath = join(process.cwd(), 'dist/client/writing-graph.json');
    if (!existsSync(htmlPath) || !existsSync(graphPath)) {
      if (assertBuild) {
        throw new Error('Expected build output. Run npm run build first.');
      }
      return;
    }

    const html = readFileSync(htmlPath, 'utf8');
    expect(html).not.toMatch(/"nodes":\[\{"id":"optimizing-for-agents"/);
    const graphJson = readFileSync(graphPath, 'utf8');
    expect(graphJson).toMatch(/"nodes":\[/);
    expect(graphJson.length).toBeGreaterThan(10_000);
  });

  it('keeps /writing HTML under prior inline-graph budget', () => {
    const htmlPath = join(process.cwd(), 'dist/client/writing/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const raw = readFileSync(htmlPath);
    const gzipBytes = gzipSync(raw).length;
    // Baseline with inlined graph (main @ 2026-12-24): 291_823 raw, 42_743 gzip.
    const BASELINE_RAW = 291_823;
    const BASELINE_GZIP = 42_743;
    expect(raw.length).toBeLessThan(BASELINE_RAW - 10_000);
    expect(gzipBytes).toBeLessThan(BASELINE_GZIP - 1_000);
  });
});