import { describe, expect, it } from 'vitest';
import {
  fontPreloadFetchPriority,
  getCriticalFonts,
  homeIndexHeroBodyPreloadPath,
  resolveCriticalUIFontFamily,
} from '../src/utils/font-preload';

describe('fontPreloadFetchPriority', () => {
  it('does not high-priority preload site UI fonts on home/index routes (hero image LCP)', () => {
    expect(
      fontPreloadFetchPriority('home', '/fonts/ABCDiatypeVariable-latin.woff2'),
    ).toBeUndefined();
  });

  it('high-priority preloads ABC Diatype latin subset on article and about routes', () => {
    expect(
      fontPreloadFetchPriority('blog', '/fonts/ABCDiatypeVariable-latin.woff2'),
    ).toBe('high');
    expect(
      fontPreloadFetchPriority('about', '/fonts/ABCDiatypeVariable-latin.woff2'),
    ).toBe('high');
  });

  it('does not high-priority preloads when cover/hero image is LCP', () => {
    expect(
      fontPreloadFetchPriority('blog', '/fonts/ABCDiatypeVariable-latin.woff2', true),
    ).toBeUndefined();
  });

  it('leaves theme subset preloads at default priority', () => {
    expect(
      fontPreloadFetchPriority('blog', '/fonts/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2'),
    ).toBeUndefined();
  });
});

describe('resolveCriticalUIFontFamily', () => {
  it('keeps ABC Diatype on non-home routes', () => {
    expect(resolveCriticalUIFontFamily('blog')).toBe('ABC Diatype');
    expect(resolveCriticalUIFontFamily('about')).toBe('ABC Diatype');
  });

  it('uses the themed body face on home when it is not Diatype', () => {
    expect(
      resolveCriticalUIFontFamily('home', "'Karla', -apple-system, sans-serif"),
    ).toBe('Karla');
  });

  it('falls back to ABC Diatype on home without theme stack', () => {
    expect(resolveCriticalUIFontFamily('home')).toBe('ABC Diatype');
  });
});

describe('getCriticalFonts', () => {
  it('includes mono on blog routes only', () => {
    const home = getCriticalFonts('home');
    const blog = getCriticalFonts('blog');
    expect(home.some((f) => f.includes('Mono'))).toBe(false);
    expect(blog.some((f) => f.includes('Mono'))).toBe(true);
  });

  it('preloads Source Serif 4 only when today’s theme uses it (not on every writing route)', () => {
    const serifLatin = '/fonts/vEFF2_tTDB4M7-auWDN0ahZJW3IX2ih5nk3AucvUHf6kDXr4.woff2';
    expect(getCriticalFonts('blog')).not.toContain(serifLatin);
    expect(getCriticalFonts('blog', ['Source Serif 4'])).toContain(serifLatin);
  });

  it('does not preload ABC Diatype on home (hero image LCP)', () => {
    const home = getCriticalFonts('home');
    expect(home.some((f) => f.includes('Diatype'))).toBe(false);
  });

  it('preloads latin Diatype subset on about and blog routes', () => {
    expect(getCriticalFonts('about')).toContain('/fonts/ABCDiatypeVariable-latin.woff2');
    expect(getCriticalFonts('blog')).toContain('/fonts/ABCDiatypeVariable-latin.woff2');
  });

  it('skips Diatype and mono when a cover image leads LCP on blog routes', () => {
    const blogCover = getCriticalFonts('blog', [], [], true);
    expect(blogCover.some((f) => f.includes('Diatype'))).toBe(false);
    expect(blogCover.some((f) => f.includes('Mono'))).toBe(false);
  });

  it('keeps theme subset preloads on text-led home layout routes', () => {
    const serifLatin = '/fonts/co3bmX5slCNuHLi8bLeY9MK7whWMhyjYqXtK.woff2';
    expect(getCriticalFonts('home', ['Cormorant Garamond'])).toContain(serifLatin);
  });

  it('preloads one hero body latin file on `/` when theme preloads are skipped', () => {
    const karlaLatin =
      '/fonts/daily-theme/qkB9XvYC6trAT55ZBi1ueQVIjQTD-JrIH2G7nytkHRyQ8p4wUje6bg.woff2';
    const home = getCriticalFonts('home', ['Karla'], [karlaLatin], false, true, karlaLatin);
    expect(home).toEqual([karlaLatin]);
    expect(fontPreloadFetchPriority('home', karlaLatin)).toBeUndefined();
  });

  it('homeIndexHeroBodyPreloadPath dedupes latin paths', () => {
    const path = '/fonts/daily-theme/x.woff2';
    expect(homeIndexHeroBodyPreloadPath('Karla', [path, path], null)).toBe(path);
  });

  it('skips theme subset preloads only when skipThemeFontPreloads is set', () => {
    const serifLatin = '/fonts/co3bmX5slCNuHLi8bLeY9MK7whWMhyjYqXtK.woff2';
    expect(getCriticalFonts('home', ['Cormorant Garamond'], [], false, true)).toEqual([]);
    expect(getCriticalFonts('about', ['Cormorant Garamond'], [], true, true)).toEqual([]);
    expect(getCriticalFonts('blog', ['Cormorant Garamond'], [], true, true)).toEqual([]);
    expect(getCriticalFonts('blog', ['Cormorant Garamond'])).toContain(serifLatin);
  });
});
