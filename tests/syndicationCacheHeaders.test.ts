import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Matches discovery markdown, search index, and llms.txt in vercel.json */
const SYNDICATION_CACHE_CONTROL =
  'public, max-age=3600, stale-while-revalidate=86400';

type VercelHeadersEntry = {
  source: string;
  headers: Array<{ key: string; value: string }>;
};

function loadVercelHeaderEntry(source: string): VercelHeadersEntry | undefined {
  const vercel = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8')) as {
    headers: VercelHeadersEntry[];
  };
  return vercel.headers.find((entry) => entry.source === source);
}

function cacheControlFor(source: string): string | undefined {
  return loadVercelHeaderEntry(source)?.headers.find((h) => h.key === 'Cache-Control')?.value;
}

describe('syndication Cache-Control (vercel.json)', () => {
  it.each([
    '/rss.xml',
    '/rss/(.*).xml',
    '/sitemap-index.xml',
    '/sitemap-(.*).xml',
  ] as const)('sets cache headers for %s', (source) => {
    expect(cacheControlFor(source)).toBe(SYNDICATION_CACHE_CONTROL);
  });
});

describe('PoC canvas JSON Cache-Control (vercel.json)', () => {
  it('sets cache headers for /data/poc-canvas-issues.json', () => {
    expect(cacheControlFor('/data/poc-canvas-issues.json')).toBe(SYNDICATION_CACHE_CONTROL);
  });
});