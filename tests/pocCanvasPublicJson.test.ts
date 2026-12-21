import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  mapProofOfConceptIssuesForCanvas,
  writePocCanvasPublicJson,
} from '../scripts/write-poc-canvas-public-json.mjs';
import {
  getProofOfConceptIssuesArchive,
  mapProofOfConceptIssuesForCanvas as mapTs,
} from '../src/utils/proofOfConceptIssues';

describe('PoC canvas public JSON', () => {
  it('matches TypeScript canvas mapper for archive issues', () => {
    const archive = getProofOfConceptIssuesArchive();
    const fromScript = mapProofOfConceptIssuesForCanvas(archive);
    const fromTs = mapTs(archive);
    expect(fromScript).toEqual(fromTs);
  });

  it('writes public/data/poc-canvas-issues.json when archive exists', () => {
    const outPath = join(process.cwd(), 'public/data/poc-canvas-issues.json');
    expect(writePocCanvasPublicJson()).toBe(true);
    expect(existsSync(outPath)).toBe(true);
    const issues = JSON.parse(readFileSync(outPath, 'utf8'));
    expect(Array.isArray(issues)).toBe(true);
    expect(issues.length).toBe(getProofOfConceptIssuesArchive().count);
  });
});