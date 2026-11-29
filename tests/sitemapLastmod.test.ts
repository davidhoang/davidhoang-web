import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { absoluteUrl } from '../src/utils/structuredData';
import {
  getSitemapLastmodMap,
  resolveRouteSourceFiles,
  resolveSitemapLastmod,
} from '../src/utils/sitemapLastmod';

describe('sitemapLastmod', () => {
  it('maps writing and notes URLs from frontmatter', () => {
    const map = getSitemapLastmodMap();
    expect(map.has(absoluteUrl('/writing/optimizing-for-agents'))).toBe(true);
    expect(map.has(absoluteUrl('/notes/design-systems-thinking'))).toBe(true);
  });

  it('prefers updatedDate over pubDate for notes', () => {
    const lastmod = resolveSitemapLastmod(absoluteUrl('/notes/design-systems-thinking'));
    expect(lastmod?.toISOString().slice(0, 10)).toBe('2025-01-02');
  });

  it('sets index freshness from the newest child entry', () => {
    const map = getSitemapLastmodMap();
    const writingDates = [...map.entries()]
      .filter(([url]) => url.startsWith(`${absoluteUrl('/writing')}/`))
      .map(([, date]) => date.getTime());
    const writingIndex = resolveSitemapLastmod(absoluteUrl('/writing'));
    expect(writingIndex?.getTime()).toBe(Math.max(...writingDates));
  });

  it('aligns /now with structured data constant', () => {
    expect(resolveSitemapLastmod(absoluteUrl('/now'))?.toISOString().slice(0, 10)).toBe('2026-10-09');
  });

  it('resolves static page sources to real page files', () => {
    expect(resolveRouteSourceFiles('/about')).toEqual(['src/pages/about.astro']);
    expect(resolveRouteSourceFiles('/works/atlassian-ai-ecosystem')).toEqual([
      'src/pages/works/[slug].astro',
      'src/data/workCaseStudies.ts',
    ]);
    expect(resolveRouteSourceFiles('/writing/tag/ai')).toEqual([]);
  });

  it('sets git-backed lastmod for static hubs when source files exist', () => {
    const aboutFile = join(process.cwd(), 'src/pages/about.astro');
    if (!existsSync(join(process.cwd(), '.git')) || !existsSync(aboutFile)) return;

    const lastmod = resolveSitemapLastmod(absoluteUrl('/about'));
    expect(lastmod).toBeInstanceOf(Date);
    expect(Number.isNaN(lastmod!.getTime())).toBe(false);
  });

  it('sets tag index freshness from the newest tagged post', () => {
    const tagLastmod = resolveSitemapLastmod(absoluteUrl('/writing/tag/ai'));
    const map = getSitemapLastmodMap();
    const taggedPostDates = [...map.entries()]
      .filter(([url]) => url.startsWith(`${absoluteUrl('/writing')}/`))
      .map(([, date]) => date);
    expect(tagLastmod).toBeDefined();
    expect(tagLastmod!.getTime()).toBeLessThanOrEqual(Math.max(...taggedPostDates.map((d) => d.getTime())));
  });
});
