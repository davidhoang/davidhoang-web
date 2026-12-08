import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('subscribe PoC canvas keyboard fallback', () => {
  it('exposes issue links without removing them from the tab order', () => {
    const source = readFileSync(
      join(process.cwd(), 'src/components/subscribe/ProofOfConceptIssueCanvas.tsx'),
      'utf8',
    );
    expect(source).toContain('poc-canvas-issue-details');
    expect(source).not.toMatch(/poc-canvas-issue-links[\s\S]*tabIndex=\{-1\}/);
  });
});