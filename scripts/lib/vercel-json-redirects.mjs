import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { convertRedirects } = require('@vercel/routing-utils/dist/superstatic.js');

/**
 * Load vercel.json redirect rules in the same shape Vercel uses at the edge.
 * @param {string} [vercelJsonPath]
 */
export function loadVercelRedirectRoutes(vercelJsonPath = join(process.cwd(), 'vercel.json')) {
  const vercel = JSON.parse(readFileSync(vercelJsonPath, 'utf8'));
  const redirects = vercel.redirects ?? [];
  return convertRedirects(redirects, 301);
}

/**
 * @param {string} template
 * @param {RegExpExecArray} match
 */
function resolveLocation(template, match) {
  return template.replace(/\$(\d+)/g, (_, index) => match[Number(index)] ?? '');
}

/**
 * @param {string} pathname Request path (no query).
 * @param {import('@vercel/routing-utils').Route[]} routes
 * @returns {{ status: number; location: string } | null}
 */
export function matchVercelRedirect(pathname, routes) {
  const path = pathname.split('?')[0] || '/';
  for (const route of routes) {
    const pattern = new RegExp(route.src);
    const match = pattern.exec(path);
    if (!match) {
      continue;
    }
    const template = route.headers?.Location ?? route.dest;
    if (!template) {
      continue;
    }
    const location = resolveLocation(template, match);
    return { status: route.status ?? 301, location };
  }
  return null;
}