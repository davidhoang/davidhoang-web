/**
 * Mirror src/assets/images → public/images.
 *
 * Source of truth is src/assets/images (Astro imports, remark upgrades,
 * optimize-images). public/images is generated so /images/... URLs keep working
 * for markdown, CSS backgrounds, and React cards.
 */
import {
  closeSync,
  cpSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  unlinkSync,
  writeSync,
} from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../..');

export const ASSETS_IMAGES_DIR = join(rootDir, 'src/assets/images');
export const PUBLIC_IMAGES_DIR = join(rootDir, 'public/images');

const PRESERVE_IN_PUBLIC = new Set(['README.md']);
const SYNC_LOCK_NAME = '.sync.lock';
const LOCK_WAIT_MS = 120_000;
/** Mirror should finish well under this; reclaimed when holder PID is gone. */
const LOCK_MAX_HOLD_MS = 15 * 60 * 1000;
/** Unparseable lock files left by crashes before metadata was written. */
const LOCK_ORPHAN_MS = 60 * 1000;

/**
 * @param {number} pid
 * @returns {boolean}
 */
function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    const err = /** @type {NodeJS.ErrnoException} */ (e);
    return err.code === 'EPERM';
  }
}

/**
 * @param {string} lockPath
 * @returns {boolean} whether a stale lock was removed
 */
function tryReclaimStaleLock(lockPath) {
  try {
    const parsed = JSON.parse(readFileSync(lockPath, 'utf8'));
    const pid = parsed?.pid;
    const startedAt = parsed?.at;
    const expired =
      typeof startedAt === 'number' && Date.now() - startedAt > LOCK_MAX_HOLD_MS;
    if (!isProcessAlive(pid) || expired) {
      unlinkSync(lockPath);
      return true;
    }
  } catch {
    try {
      if (Date.now() - statSync(lockPath).mtimeMs > LOCK_ORPHAN_MS) {
        unlinkSync(lockPath);
        return true;
      }
    } catch {
      // ignore — another process may have released the lock
    }
  }
  return false;
}

/** @param {number} ms */
function sleepSync(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // sync spin — short waits while another process holds the mirror lock
  }
}

/**
 * Exclusive lock so only one mirror run touches public/images at a time (astro check +
 * optimize-images + install can overlap in CI).
 * @param {() => T} fn
 * @returns {T}
 * @template T
 */
function withPublicImagesLock(fn) {
  mkdirSync(PUBLIC_IMAGES_DIR, { recursive: true });
  const lockPath = join(PUBLIC_IMAGES_DIR, SYNC_LOCK_NAME);
  const started = Date.now();
  /** @type {number | undefined} */
  let fd;
  while (fd === undefined) {
    try {
      fd = openSync(lockPath, 'wx');
    } catch (e) {
      if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'EEXIST') throw e;
      if (tryReclaimStaleLock(lockPath)) continue;
      if (Date.now() - started > LOCK_WAIT_MS) {
        throw new Error(`syncPublicImages: timed out waiting for ${lockPath}`);
      }
      sleepSync(40 + Math.floor(Math.random() * 40));
    }
  }
  writeSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }));
  try {
    return fn();
  } finally {
    closeSync(fd);
    try {
      unlinkSync(lockPath);
    } catch {
      // Stale lock cleanup is best-effort; next acquirer uses wx again.
    }
  }
}

/** @param {string} target */
function removeMirrorEntry(target) {
  const maxAttempts = 12;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      rmSync(target, { recursive: true, force: true });
      return;
    } catch (e) {
      const err = /** @type {NodeJS.ErrnoException} */ (e);
      if (err.code === 'ENOENT') return;
      if (err.code === 'ENOTEMPTY' && attempt < maxAttempts - 1) {
        sleepSync(25 * (attempt + 1));
        continue;
      }
      throw e;
    }
  }
}

/**
 * @param {{ clean?: boolean }} [options]
 * @returns {{ copied: boolean, source: string, dest: string }}
 */
export function syncPublicImages({ clean = true } = {}) {
  if (!existsSync(ASSETS_IMAGES_DIR)) {
    return { copied: false, source: ASSETS_IMAGES_DIR, dest: PUBLIC_IMAGES_DIR };
  }

  return withPublicImagesLock(() => {
    mkdirSync(PUBLIC_IMAGES_DIR, { recursive: true });

    if (clean) {
      for (const entry of readdirSync(PUBLIC_IMAGES_DIR, { withFileTypes: true })) {
        if (PRESERVE_IN_PUBLIC.has(entry.name) || entry.name === SYNC_LOCK_NAME) continue;
        removeMirrorEntry(join(PUBLIC_IMAGES_DIR, entry.name));
      }
    }

    cpSync(ASSETS_IMAGES_DIR, PUBLIC_IMAGES_DIR, { recursive: true, force: true });

    return { copied: true, source: ASSETS_IMAGES_DIR, dest: PUBLIC_IMAGES_DIR };
  });
}
