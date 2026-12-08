import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HOME_OG_PREVIEW } from '../src/utils/ogVideo';

const distDir = join(process.cwd(), 'dist/client');

function metaContent(html: string, key: string): string | null {
  const re = new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`);
  return html.match(re)?.[1] ?? null;
}

describe('Twitter player cards when og:video is set (dist build)', () => {
  it('uses a player card for notes with overview YouTube embeds', () => {
    const htmlPath = join(distDir, 'notes/dynamic-interfaces/index.html');
    if (!existsSync(htmlPath)) return;

    const html = readFileSync(htmlPath, 'utf8');
    expect(metaContent(html, 'og:video')).toBe('https://www.youtube.com/embed/c4VjKcW8980');
    expect(metaContent(html, 'twitter:card')).toBe('player');
    expect(metaContent(html, 'twitter:player')).toBe('https://www.youtube.com/embed/c4VjKcW8980');
    expect(metaContent(html, 'twitter:player:width')).toBe('1280');
    expect(metaContent(html, 'twitter:player:height')).toBe('720');
  });

  it('uses a player card for the homepage Config talk MP4 preview', () => {
    const indexPath = join(distDir, 'index.html');
    if (!existsSync(indexPath)) return;

    const html = readFileSync(indexPath, 'utf8');
    expect(metaContent(html, 'twitter:card')).toBe('player');
    expect(metaContent(html, 'twitter:player:stream')).toContain('davidhoang-web-config.mp4');
    expect(metaContent(html, 'twitter:player:width')).toBe(String(HOME_OG_PREVIEW.width));
    expect(metaContent(html, 'twitter:player:height')).toBe(String(HOME_OG_PREVIEW.height));
  });

  it('keeps summary_large_image on pages without og:video', () => {
    const htmlPath = join(distDir, 'about/index.html');
    if (!existsSync(htmlPath)) return;

    const html = readFileSync(htmlPath, 'utf8');
    expect(metaContent(html, 'og:video')).toBeNull();
    expect(metaContent(html, 'twitter:card')).toBe('summary_large_image');
    expect(metaContent(html, 'twitter:player')).toBeNull();
  });
});