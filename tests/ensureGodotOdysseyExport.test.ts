import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

describe('Career Odyssey Godot deploy export (poteto-mode)', () => {
  it('wires ensure export into production build before Astro', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts: { build: string } };
    expect(pkg.scripts.build).toMatch(/ensure-godot-odyssey-export\.mjs/);
    expect(pkg.scripts.build.indexOf('ensure-godot-odyssey-export')).toBeLessThan(
      pkg.scripts.build.indexOf('astro build'),
    );
  });

  it('exports only when Vercel or EXPORT_ODYSSEY is set', () => {
    const source = readFileSync(join(root, 'scripts/ensure-godot-odyssey-export.mjs'), 'utf8');
    expect(source).toContain("process.env.VERCEL === '1'");
    expect(source).toContain("process.env.EXPORT_ODYSSEY === '1'");
  });

  it('prefers local Godot on non-Vercel EXPORT_ODYSSEY builds', () => {
    const source = readFileSync(join(root, 'scripts/ensure-godot-odyssey-export.mjs'), 'utf8');
    expect(source).toContain('tryLocalGodot');
    expect(source).toMatch(/VERCEL === '1'[\s\S]*godotBinaryPath/);
  });

  it('installs Web export templates on Linux before export', () => {
    const source = readFileSync(join(root, 'scripts/ensure-godot-odyssey-export.mjs'), 'utf8');
    expect(source).toMatch(
      /process\.platform === 'linux'[\s\S]*ensureExportTemplates/,
    );
  });
});