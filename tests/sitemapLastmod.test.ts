import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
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

  it('never lets PoC syncedAt downgrade /newsletter git-backed lastmod', () => {
    const lastmod = resolveSitemapLastmod(absoluteUrl('/newsletter'));
    expect(lastmod).toBeDefined();
    const { syncedAt } = JSON.parse(
      readFileSync(join(process.cwd(), 'src/data/proof-of-concept-issues.json'), 'utf8'),
    ) as { syncedAt: string };
    expect(lastmod!.getTime()).toBeGreaterThanOrEqual(new Date(syncedAt).getTime());
  });

  it('resolves static page sources to real page files', () => {
    expect(resolveRouteSourceFiles('/about')).toContain('src/content/bio.md');
    expect(resolveRouteSourceFiles('/works')).toContain('src/data/projects.ts');
    expect(resolveRouteSourceFiles('/work')).toContain('src/data/works.ts');
    expect(resolveRouteSourceFiles('/blogroll')).toContain('src/data/blogroll.ts');
    expect(resolveRouteSourceFiles('/featured')).toContain('src/data/featuredMedia.ts');
    expect(resolveRouteSourceFiles('/garage-studio')).toEqual([
      'src/pages/garage-studio.astro',
      'src/content/garage-studio.md',
    ]);
    expect(resolveRouteSourceFiles('/career-odyssey')).toContain('src/data/career-odyssey.json');
    expect(resolveRouteSourceFiles('/works/atlassian-ai-ecosystem')).toEqual([
      'src/pages/works/[slug].astro',
      'src/data/workCaseStudies.ts',
    ]);
    expect(resolveRouteSourceFiles('/writing/tag/ai')).toEqual([]);
  });

  it('uses literal template and content history in full clones and omits Git dates in shallow clones', async () => {
    const root = mkdtempSync(join(tmpdir(), 'sitemap-lastmod-'));
    const full = join(root, 'full');
    const shallow = join(root, 'shallow');
    mkdirSync(full);

    const git = (cwd: string, args: string[], date?: string) => execFileSync('git', args, {
      cwd,
      stdio: 'pipe',
      env: date ? { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : process.env,
    });
    const write = (path: string, content = '') => {
      const file = join(full, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    };
    const commit = (day: number) => {
      git(full, ['add', '.']);
      git(full, ['-c', 'user.name=Test', '-c', 'user.email=test@example.com',
        'commit', '-m', `Change ${day}`], `2025-01-0${day}T00:00:00Z`);
    };
    const readLastmods = async (cwd: string) => {
      vi.resetModules();
      const { getSitemapLastmodMap } = await import('../src/utils/sitemapLastmod');
      const cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(cwd);
      try {
        return getSitemapLastmodMap();
      } finally {
        cwdSpy.mockRestore();
      }
    };

    try {
      git(full, ['init']);
      mkdirSync(join(full, 'src/content/notes'), { recursive: true });
      write('src/content/writing/post.md', '---\npubDate: 2024-01-01\ntags: [ai]\n---\n');
      write('src/pages/about.astro');
      write('src/content/bio.md');
      write('src/data/siteCopy.ts');
      write('src/pages/works.astro');
      write('src/data/works.ts');
      write('src/data/projects.ts');
      write('src/pages/works/[slug].astro');
      write('src/data/workCaseStudies.ts');
      commit(1);
      write('src/pages/works/[slug].astro', 'Updated template');
      commit(2);
      write('src/content/bio.md', 'Updated bio');
      write('src/data/projects.ts', 'Updated projects');
      commit(3);
      write('src/pages/works/s.astro', 'A newer path that matches the nonliteral pathspec');
      commit(4);
      git(root, ['clone', '--depth=1', '--no-local', full, shallow]);
      mkdirSync(join(shallow, 'src/content/notes'), { recursive: true });

      const fullMap = await readLastmods(full);
      expect(fullMap.get(absoluteUrl('/works/atlassian-ai-ecosystem'))?.toISOString())
        .toBe('2025-01-02T00:00:00.000Z');
      expect(fullMap.get(absoluteUrl('/about'))?.toISOString()).toBe('2025-01-03T00:00:00.000Z');
      expect(fullMap.get(absoluteUrl('/works'))?.toISOString()).toBe('2025-01-03T00:00:00.000Z');

      write('src/data/projects.ts', 'Uncommitted content');
      const dirtyMap = await readLastmods(full);
      expect(dirtyMap.has(absoluteUrl('/works'))).toBe(false);
      expect(dirtyMap.get(absoluteUrl('/about'))?.toISOString()).toBe('2025-01-03T00:00:00.000Z');

      const shallowMap = await readLastmods(shallow);
      expect(shallowMap.has(absoluteUrl('/about'))).toBe(false);
      expect(shallowMap.has(absoluteUrl('/works'))).toBe(false);
      expect(shallowMap.has(absoluteUrl('/works/atlassian-ai-ecosystem'))).toBe(false);
      expect(shallowMap.get(absoluteUrl('/writing/post'))?.toISOString())
        .toBe('2024-01-01T00:00:00.000Z');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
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
