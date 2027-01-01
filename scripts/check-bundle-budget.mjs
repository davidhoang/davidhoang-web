import { gzipSync } from 'node:zlib';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, basename } from 'node:path';

const CLIENT_ASSET_DIRS = ['dist/client/assets', 'dist/client/_astro', '.vercel/output/static/_astro'];
const KIB = 1024;

const budgets = {
  maxJsAssetRawKiB: 220,
  maxJsAssetGzipKiB: 65,
  maxTotalJsGzipKiB: 260,
};

// These optional bundles are reached only through dynamic imports from dedicated
// island facades. Keep allowances separate so the core site budget stays 260 KiB.
const optionalChunkBudgets = {
  'homes-3d': { rawKiB: 1050, gzipKiB: 280 },
  'themes-explorer': { rawKiB: 220, gzipKiB: 55 },
  'command-palette': { rawKiB: 45, gzipKiB: 14 },
};
function optionalBudget(file) {
  const name = basename(file);
  return Object.entries(optionalChunkBudgets).find(([key]) => name.startsWith(`${key}.`))?.[1];
}

/** Named chunk ceilings (gzip KiB). Matched against asset basename prefixes. */
const namedChunkGzipCeilingsKiB = {
  // Primary home islands / shared vendors (names from Vite output)
  CardStackHero: 20,
  ShaderBackground: 15,
  HeroCardShaderPattern: 12,
  TextureCardShaderDeferred: 3,
  client: 60, // react-dom client runtime
  'react-vendor': 60,
  useMagneticTilt: 45, // motion-heavy shared chunk
  // Vite manualChunks from astro.config.mjs (catch vendor/island regressions)
  motion: 55,
  // HalftoneDots is shared with the existing Paper image effects.
  'paper-shaders': 42,
  'hero-components': 45,
  'shader-components': 20,
  'career-components': 35,
};

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function formatKiB(bytes) {
  return `${(bytes / KIB).toFixed(1)} KiB`;
}

function namedChunkKey(file) {
  const name = basename(file);
  return Object.keys(namedChunkGzipCeilingsKiB).find((key) => name.startsWith(`${key}.`));
}

const clientAssetDir = CLIENT_ASSET_DIRS.find((dir) => existsSync(dir) && walk(dir).some((file) => file.endsWith('.js')));

if (!clientAssetDir) {
  console.error(`Bundle budget check requires a production build at one of: ${CLIENT_ASSET_DIRS.join(', ')}.`);
  console.error('Run `npm run build` first.');
  process.exit(1);
}

const files = walk(clientAssetDir).filter((file) => file.endsWith('.js'));

const jsAssets = files.map((file) => {
  const source = readFileSync(file);
  return {
    file,
    rawBytes: statSync(file).size,
    gzipBytes: gzipSync(source).length,
  };
}).sort((a, b) => b.gzipBytes - a.gzipBytes);

const totalJsGzipBytes = jsAssets.filter((asset) => !optionalBudget(asset.file)).reduce((sum, asset) => sum + asset.gzipBytes, 0);
const optional3dGzipBytes = jsAssets
  .filter((asset) => basename(asset.file).startsWith('homes-3d.'))
  .reduce((sum, asset) => sum + asset.gzipBytes, 0);
const optionalThemesGzipBytes = jsAssets
  .filter((asset) => basename(asset.file).startsWith('themes-explorer.'))
  .reduce((sum, asset) => sum + asset.gzipBytes, 0);
const optionalCommandPaletteGzipBytes = jsAssets
  .filter((asset) => basename(asset.file).startsWith('command-palette.'))
  .reduce((sum, asset) => sum + asset.gzipBytes, 0);
const failures = [];

