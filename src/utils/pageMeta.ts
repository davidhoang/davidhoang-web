import { isHomeIndexPath } from './font-preload';

/** URL-derived layout page kind for theme priority and Open Graph typing. */
export type LayoutPageKind = 'home' | 'blog' | 'about';

function normalizePathname(pathname: string): string {
  if (pathname === '/' || pathname === '') return '/';
  return pathname.replace(/\/+$/, '');
}

/** Full-viewport interactive routes where WebGL/canvas work should win bandwidth over theme subset preloads. */
const INTERACTIVE_LCP_PATHS = new Set(['/career-odyssey']);

/** Inline illustrations leave bandwidth available for the heading and body fonts. */
export function shouldSkipThemeFontPreloads(pathname: string, imageLedLcp = false): boolean {
  return imageLedLcp || isHomeIndexPath(pathname) || INTERACTIVE_LCP_PATHS.has(normalizePathname(pathname));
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
