import { describe, expect, it } from 'vitest';
import { latinWoff2ForThemeFont } from '../src/utils/theme-daily-google-preload';

describe('latinWoff2ForThemeFont', () => {
  it('falls back to vendored latin weights when theme typography requests unavailable weights', () => {
    // Tin Shore (2026-12-19): Archivo Black only ships weight 400, theme headingWeight is 900.
    const paths = latinWoff2ForThemeFont('Archivo Black', 'heading', { headingWeight: '900' });
    expect(paths).toEqual(['/fonts/daily-theme/HTxqL289NzCGg4MzN6KJ7eW6CYyF_g.woff2']);
  });

  it('preloads each required weight that exists in the latin map', () => {
    const paths = latinWoff2ForThemeFont('IBM Plex Sans', 'body', { bodyWeight: '400' });
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.every((p) => p.startsWith('/fonts/daily-theme/'))).toBe(true);
  });
});