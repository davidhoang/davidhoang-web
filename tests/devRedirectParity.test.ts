import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  loadVercelRedirectRoutes,
  matchVercelRedirect,
} from '../scripts/lib/vercel-json-redirects.mjs';

const ROOT = process.cwd();

describe('vercel.json redirect matcher (dev/preview parity)', () => {
  const routes = loadVercelRedirectRoutes();
  const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));

  it('compiles the same number of rules as vercel.json redirects', () => {
    expect(routes.length).toBe(vercel.redirects.length);
  });

  it.each([
    ['/bio', '/bio.md'],
    ['/about.md', '/bio.md'],
    ['/design', '/design.md'],
    ['/rss', '/rss.xml'],
    ['/feed', '/rss.xml'],
    ['/sitemap.xml', '/sitemap-index.xml'],
    ['/blog', '/writing'],
    ['/speaking', '/featured'],
    ['/agent.json', '/.well-known/agent.json'],
    ['/llms', '/llms.txt'],
    ['/llms.md', '/llms.txt'],
    ['/llms.txt.md', '/llms.txt'],
    ['/search-index', '/search-index.json'],
    ['/rss/tag/design', '/rss/tag/design.xml'],
    ['/writing/mvc-is-decoupling.md', '/notes/mvc-is-decoupling.md'],
    ['/writing/dynamic-interfaces.md', '/notes/dynamic-interfaces.md'],
    ['/subscribe', '/newsletter'],
    ['/subscribe/', '/newsletter'],
  ] as const)('matches %s → %s with 301', (source, destination) => {
    const hit = matchVercelRedirect(source, routes);
    expect(hit).toEqual({ status: 301, location: destination });
  });

  it('does not redirect canonical tag feed URLs that already end in .xml', () => {
    const hit = matchVercelRedirect('/rss/tag/design.xml', routes);
    expect(hit).toBeNull();
  });
});