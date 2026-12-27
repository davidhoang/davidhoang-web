/**
 * Replit discuss embed identifiers: postId must not include a leading slash
 * so the host's `/api/posts/${postId}/…` paths avoid `//` (PCD-325).
 */

/** Collapse repeated slashes in a path (keeps a single leading slash when present). */
export function joinUrlPath(...segments: string[]): string {
  const parts = segments
    .flatMap((segment) => segment.split('/'))
    .filter((part) => part.length > 0);

  if (parts.length === 0) return '/';

  const startsWithSlash = segments.some((segment) => segment.startsWith('/'));
  const joined = parts.join('/');
  return startsWithSlash ? `/${joined}` : joined;
}

/** Pathname → discuss `postId` (no leading or trailing slash). */
export function discussPostIdFromPathname(pathname: string): string {
  const trimmed = pathname.trim();
  if (!trimmed || trimmed === '/') return '';
  return trimmed.replace(/^\/+/, '').replace(/\/+$/, '');
}

/** Love endpoint path the embed requests for a site pathname. */
export function buildDiscussLoveApiPath(pathname: string): string {
  const postId = discussPostIdFromPathname(pathname);
  return joinUrlPath('/api/posts', postId, 'love');
}

export function buildDiscussEmbedUrl(origin: string, pathname: string): string {
  const originClean = origin.replace(/\/+$/, '');
  const postId = discussPostIdFromPathname(pathname);
  return `${originClean}/embed?postId=${encodeURIComponent(postId)}`;
}