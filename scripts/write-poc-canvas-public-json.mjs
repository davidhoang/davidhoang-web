#!/usr/bin/env node
/**
 * Slim PoC canvas payload for /subscribe — avoids inlining ~140KiB of cover URLs
 * in the Astro island HTML (see subscribePocCanvasBundle.test.ts).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.cwd();
const ARCHIVE_PATH = join(ROOT, 'src/data/proof-of-concept-issues.json');
const OUT_DIR = join(ROOT, 'public/data');
const OUT_PATH = join(OUT_DIR, 'poc-canvas-issues.json');

const SUBSTACK_CDN_FETCH = 'substackcdn.com/image/fetch/';

/** @param {string} coverImage @param {number} [maxWidth] */
function resizeSubstackCdnCover(coverImage, maxWidth = 600) {
  if (!coverImage || typeof coverImage !== 'string') return coverImage;

  const isBareSubstackMedia =
    coverImage.startsWith('https://substack-post-media.s3.amazonaws.com/') ||
    coverImage.startsWith(
      'https://bucketeer-e05bbc84-baa3-437e-9518-adb32be77984.s3.amazonaws.com/',
    );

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

/** @param {{ id: number; coverImage: string }} issue */
function resolvePoCCanvasCover(issue) {
  const cover = issue.coverImage;
  const usesDeadTwitterEmbed =
    cover.includes('pbs.substack.com/media') || cover.includes('%2Fpbs.substack.com%2Fmedia%2F');

  if (usesDeadTwitterEmbed) {
    return `https://www.proofofconcept.pub/api/v1/post_preview/${issue.id}/twitter.jpg`;
  }

  return resizeSubstackCdnCover(cover);
}

/** @typedef {{ id: number; title: string; slug: string; subtitle: string | null; postDate: string; coverImage: string; url: string }} PocIssue */
/** @typedef {{ issues: PocIssue[] }} ArchiveFile */

/** @param {ArchiveFile} archive */
export function mapProofOfConceptIssuesForCanvas(archive) {
  return archive.issues.map((issue) => ({
    id: issue.id,
    title: issue.title,
    subtitle: issue.subtitle,
    coverImage: resolvePoCCanvasCover(issue),
    url: issue.url,
  }));
}

export function writePocCanvasPublicJson() {
  if (!existsSync(ARCHIVE_PATH)) {
    console.warn(`⚠ Skipping ${OUT_PATH} — missing ${ARCHIVE_PATH}`);
    return false;
  }

  const archive = JSON.parse(readFileSync(ARCHIVE_PATH, 'utf8'));
  const issues = Array.isArray(archive.issues)
    ? mapProofOfConceptIssuesForCanvas(archive)
    : [];
  if (issues.length === 0) {
    console.warn(`⚠ Writing empty PoC canvas JSON — archive has no issues with covers`);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(issues)}\n`, 'utf8');
  console.log(`✓ Wrote ${issues.length} PoC canvas issues → ${OUT_PATH}`);
  return true;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    writePocCanvasPublicJson();
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}