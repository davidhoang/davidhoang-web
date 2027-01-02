import { describe, expect, it, vi } from 'vitest';
import { latinWoff2ForThemeFont } from '../src/utils/theme-daily-google-preload';

// The generated catalog changes as daily themes rotate.
vi.mock('../src/data/theme-daily-google-font-latin.json', () => ({
  default: {
    'Fixture Heading': {
      600: '/fonts/daily-theme/fixture-heading-600.woff2',
    },
    'Fixture Body': {
      300: '/fonts/daily-theme/fixture-body-300.woff2',
      400: '/fonts/daily-theme/fixture-body-400.woff2',
      600: '/fonts/daily-theme/fixture-body-600.woff2',
    },
  },
}));

describe('latinWoff2ForThemeFont', () => {
  it('falls back to a vendored latin weight when neither heading weight is available', () => {
    const paths = latinWoff2ForThemeFont('Fixture Heading', 'heading', { headingWeight: '900' });
    expect(paths).toEqual(['/fonts/daily-theme/fixture-heading-600.woff2']);
  });

  it('preloads only the available weights required for the body role', () => {
    const paths = latinWoff2ForThemeFont('Fixture Body', 'body', { bodyWeight: '400' });
    expect(paths).toEqual([
      '/fonts/daily-theme/fixture-body-400.woff2',
      '/fonts/daily-theme/fixture-body-600.woff2',
    ]);
  });
});
