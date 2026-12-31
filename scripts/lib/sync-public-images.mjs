/**
 * Mirror src/assets/images → public/images.
 *
 * Source of truth is src/assets/images (Astro imports, remark upgrades,
 * optimize-images). public/images is generated so /images/... URLs keep working
 * for markdown, CSS backgrounds, and React cards.
 */
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import { basename, dirname, join } from 'path';
import { fileURLToPath } from 'url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../..');

export const ASSETS_IMAGES_DIR = join(rootDir, 'src/assets/images');
export const PUBLIC_IMAGES_DIR = join(rootDir, 'public/images');

const PRESERVE_IN_PUBLIC = new Set(['README.md']);
const SYNC_LOCK_NAME = '.sync.lock';
const LOCK_WAIT_MS = 120_000;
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
    const lock = lstatSync(lockPath);
    if (lock.isDirectory()) {
      const [owner] = readdirSync(lockPath);
      if (!owner) {
        rmdirSync(lockPath);
        return true;
      }
      const match = /^(\d+)-images-[a-zA-Z0-9]+$/.exec(owner);
      if (!match || isProcessAlive(Number(match[1]))) return false;
      // A previous owner can exit during the PID check. Only unlink its
      // unique marker, never the next owner's marker at the same lock path.
      unlinkSync(join(lockPath, owner));
      rmdirSync(lockPath);
      return true;
    }

    // Older builds used a plain JSON file. unlink cannot remove a new directory.
    if (!lock.isFile()) return false;
    try {
      if (isProcessAlive(JSON.parse(readFileSync(lockPath, 'utf8')).pid)) return false;
    } catch {
      if (Date.now() - lock.mtimeMs < LOCK_ORPHAN_MS) return false;
    }
    unlinkSync(lockPath);
    return true;
  } catch {
    // A concurrent release or acquisition won the race.
    return false;
  }
}

const sleeper = new Int32Array(new SharedArrayBuffer(4));

/** @param {number} ms */
function sleepSync(ms) {
  Atomics.wait(sleeper, 0, 0, ms);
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
  // Publish a nonempty directory atomically. A live owner's directory
  // cannot be replaced by rename, even if several workers race to enter.
  const tempDir = join(rootDir, '.tmp');
  mkdirSync(tempDir, { recursive: true });
  const claim = mkdtempSync(join(tempDir, 'images-'));
  const owner = process.pid + '-' + basename(claim);
  let acquired = false;
  try {
    writeFileSync(join(claim, owner), '');
    while (!acquired) {
      try {
        renameSync(claim, lockPath);
        acquired = true;
      } catch (e) {
        const code = /** @type {NodeJS.ErrnoException} */ (e).code;
        if (!['EEXIST', 'ENOTEMPTY', 'ENOTDIR', 'EPERM'].includes(code)) throw e;
        if (Date.now() - started > LOCK_WAIT_MS) {
          throw new Error(`syncPublicImages: timed out waiting for ${lockPath}`);
        }
        if (!tryReclaimStaleLock(lockPath)) sleepSync(40 + Math.floor(Math.random() * 40));
      }
    }
    return fn();
  } finally {
    if (!acquired) {
      rmSync(claim, { recursive: true, force: true });
    } else {
      unlinkSync(join(lockPath, owner));
      try {
        rmdirSync(lockPath);
      } catch (e) {
        // A waiting worker may already have replaced our now-empty directory.
        const code = /** @type {NodeJS.ErrnoException} */ (e).code;
        if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(code)) throw e;
      }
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
