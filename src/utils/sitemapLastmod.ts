/**
 * Content-backed <lastmod> hints for @astrojs/sitemap serialize().
 * Only emits dates we can justify from frontmatter, hub freshness, or git history — no invented freshness.
 */

import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { workCaseStudies } from '../data/workCaseStudies';
import { discoverableStaticPages } from '../data/navigation';
import { absoluteUrl, NOW_LAST_UPDATED, toIsoDateOnly } from './structuredData';

type ContentEntry = {
  path: string;
  lastmod: Date;
  tags: string[];
};

function parseFrontmatterBlock(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of block.split('\n')) {
    const match = line.match(/^([A-Za-z0-9_]+):\s*(.+)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[match[1]] = value;
  }
  return out;
}

function parseTagsFromFrontmatter(block: string): string[] {
  const match = block.match(/^tags:\s*(\[[^\]]*\])/m);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[1].replace(/'/g, '"')) as unknown;
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : [];
  } catch {
    return [];
  }
}

function parseMarkdownDates(dir: string, file: string): ContentEntry | null {
  const id = basename(file, '.md');
  const raw = readFileSync(join(dir, file), 'utf8');
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fm = parseFrontmatterBlock(match[1]);
  if (fm.draft === 'true') return null;

  const pubRaw = fm.pubDate;
  if (!pubRaw) return null;
  const pubDate = new Date(pubRaw);
  if (Number.isNaN(pubDate.getTime())) return null;

  const updatedRaw = fm.updatedDate;
  const updatedDate = updatedRaw ? new Date(updatedRaw) : undefined;
  const lastmod =
    updatedDate && !Number.isNaN(updatedDate.getTime()) ? updatedDate : pubDate;

  return {
    path: id,
    lastmod,
    tags: parseTagsFromFrontmatter(match[1]),
  };
}

function loadCollectionEntries(collection: 'writing' | 'notes'): ContentEntry[] {
  const pathPrefix = `/${collection}`;
  const dir = join(process.cwd(), 'src/content', collection);
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .map((file) => parseMarkdownDates(dir, file))
    .filter((entry): entry is ContentEntry => entry != null)
    .map((entry) => ({
      path: `${pathPrefix}/${entry.path}`,
      lastmod: entry.lastmod,
      tags: entry.tags,
    }));
}

function maxDate(dates: Date[]): Date | undefined {
  if (!dates.length) return undefined;
  return new Date(Math.max(...dates.map((d) => d.getTime())));
}

function normalizeSitemapUrl(pageUrl: string): string {
  const withoutQuery = pageUrl.split('?')[0].split('#')[0];
  return withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, '') : withoutQuery;
}

const gitFileDateCache = new Map<string, Date | undefined>();

function gitLastCommitDate(relPath: string): Date | undefined {
  if (gitFileDateCache.has(relPath)) return gitFileDateCache.get(relPath);

  let result: Date | undefined;
  const absolutePath = join(process.cwd(), relPath);
  if (!existsSync(absolutePath)) {
    gitFileDateCache.set(relPath, undefined);
    return undefined;
  }

  try {
    const iso = execSync(`git log -1 --format=%cI -- ${JSON.stringify(relPath)}`, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    if (iso) {
      const parsed = new Date(iso);
      if (!Number.isNaN(parsed.getTime())) result = parsed;
    }
  } catch {
    result = undefined;
  }

  gitFileDateCache.set(relPath, result);
  return result;
}

function gitLastmodFromSources(relPaths: string[]): Date | undefined {
  return maxDate(
    relPaths.map(gitLastCommitDate).filter((date): date is Date => date != null),
  );
}

/** Map a public route to repo source files whose git history backs <lastmod>. */
export function resolveRouteSourceFiles(routePath: string): string[] {
  if (routePath === '/') return ['src/pages/index.astro'];

  if (routePath === '/works') {
    return ['src/pages/works.astro', 'src/data/works.ts', 'src/data/workCaseStudies.ts'];
  }

  const workSlug = routePath.match(/^\/works\/([^/]+)$/)?.[1];
  if (workSlug && workCaseStudies.some((study) => study.slug === workSlug)) {
    return ['src/pages/works/[slug].astro', 'src/data/workCaseStudies.ts'];
  }

  if (/^\/writing\/tag\/[^/]+$/.test(routePath)) {
    return [];
  }

  const withoutLeading = routePath.replace(/^\//, '');
  const asPage = `src/pages/${withoutLeading}.astro`;
  if (existsSync(join(process.cwd(), asPage))) return [asPage];

  const asIndex = `src/pages/${withoutLeading}/index.astro`;
  if (existsSync(join(process.cwd(), asIndex))) return [asIndex];

  return [];
}

function buildWritingTagLastmods(writing: ContentEntry[]): Map<string, Date> {
  const byTag = new Map<string, Date[]>();
  for (const entry of writing) {
    for (const tag of new Set(entry.tags)) {
      const bucket = byTag.get(tag) ?? [];
      bucket.push(entry.lastmod);
      byTag.set(tag, bucket);
    }
  }

  const map = new Map<string, Date>();
  for (const [tag, dates] of byTag) {
    const last = maxDate(dates);
    if (last) map.set(absoluteUrl(`/writing/tag/${tag}`), last);
  }
  return map;
}

function applyGitBackedStaticLastmods(map: Map<string, Date>): void {
  const staticPaths = new Set<string>(
    discoverableStaticPages.map((page) => page.path),
  );
  staticPaths.add('/works');
  for (const study of workCaseStudies) {
    staticPaths.add(`/works/${study.slug}`);
  }

  for (const routePath of staticPaths) {
    if (routePath === '/writing' || routePath === '/notes' || routePath === '/now') continue;

    const sources = resolveRouteSourceFiles(routePath);
    if (!sources.length) continue;

    const lastmod = gitLastmodFromSources(sources);
    if (!lastmod) continue;

    const url = absoluteUrl(routePath);
    const existing = map.get(url);
    if (!existing || lastmod > existing) {
      map.set(url, lastmod);
    }
  }
}

let cachedMap: Map<string, Date> | undefined;

/** Map canonical absolute URLs → last modification time for sitemap serialization. */
export function getSitemapLastmodMap(): Map<string, Date> {
  if (cachedMap) return cachedMap;

  const map = new Map<string, Date>();
  const writing = loadCollectionEntries('writing');
  const notes = loadCollectionEntries('notes');

  for (const entry of [...writing, ...notes]) {
    map.set(absoluteUrl(entry.path), entry.lastmod);
  }

  const writingIndexLast = maxDate(writing.map((e) => e.lastmod));
  if (writingIndexLast) {
    map.set(absoluteUrl('/writing'), writingIndexLast);
  }

  const notesIndexLast = maxDate(notes.map((e) => e.lastmod));
  if (notesIndexLast) {
    map.set(absoluteUrl('/notes'), notesIndexLast);
  }

  map.set(absoluteUrl('/now'), new Date(toIsoDateOnly(NOW_LAST_UPDATED)));

  for (const [url, date] of buildWritingTagLastmods(writing)) {
    map.set(url, date);
  }

  applyGitBackedStaticLastmods(map);

  cachedMap = map;
  return map;
}

export function resolveSitemapLastmod(pageUrl: string): Date | undefined {
  return getSitemapLastmodMap().get(normalizeSitemapUrl(pageUrl));
}