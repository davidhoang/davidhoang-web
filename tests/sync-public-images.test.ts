import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs';
import { fork } from 'child_process';
import { join } from 'path';
import { fileURLToPath } from 'url';

/**
 * After sync, every source file exists under public/images and README.md is preserved.
 */
describe('syncPublicImages', () => {
  it('mirrors assets into public and keeps README.md', async () => {
    const { syncPublicImages, ASSETS_IMAGES_DIR, PUBLIC_IMAGES_DIR } = await import(
      '../scripts/lib/sync-public-images.mjs'
    );

    expect(existsSync(ASSETS_IMAGES_DIR)).toBe(true);

    mkdirSync(PUBLIC_IMAGES_DIR, { recursive: true });
    writeFileSync(join(PUBLIC_IMAGES_DIR, 'README.md'), '# Generated image mirror\n', 'utf8');
    writeFileSync(join(PUBLIC_IMAGES_DIR, 'stale-should-be-removed.webp'), 'stale', 'utf8');

    const result = syncPublicImages();
    expect(result.copied).toBe(true);
    expect(existsSync(join(PUBLIC_IMAGES_DIR, 'README.md'))).toBe(true);
    expect(existsSync(join(PUBLIC_IMAGES_DIR, 'stale-should-be-removed.webp'))).toBe(false);
    expect(existsSync(join(PUBLIC_IMAGES_DIR, 'img-dh.webp'))).toBe(true);
    expect(readFileSync(join(PUBLIC_IMAGES_DIR, 'README.md'), 'utf8')).toContain('Generated');
  });

  it('reclaims an abandoned lock file from a dead PID', async () => {
    const { syncPublicImages, PUBLIC_IMAGES_DIR } = await import(
      '../scripts/lib/sync-public-images.mjs'
    );
    mkdirSync(PUBLIC_IMAGES_DIR, { recursive: true });
    writeFileSync(
      join(PUBLIC_IMAGES_DIR, '.sync.lock'),
      JSON.stringify({ pid: 2_147_483_647, at: Date.now() - 60_000 }),
      'utf8',
    );

    expect(() => syncPublicImages()).not.toThrow();
    expect(existsSync(join(PUBLIC_IMAGES_DIR, '.sync.lock'))).toBe(false);
  });

  it('survives concurrent mirror runs (ENOTEMPTY regression)', async () => {
    const workerUrl = new URL('./fixtures/sync-public-images-worker.mjs', import.meta.url);
    const workers = 16;
    const results = await Promise.all(
      Array.from({ length: workers }, () =>
        new Promise<{ ok?: boolean; error?: string }>((resolve, reject) => {
          const child = fork(fileURLToPath(workerUrl), [], {
            cwd: join(fileURLToPath(new URL('..', import.meta.url))),
            silent: true,
          });
          child.on('message', (msg) => resolve(msg as { ok?: boolean; error?: string }));
          child.on('error', reject);
          child.on('exit', (code) => {
            if (code !== 0) resolve({ error: `exit ${code}` });
          });
        }),
      ),
    );
    const failures = results.filter((r) => r.error);
    expect(failures, failures.map((f) => f.error).join('\n')).toEqual([]);
  });
});
