#!/usr/bin/env node
/**
 * Fetches Proof of Concept (Substack) archive posts that have a cover image.
 * Writes src/data/proof-of-concept-issues.json for the /subscribe infinite canvas.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { writePocCanvasPublicJson } from './write-poc-canvas-public-json.mjs';

const ARCHIVE_ORIGIN = 'https://www.proofofconcept.pub/api/v1/archive';
/** Substack dropped `limit`/`offset`; archive is cursor-paged with `order_by=display_date`. */
const ARCHIVE_FIRST_PAGE = `${ARCHIVE_ORIGIN}?order_by=display_date`;
const FALLBACK_WARNING =
  'PoC archive sync failed; keeping existing src/data/proof-of-concept-issues.json and continuing the build.';
const OUT_PATH = join(process.cwd(), 'src/data/proof-of-concept-issues.json');

/** @typedef {{ id: number; title: string; slug: string; subtitle: string | null; postDate: string; coverImage: string; url: string }} PocIssue */

/**
 * @param {unknown} payload
 * @returns {{ posts: unknown[]; nextCursor: string | null }}
 */
export function parseArchivePage(payload) {
  if (Array.isArray(payload)) {
    return { posts: payload, nextCursor: null };
  }
  if (payload && typeof payload === 'object' && Array.isArray(payload.posts)) {
    const nextCursor =
      typeof payload.nextCursor === 'string' && payload.nextCursor.length > 0
        ? payload.nextCursor
        : null;
    return { posts: payload.posts, nextCursor };
  }
  return { posts: [], nextCursor: null };
}

/**
 * @param {string | null | undefined} cursor
 */
export function buildArchivePageUrl(cursor) {
  if (!cursor) return ARCHIVE_FIRST_PAGE;
  return `${ARCHIVE_FIRST_PAGE}&cursor=${encodeURIComponent(cursor)}`;
}

const SUBSTACK_CDN_FETCH = 'substackcdn.com/image/fetch/';
const CANVAS_COVER_MAX_WIDTH = 600;

function usesDeadTwitterEmbedCover(coverImage) {
  return (
    coverImage.includes('pbs.substack.com/media') ||
    coverImage.includes('%2Fpbs.substack.com%2Fmedia%2F')
  );
}

/** Substack posts that used Twitter embed art via pbs.substack.com 404 on substackcdn. */
export function resolveDeadTwitterEmbedCover(issueId, coverImage) {
  if (!coverImage || typeof coverImage !== 'string') return coverImage;
  if (!usesDeadTwitterEmbedCover(coverImage)) return coverImage;
  return `https://www.proofofconcept.pub/api/v1/post_preview/${issueId}/twitter.jpg`;
}

/** Substack still returns legacy `cdn.substack.com` cover URLs that 502; `substackcdn.com` works. */
export function normalizeCoverImageUrl(coverImage) {
  if (!coverImage || typeof coverImage !== 'string') return coverImage;
  let url = coverImage;
  if (url.includes('cdn.substack.com/image/fetch/')) {
    const encodedOrigin = url.match(/\/(https%3A%2F%2F.+)$/);
    if (!encodedOrigin) return coverImage;
    url = `https://substackcdn.com/image/fetch/f_auto,q_auto:good,fl_progressive:steep/${encodedOrigin[1]}`;
  }
  return resizeSubstackCdnCoverForArchive(url);
}

/** Right-size covers stored in the PoC archive JSON (matches subscribe canvas display). */
export function resizeSubstackCdnCoverForArchive(coverImage, maxWidth = CANVAS_COVER_MAX_WIDTH) {
  if (!coverImage || typeof coverImage !== 'string') return coverImage;

  const isBareSubstackMedia =
    coverImage.startsWith('https://substack-post-media.s3.amazonaws.com/') ||
    coverImage.startsWith('https://bucketeer-e05bbc84-baa3-437e-9518-adb32be77984.s3.amazonaws.com/');

  if (isBareSubstackMedia) {
    const sizeHint = `w_${maxWidth},c_limit,f_auto,q_auto:good,fl_progressive:steep`;
    return `https://${SUBSTACK_CDN_FETCH}${sizeHint}/${encodeURIComponent(coverImage)}`;
  }

  if (!coverImage.includes(SUBSTACK_CDN_FETCH)) return coverImage;

  const [prefix, ...rest] = coverImage.split(SUBSTACK_CDN_FETCH);
  if (!rest.length) return coverImage;

  let params = rest.join(SUBSTACK_CDN_FETCH);
  params = params.replace(/(^|,)w_\d+,?/g, '$1').replace(/(^|,)h_\d+,?/g, '$1');
  params = params.replace(/^,+/, '').replace(/,+/g, ',');
  if (params.startsWith('c_limit,')) params = params.slice('c_limit,'.length);

  const sizeHint = `w_${maxWidth},c_limit,`;
  return `${prefix}${SUBSTACK_CDN_FETCH}${sizeHint}${params}`;
}

/** @returns {Promise<PocIssue[]>} */
async function fetchIssuesWithCovers() {
  /** @type {PocIssue[]} */
  const withCover = [];
  let pageUrl = ARCHIVE_FIRST_PAGE;

  while (pageUrl) {
    const res = await fetch(pageUrl);
    if (!res.ok) {
      throw new Error(`Archive fetch failed (${res.status}) for ${pageUrl}`);
    }
    const { posts, nextCursor } = parseArchivePage(await res.json());
    if (posts.length === 0) break;

    for (const post of posts) {
      if (!post?.cover_image || !post?.slug) continue;
      withCover.push({
        id: post.id,
        title: String(post.title ?? '').trim(),
        slug: String(post.slug),
        subtitle: post.subtitle ? String(post.subtitle).trim() : null,
        postDate: String(post.post_date ?? post.postDate ?? ''),
        coverImage: resolveDeadTwitterEmbedCover(
          post.id,
          normalizeCoverImageUrl(String(post.cover_image)),
        ),
        url: post.canonical_url
          ? String(post.canonical_url)
          : `https://www.proofofconcept.pub/p/${post.slug}`,
      });
    }

    pageUrl = nextCursor ? buildArchivePageUrl(nextCursor) : '';
  }

  withCover.sort((a, b) => Date.parse(b.postDate) - Date.parse(a.postDate));
  return withCover;
}

async function main() {
  const issues = await fetchIssuesWithCovers();
  const payload = {
    syncedAt: new Date().toISOString(),
    publication: 'https://www.proofofconcept.pub',
    count: issues.length,
    issues,
  };
  writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`✓ Wrote ${issues.length} PoC issues with cover images → ${OUT_PATH}`);
  writePocCanvasPublicJson();
}

main().catch((err) => {
  console.error(err);
  if (existsSync(OUT_PATH)) {
    console.warn(`⚠ ${FALLBACK_WARNING}`);
    writePocCanvasPublicJson();
    process.exit(0);
  }
  process.exit(1);
});
