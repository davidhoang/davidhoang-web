import { describe, expect, it } from 'vitest';
import { latinWoff2ForThemeFont } from '../src/utils/theme-daily-google-preload';

describe('latinWoff2ForThemeFont', () => {
  it('falls back to vendored latin weights when theme typography requests unavailable weights', () => {
    // Oswald narrow vendoring ships weight 700 only; headingWeight 900 falls back to closest latin file.
    const paths = latinWoff2ForThemeFont('Oswald', 'heading', { headingWeight: '900' });
    expect(paths).toEqual(['/fonts/daily-theme/TK3_WkUHHAIjg75cFRf3bXL8LICs1xZosUZiZQ.woff2']);
  });

  it('preloads each required weight that exists in the latin map', () => {
    const paths = latinWoff2ForThemeFont('IBM Plex Sans', 'body', { bodyWeight: '400' });
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.every((p) => p.startsWith('/fonts/daily-theme/'))).toBe(true);
  });
});