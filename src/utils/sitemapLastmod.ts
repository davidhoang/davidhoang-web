/**
 * Content-backed <lastmod> hints for @astrojs/sitemap serialize().
 * Only emits dates we can justify from frontmatter, hub freshness, or git history — no invented freshness.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { thesisSections } from '../data/thesis';
import { projects } from '../data/projects';
import { workCaseStudies } from '../data/workCaseStudies';
import { discoverableStaticPages } from '../data/navigation';
import { getProofOfConceptIssuesArchive } from './proofOfConceptIssues';
import { absoluteUrl, NOW_LAST_UPDATED, toIsoDateOnly } from './structuredData';

type ContentEntry = {
  path: string;
  pubDate: Date;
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
    pubDate,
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
      ...entry,
      path: `${pathPrefix}/${entry.path}`,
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

function readGit(args: string[]): string {
  return execFileSync('git', args, {
    cwd: process.cwd(),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

// A shallow boundary can look like the commit that introduced every source file.
function hasCompleteGitHistory(): boolean {
  try {
    return readGit(['rev-parse', '--is-shallow-repository']) === 'false';
  } catch {
    return false;
  }
}

function gitLastmodFromSources(relPaths: string[]): Date | undefined {
  if (!relPaths.every((path) => existsSync(join(process.cwd(), path)))) return undefined;

  try {
    // Build steps can refresh data after checkout, such as the newsletter archive.
    readGit(['--literal-pathspecs', 'diff', '--quiet', 'HEAD', '--', ...relPaths]);
    const dates = relPaths.map((path) => new Date(
      readGit(['--literal-pathspecs', 'log', '-1', '--format=%cI', '--', path]),
    ));
    if (dates.every((date) => Number.isFinite(date.getTime()))) return maxDate(dates);
  } catch {
    return undefined;
  }
}

const staticContentSources: Record<string, string[]> = {
  '/': ['src/data/siteCopy.ts', 'src/utils/jevHomeHero.ts'],
  '/about': ['src/content/bio.md', 'src/data/siteCopy.ts'],
  '/blogroll': ['src/data/blogroll.ts'],
  '/career-odyssey': ['src/data/career-odyssey.json'],
  '/daily-themes': ['src/data/daily-themes.json'],
  '/design-resources': ['src/data/layout-inspiration.ts'],
  '/projects': ['src/data/projects.ts'],
  '/featured': ['src/data/featuredMedia.ts', 'src/data/featuredSpeaking.ts'],
  '/garage-studio': ['src/content/garage-studio.md'],
  '/newsletter': ['src/data/proof-of-concept-issues.json'],
  '/work': ['src/data/works.ts'],
  '/thesis': [
    'src/data/thesis.ts',
    ...new Set(thesisSections.flatMap(({ reading }) => reading
      .filter(({ kind }) => kind !== 'external')
      .map(({ kind, id }) => `src/content/${kind}/${id}.md`))),
  ],
  '/works': ['src/data/works.ts', 'src/data/projects.ts'],
};

/** Map a public route to repo source files whose git history backs <lastmod>. */
export function resolveRouteSourceFiles(routePath: string): string[] {
  if (projects.some((project) => routePath === `/projects/${project.id}`)) {
    return ['src/pages/projects/[slug].astro', 'src/data/projects.ts'];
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
  const dependencies = staticContentSources[routePath] ?? [];
  if (existsSync(join(process.cwd(), asPage))) return [asPage, ...dependencies];

  const asIndex = `src/pages/${withoutLeading}/index.astro`;
  if (existsSync(join(process.cwd(), asIndex))) return [asIndex, ...dependencies];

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

function applyGitBackedStaticLastmods(map: Map<string, Date>, writing: ContentEntry[]): void {
  if (!hasCompleteGitHistory()) return;

  const recentWritingSources = [...writing]
    .sort((left, right) => right.pubDate.getTime() - left.pubDate.getTime())
    .slice(0, 3)
    .map(({ path }) => `src/content${path}.md`);
  const staticPaths = new Set<string>(
    discoverableStaticPages.map((page) => page.path),
  );
  staticPaths.add('/works');
  for (const project of projects) {
    staticPaths.add(`/projects/${project.id}`);
  }
  for (const study of workCaseStudies) {
    staticPaths.add(`/works/${study.slug}`);
  }

  for (const routePath of staticPaths) {
    if (routePath === '/writing' || routePath === '/notes' || routePath === '/now') continue;

    const sources = resolveRouteSourceFiles(routePath);
    if (!sources.length) continue;
    if (routePath === '/') sources.push(...recentWritingSources);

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

  applyGitBackedStaticLastmods(map, writing);

  // PoC archive sync refreshes proof-of-concept-issues.json during every build, so git-backed
  // lastmod for /newsletter is usually suppressed. Fall back to archive sync time without
  // overwriting a newer git-backed date from newsletter.astro or clean archive history.
  const subscribeUrl = absoluteUrl('/newsletter');
  const pocSyncedAt = new Date(getProofOfConceptIssuesArchive().syncedAt);
  if (!Number.isNaN(pocSyncedAt.getTime())) {
    const gitBacked = map.get(subscribeUrl);
    map.set(subscribeUrl, maxDate([gitBacked, pocSyncedAt].filter((d): d is Date => !!d))!);
  }

  cachedMap = map;
  return map;
}

export function resolveSitemapLastmod(pageUrl: string): Date | undefined {
  return getSitemapLastmodMap().get(normalizeSitemapUrl(pageUrl));
}
