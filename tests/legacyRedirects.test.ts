import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const LEGACY_REDIRECTS = [
  { source: '/experiments', destination: '/projects' },
  { source: '/rss/notes', destination: '/rss/notes.xml' },
  { source: '/rss/writing', destination: '/rss/writing.xml' },
  {
    source: '/rss/tag/:tag((?!.*\\.xml$)[^/]+)',
    destination: '/rss/tag/:tag.xml',
  },
  { source: '/feed', destination: '/rss.xml' },
  { source: '/feed.xml', destination: '/rss.xml' },
  { source: '/atom.xml', destination: '/rss.xml' },
  { source: '/notes.xml', destination: '/rss/notes.xml' },
  { source: '/notes/rss.xml', destination: '/rss/notes.xml' },
  { source: '/notes/feed.xml', destination: '/rss/notes.xml' },
  { source: '/notes/rss', destination: '/rss/notes.xml' },
  { source: '/notes/feed', destination: '/rss/notes.xml' },
  { source: '/blog', destination: '/writing' },
  { source: '/subscribe', destination: '/newsletter' },
  { source: '/subscribe/', destination: '/newsletter' },
  { source: '/resume', destination: '/cv' },
  { source: '/odyssey', destination: '/career-odyssey' },
  { source: '/home', destination: '/' },
  { source: '/portfolio', destination: '/works' },
  {
    source: '/writing/mvc-is-decoupling',
    destination: '/notes/mvc-is-decoupling',
  },
  {
    source: '/writing/mvc-is-decoupling.md',
    destination: '/notes/mvc-is-decoupling.md',
  },
  {
    source: '/writing/dynamic-interfaces',
    destination: '/notes/dynamic-interfaces',
  },
  {
    source: '/writing/dynamic-interfaces.md',
    destination: '/notes/dynamic-interfaces.md',
  },
  { source: '/writing/tag', destination: '/writing' },
  { source: '/writing/tags', destination: '/writing' },
  {
    source: '/writing/optimizing-a-personal-website-for-ai-agents',
    destination: '/writing/optimizing-for-agents',
  },
  { source: '/about.md', destination: '/bio.md' },
  { source: '/agent.json', destination: '/.well-known/agent.json' },
  { source: '/llms', destination: '/llms.txt' },
  { source: '/llms.md', destination: '/llms.txt' },
  { source: '/llms.txt.md', destination: '/llms.txt' },
  { source: '/search-index', destination: '/search-index.json' },
] as const;

describe('legacy guessable URL paths (vercel.json)', () => {
  const vercel = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8'));

  it.each(LEGACY_REDIRECTS)(
    'redirects $source → $destination with 301',
  ({ source, destination }) => {
    const redirect = vercel.redirects?.find(
        (entry: { source?: string }) => entry.source === source,
    );
    expect(redirect).toMatchObject({
      destination,
      statusCode: 301,
    });
  });
});