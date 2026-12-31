import { isHomeIndexPath } from './font-preload';

/** URL-derived layout page kind for theme priority and Open Graph typing. */
export type LayoutPageKind = 'home' | 'blog' | 'about';

function normalizePathname(pathname: string): string {
  if (pathname === '/' || pathname === '') return '/';
  return pathname.replace(/\/+$/, '');
}

/** Index routes that render an image `PageHeader` hero (LCP is the header image). */
const IMAGE_PAGE_HEADER_PATHS = new Set([
  '/about',
  '/advising',
  '/blogroll',
  '/design-resources',
  '/experiments',
  '/featured',
  '/investing',
  '/labs',
  '/notes',
  '/now',
  '/projects',
  '/newsletter',
  '/thesis',
  '/works',
]);

export function pathnameHasImagePageHeaderHero(pathname: string): boolean {
  const path = normalizePathname(pathname);
  if (IMAGE_PAGE_HEADER_PATHS.has(path)) return true;
  // Work detail pages use the same image PageHeader pattern as the hub.
  return path.startsWith('/works/');
}

/** Full-viewport interactive routes where WebGL/canvas work should win bandwidth over theme subset preloads. */
const INTERACTIVE_LCP_PATHS = new Set(['/career-odyssey']);

/**
 * Skip daily-theme latin preloads when the hero/cover image should win LCP bandwidth.
 * Defaults to keeping preloads unless the route is known image-led.
 */
export function shouldSkipThemeFontPreloads(pathname: string, imageLedLcp = false): boolean {
  if (imageLedLcp || isHomeIndexPath(pathname)) return true;
  const path = normalizePathname(pathname);
  if (INTERACTIVE_LCP_PATHS.has(path)) return true;
  return pathnameHasImagePageHeaderHero(pathname);
}

export function detectLayoutPageKind(pathname: string): LayoutPageKind {
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.includes('/writing/') || pathname.includes('/notes/')) return 'blog';
  if (pathname.includes('/about')) return 'about';
  return 'home';
}

/** Topic listing hubs (`/writing/tag/{tag}`) are indexes, not articles. */
export function isWritingTagListingPath(pathname: string): boolean {
  return /^\/writing\/tag(?:\/|$)/.test(pathname);
}

export function openGraphTypeForPageKind(kind: LayoutPageKind): 'website' | 'article' {
  return kind === 'blog' ? 'article' : 'website';
}

export function resolveOpenGraphType(
  pathname: string,
  explicitPageType?: LayoutPageKind,
): 'website' | 'article' {
  if (isWritingTagListingPath(pathname)) return 'website';
  return openGraphTypeForPageKind(resolveLayoutPageKind(pathname, explicitPageType));
}

export function resolveLayoutPageKind(
  pathname: string,
  explicit?: LayoutPageKind,
): LayoutPageKind {
  return explicit ?? detectLayoutPageKind(pathname);
}