// A static vendor → 3D import defeats the island's lazy boundary even when its
// file-size allowance passes. Only the dynamically imported scene facades may
// statically reference the optional renderer; every island must reach them
// through import(), so no page chunk pulls the renderer into its entry graph.
const optionalFacades = ['HomeScene', 'DioramaScene', 'ThemesExplorer', 'ThemesExplorerMount'];
const staticOptionalImport = new RegExp(
  `\\b(?:import|export)\\s*(?:[^;'"()]*?from\\s*)?["'][^"']*(?:homes-3d|themes-explorer|command-palette|${optionalFacades.filter((n) => n !== 'ThemesExplorerMount').join('|')})\\.[^"']+["']`,
);
const isOptionalFacade = (file) => optionalFacades.some((name) => basename(file).startsWith(`${name}.`));
for (const asset of jsAssets) {
  if (optionalBudget(asset.file) || isOptionalFacade(asset.file)) continue;
  if (staticOptionalImport.test(readFileSync(asset.file, 'utf8'))) {
    failures.push(`${relative('.', asset.file)} statically imports an optional lazy bundle`);
  }
}

for (const asset of jsAssets) {
  const optional = optionalBudget(asset.file);
  if (optional) {
    if (asset.rawBytes > optional.rawKiB * KIB || asset.gzipBytes > optional.gzipKiB * KIB) {
      failures.push(`${relative('.', asset.file)} exceeds its optional 3D allowance (${optional.rawKiB} KiB raw / ${optional.gzipKiB} KiB gzip)`);
    }
    continue;
  }
  if (asset.rawBytes > budgets.maxJsAssetRawKiB * KIB) {
    failures.push(`${relative('.', asset.file)} raw ${formatKiB(asset.rawBytes)} > ${budgets.maxJsAssetRawKiB} KiB`);
  }
  if (asset.gzipBytes > budgets.maxJsAssetGzipKiB * KIB) {
    failures.push(`${relative('.', asset.file)} gzip ${formatKiB(asset.gzipBytes)} > ${budgets.maxJsAssetGzipKiB} KiB`);
  }

  const named = namedChunkKey(asset.file);
  if (named) {
    const ceiling = namedChunkGzipCeilingsKiB[named] * KIB;
    if (asset.gzipBytes > ceiling) {
      failures.push(
        `${relative('.', asset.file)} (${named}) gzip ${formatKiB(asset.gzipBytes)} > ${namedChunkGzipCeilingsKiB[named]} KiB named ceiling`
      );
    }
  }
}

if (totalJsGzipBytes > budgets.maxTotalJsGzipKiB * KIB) {
  failures.push(`Total JS gzip ${formatKiB(totalJsGzipBytes)} > ${budgets.maxTotalJsGzipKiB} KiB`);
}

console.log('Bundle budget');
console.log(`Core JS gzip: ${formatKiB(totalJsGzipBytes)} / ${budgets.maxTotalJsGzipKiB} KiB`);
console.log(`Optional /now 3D gzip: ${formatKiB(optional3dGzipBytes)} / 280 KiB`);
console.log(`Optional /daily-themes gzip: ${formatKiB(optionalThemesGzipBytes)} / 55 KiB`);
console.log(`Optional command palette gzip: ${formatKiB(optionalCommandPaletteGzipBytes)} / 14 KiB`);
if (optional3dGzipBytes > 280 * KIB) failures.push('Optional /now 3D total exceeds 280 KiB gzip');
if (optionalThemesGzipBytes > 55 * KIB) failures.push('Optional /daily-themes total exceeds 55 KiB gzip');
if (optionalCommandPaletteGzipBytes > 14 * KIB) {
  failures.push('Optional command palette total exceeds 14 KiB gzip');
}
console.log('Largest JS assets:');
for (const asset of jsAssets.slice(0, 8)) {
  const named = namedChunkKey(asset.file);
  const tag = named ? ` [${named}]` : '';
  console.log(`- ${relative('.', asset.file)}${tag}: ${formatKiB(asset.rawBytes)} raw, ${formatKiB(asset.gzipBytes)} gzip`);
}

if (failures.length > 0) {
  console.error('\nBudget failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('\nBudget passed.');
