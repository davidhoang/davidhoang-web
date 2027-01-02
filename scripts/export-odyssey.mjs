// Build only the opt-in prototype. Ordinary site builds never need Godot.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const project = resolve('godot/odyssey');
const destination = resolve('public/odyssey-godot');
const godot = process.env.GODOT || 'godot';
const staging = mkdtempSync(join(tmpdir(), 'odyssey-export-'));
function run(...args) {
  const result = spawnSync(godot, ['--headless', '--path', project, ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('Godot failed to export Career Odyssey');
}
try {
  run('--import');
  run('--export-release', 'Web', join(staging, 'voyage.html'));
  const config = readFileSync(join(staging, 'voyage.html'), 'utf8');
  if (!config.includes('GODOT_THREADS_ENABLED = false')) throw Error('Use a single-threaded web export');
  mkdirSync(destination, { recursive: true });
  for (const file of readdirSync(staging)) {
    if (file === 'voyage.js') {
      // The embedded game shares a document with Astro. Leave the page title
      // and favicon to the site and avoid a blob: favicon blocked by its CSP.
      const source = readFileSync(join(staging, file), 'utf8');
      const embedded = source.replace(
        /function _godot_js_display_window_(?:icon|title)_set\([^)]*\)\{/g,
        '$&return;',
      );
      if (embedded === source) throw Error('Check browser integration against the Godot 4.7 template');
      writeFileSync(join(destination, file), embedded);
      continue;
    }
    if (/\.(js|pck|wasm)$/.test(file)) copyFileSync(join(staging, file), join(destination, file));
  }
} finally {
  rmSync(staging, { recursive: true, force: true });
}
