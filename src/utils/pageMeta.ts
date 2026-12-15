import { isHomeIndexPath } from './font-preload';

/** URL-derived layout page kind for theme priority and Open Graph typing. */
export type LayoutPageKind = 'home' | 'blog' | 'about';

function normalizePathname(pathname: string): string {
  if (pathname === '/' || pathname === '') return '/';
  return pathname.replace(/\/+$/, '');
}

/**
 * Text-first hubs (no image PageHeader hero). Keep theme subset preloads so themed
 * typography paints without waiting on later @font-face discovery.
 */
function isTextLedThemePreloadPath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  if (path === '/writing' || path === '/uses' || path === '/daily-themes' || path === '/design-guide' || path === '/cv') {
    return true;
  }
  if (isWritingTagListingPath(path)) return true;
  // Writing/notes articles without a cover image are text-led unless imageLedLcp is set on the page.
  if (path.includes('/writing/') || path.includes('/notes/')) return true;
  return false;
}

/**
 * Skip daily-theme latin preloads when the hero/cover image should win LCP bandwidth.
 */
export function shouldSkipThemeFontPreloads(pathname: string, imageLedLcp = false): boolean {
  if (imageLedLcp || isHomeIndexPath(pathname)) return true;
  if (isTextLedThemePreloadPath(pathname)) return false;
  // Remaining routes use image PageHeader heroes or other non-text LCP surfaces.
  return true;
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
