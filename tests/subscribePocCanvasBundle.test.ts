import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
});