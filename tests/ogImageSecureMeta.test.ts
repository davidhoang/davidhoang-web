import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const distDir = join(process.cwd(), 'dist/client');

function metaContent(html: string, key: string): string | null {
  const re = new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`);
  return html.match(re)?.[1] ?? null;
}

function countMeta(html: string, key: string): number {
  const re = new RegExp(`<meta (?:property|name)="${key}" `, 'g');
  return [...html.matchAll(re)].length;
}

describe('Open Graph image type metadata (dist build)', () => {
  it('declares og:image:type and og:image:secure_url on generated-card pages', () => {
    const notesIndex = join(distDir, 'notes/index.html');
    if (!existsSync(notesIndex)) return;

    const html = readFileSync(notesIndex, 'utf8');
    expect(metaContent(html, 'og:image')).toContain('/api/og');
    expect(metaContent(html, 'og:image:secure_url')).toContain('https://');
    expect(metaContent(html, 'og:image:type')).toBe('image/png');
    expect(countMeta(html, 'og:image:secure_url')).toBe(1);
  });

  it('declares mime type for static webp hero images', () => {
    const about = join(distDir, 'about/index.html');
    if (!existsSync(about)) return;

    const html = readFileSync(about, 'utf8');
    expect(metaContent(html, 'og:image:type')).toBe('image/webp');
    expect(metaContent(html, 'og:image:secure_url')).toContain('img-david-sf.webp');
  });

  it('keeps writing posts on MainLayout-owned image tags (no duplicates)', () => {
    const post = join(distDir, 'writing/optimizing-for-agents/index.html');
    if (!existsSync(post)) return;

    const html = readFileSync(post, 'utf8');
    expect(metaContent(html, 'og:image:type')).toBe('image/png');
    expect(countMeta(html, 'og:image:secure_url')).toBe(1);
  });
});