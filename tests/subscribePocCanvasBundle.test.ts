import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('Subscribe PoC canvas bundle (poteto-mode perf)', () => {
  it('defers infinite-grid via LCP wait + idle import, not a static island import', () => {
    const source = readFileSync(
      join(process.cwd(), 'src/components/subscribe/ProofOfConceptIssueCanvas.tsx'),
      'utf8',
    );
    expect(source).toMatch(/afterLcpOrTimeout/);
    expect(source).toMatch(/scheduleIdleWork/);
    expect(source).toMatch(/import\('@\/components\/infinite-grid'\)/);
    expect(source).not.toMatch(
      /import\s*\{[^}]*LiquidGlassInfiniteGrid[^}]*\}\s*from\s*'@\/components\/infinite-grid'/,
    );
    expect(source).not.toMatch(/\blazy\s*\(/);
  });

  it('uses one client island for canvas + keyboard list on /subscribe', () => {
    const page = readFileSync(join(process.cwd(), 'src/pages/subscribe.astro'), 'utf8');
    expect(page).toMatch(/ProofOfConceptSubscribeCanvas client:visible/);
    expect(page).not.toMatch(/ProofOfConceptIssueLinkList client:/);
    expect((page.match(/client:visible/g) ?? []).length).toBe(1);
  });

  it('built /subscribe serializes cover URLs once per archived issue (not per island)', () => {
    const htmlPath = join(process.cwd(), 'dist/client/subscribe/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    const archive = JSON.parse(
      readFileSync(join(process.cwd(), 'src/data/proof-of-concept-issues.json'), 'utf8'),
    ) as { count: number };
    const resizedHints = html.match(/w_600,c_limit/g) ?? [];
    expect(resizedHints.length).toBeLessThanOrEqual(archive.count + 4);
    expect(html.length).toBeLessThan(400_000);
  });
});