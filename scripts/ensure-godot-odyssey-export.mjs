/**
 * Export the opt-in Godot sea for production deploys.
 * Skips on ordinary local/CI builds (no Godot download). Vercel sets VERCEL=1.
 * Local repro: EXPORT_ODYSSEY=1 npm run build
 */
import { spawnSync, execFileSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, chmodSync, cpSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const GODOT_VERSION = '4.7.1';
const GODOT_RELEASE = `${GODOT_VERSION}-stable`;
const GODOT_TEMPLATE_TAG = `${GODOT_VERSION}.stable`;
const ARCHIVE = `Godot_v${GODOT_RELEASE}_linux.x86_64.zip`;
const TEMPLATES_ARCHIVE = `Godot_v${GODOT_RELEASE}_export_templates.tpz`;
const BASE_URL = `https://github.com/godotengine/godot/releases/download/${GODOT_RELEASE}`;

function enabled() {
  return process.env.VERCEL === '1' || process.env.EXPORT_ODYSSEY === '1';
}

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  mkdirSync(join(dest, '..'), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
}

function unzipWithSystem(zipPath, destDir) {
  mkdirSync(destDir, { recursive: true });
  execFileSync('unzip', ['-qo', zipPath, '-d', destDir], { stdio: 'inherit' });
}

/** Use an installed editor on macOS/Windows; Linux download is for Vercel/CI-like hosts. */
function tryLocalGodot() {
  for (const cmd of [process.env.GODOT, 'godot'].filter(Boolean)) {
    const result = spawnSync(cmd, ['--version'], { encoding: 'utf8' });
    if (result.status === 0) return cmd;
  }
  return null;
}

async function godotBinaryPath() {
  const cacheRoot = resolve('.cache/godot');
  const binName = `Godot_v${GODOT_RELEASE}_linux.x86_64`;
  const nested = join(cacheRoot, binName, binName);
  const flat = join(cacheRoot, binName);
  const bin = existsSync(flat) ? flat : nested;
  if (existsSync(bin)) {
    chmodSync(bin, 0o755);
    return bin;
  }

  const zipPath = join(cacheRoot, ARCHIVE);
  if (!existsSync(zipPath)) {
    console.log(`Downloading Godot ${GODOT_RELEASE} for Career Odyssey export…`);
    await download(`${BASE_URL}/${ARCHIVE}`, zipPath);
  }
  console.log('Extracting Godot…');
  unzipWithSystem(zipPath, cacheRoot);
  const resolved = existsSync(flat) ? flat : nested;
  if (!existsSync(resolved)) throw new Error(`Godot binary missing after extract in ${cacheRoot}`);
  chmodSync(resolved, 0o755);
  return resolved;
}

async function ensureExportTemplates() {
  const templatesDir = join(homedir(), '.local/share/godot/export_templates', GODOT_TEMPLATE_TAG);
  const releaseZip = join(templatesDir, 'web_nothreads_release.zip');
  if (existsSync(releaseZip)) return;

  const cacheRoot = resolve('.cache/godot');
  const tpzPath = join(cacheRoot, TEMPLATES_ARCHIVE);
  if (!existsSync(tpzPath)) {
    console.log('Downloading Godot Web export templates…');
    await download(`${BASE_URL}/${TEMPLATES_ARCHIVE}`, tpzPath);
  }
  mkdirSync(templatesDir, { recursive: true });
  console.log('Installing export templates…');
  unzipWithSystem(tpzPath, templatesDir);
  const nested = join(templatesDir, 'templates');
  if (existsSync(nested)) {
    for (const file of ['web_nothreads_debug.zip', 'web_nothreads_release.zip']) {
      const from = join(nested, file);
      const to = join(templatesDir, file);
      if (existsSync(from) && !existsSync(to)) cpSync(from, to);
    }
  }
  if (!existsSync(releaseZip)) {
    throw new Error(`Export template not found after install: ${releaseZip}`);
  }
}

async function main() {
  if (!enabled()) return;

  const voyageJs = resolve('public/odyssey-godot/voyage.js');
  if (existsSync(voyageJs) && process.env.FORCE_ODYSSEY_EXPORT !== '1') {
    console.log('Career Odyssey Godot export already present; skipping.');
    return;
  }

  let godot;
  if (process.env.VERCEL === '1') {
    godot = await godotBinaryPath();
  } else {
    godot = tryLocalGodot();
    if (!godot) {
      if (process.platform === 'linux') {
        godot = await godotBinaryPath();
      } else {
        throw new Error(
          'EXPORT_ODYSSEY=1 needs Godot 4.7 on PATH or GODOT=…; run npm run export:odyssey locally. See docs/career-odyssey-godot.md.',
        );
      }
    }
  }
  // Headless Linux builds (Vercel or EXPORT_ODYSSEY) need Web templates even when godot is on PATH.
  if (process.platform === 'linux') {
    await ensureExportTemplates();
  }

  const env = { ...process.env, GODOT: godot };
  const result = spawnSync(process.execPath, ['scripts/export-odyssey.mjs'], {
    stdio: 'inherit',
    env,
    cwd: resolve('.'),
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});