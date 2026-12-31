import { describe, it, expect } from 'vitest';
import {
  contrastRatio,
  validateThemeContrast,
  auditThemeContrast,
  enforceThemeContrast,
  guardThemeColorModes,
  CONTRAST_PAIRS,
} from '../scripts/lib/contrast.mjs';

describe('contrastRatio', () => {
  it('returns 21:1 for black vs white', () => {
    // Known WCAG max
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });

  it('returns 1:1 for identical colors', () => {
    expect(contrastRatio('#888888', '#888888')).toBeCloseTo(1, 5);
  });

  it('is symmetric (order does not matter)', () => {
    const a = contrastRatio('#123456', '#fedcba');
    const b = contrastRatio('#fedcba', '#123456');
    expect(a).toBeCloseTo(b, 6);
  });

  it('matches a known mid-tone value (~4.48 for #777 on white)', () => {
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 1);
  });
});

describe('validateThemeContrast', () => {
  const REQUIRED = [
    '--color-bg',
    '--color-card-bg',
    '--color-nav-bg',
    '--color-text',
    '--color-link',
    '--color-muted',
    '--color-nav-text',
  ];

  const makeColors = (overrides: Record<string, string> = {}) => {
    const base: Record<string, string> = {};
    for (const v of REQUIRED) base[v] = '#FFFFFF';
    base['--color-text'] = '#222222';
    base['--color-link'] = '#0066CC';
    base['--color-muted'] = '#555555';
    base['--color-nav-text'] = '#222222';
    return { ...base, ...overrides };
  };

  it('corrects a pale hero marker behind white text without changing the text color', () => {
    const theme = { colors: { dark: {
      '--color-bg': '#101010',
      '--color-text': '#FFFFFF',
      '--color-highlighter': '#F4E76E',
    } } };
    expect(auditThemeContrast(theme)).toMatchObject([{ target: 3, background: '#F4E76E' }]);
    validateThemeContrast(theme);
    const dark = theme.colors.dark;
    expect(dark['--color-text']).toBe('#FFFFFF');
    expect(contrastRatio(dark['--color-text'], dark['--color-highlighter'])).toBeGreaterThanOrEqual(3);
    expect(auditThemeContrast(theme)).toEqual([]);
  });

  it('checks the inherited marker and restores its default when switching back to light', () => {
    const light = { '--color-text': '#111111' };
    const dark = { '--color-text': '#EEEEEE' };
    expect(auditThemeContrast({ colors: { light, dark } })).toMatchObject([
      { mode: 'dark', target: 3, background: '#F4E76E' },
    ]);
    const guarded = guardThemeColorModes(light, dark);
    expect(guarded.light['--color-highlighter']).toBe('#F4E76E');
    expect(contrastRatio(dark['--color-text'], guarded.dark['--color-highlighter'])).toBeGreaterThanOrEqual(3);
    expect(dark).not.toHaveProperty('--color-highlighter');
  });

  it('leaves an already-compliant theme unchanged', () => {
    const theme = {
      colors: {
        light: makeColors(),
        dark: makeColors({
          '--color-bg': '#111111',
          '--color-card-bg': '#1a1a1a',
          '--color-nav-bg': '#111111',
          '--color-text': '#EEEEEE',
          '--color-highlighter': '#666600',
          '--color-link': '#88CCFF',
          '--color-muted': '#BBBBBB',
          '--color-nav-text': '#EEEEEE',
        }),
      },
    };
    const fixes = validateThemeContrast(theme);
    expect(fixes).toEqual([]);
  });

  it('fixes low-contrast text and reports a fix', () => {
    const theme = {
      colors: {
        light: makeColors({ '--color-text': '#CCCCCC' }), // way too light on white
      },
    };
    const fixes = validateThemeContrast(theme);
    expect(fixes.length).toBeGreaterThan(0);
    const textFix = fixes.find((f: any) => f.pair === 'body text on background');
    expect(textFix).toBeDefined();
    expect(Number(textFix!.fixedRatio)).toBeGreaterThanOrEqual(4.5);
    // Theme was mutated with the corrected color
    expect(theme.colors.light['--color-text']).toBe(textFix!.fixed);
  });

  it('validates light and dark modes independently', () => {
    const theme = {
      colors: {
        light: makeColors(),
        dark: makeColors({
          '--color-bg': '#111111',
          '--color-card-bg': '#1a1a1a',
          '--color-nav-bg': '#111111',
          '--color-text': '#333333', // too dark on near-black
          '--color-link': '#88CCFF',
          '--color-muted': '#BBBBBB',
          '--color-nav-text': '#EEEEEE',
        }),
      },
    };
    const fixes = validateThemeContrast(theme);
    expect(fixes.every((f: any) => f.mode === 'dark')).toBe(true);
  });

  it('is a no-op when colors block is missing', () => {
    expect(validateThemeContrast({})).toEqual([]);
    expect(validateThemeContrast({ colors: {} })).toEqual([]);
  });
});

describe('auditThemeContrast / enforceThemeContrast', () => {
  const compliant = {
    colors: {
      light: {
        '--color-bg': '#FFFFFF',
        '--color-card-bg': '#FAFAFA',
        '--color-nav-bg': '#FFFFFF',
        '--color-text': '#222222',
        '--color-link': '#0066CC',
        '--color-muted': '#555555',
        '--color-nav-text': '#222222',
      },
    },
  };

  it('audits without mutating the theme', () => {
    const theme = {
      colors: {
        light: {
          '--color-bg': '#FFFFFF',
          '--color-card-bg': '#FFFFFF',
          '--color-nav-bg': '#FFFFFF',
          '--color-text': '#CCCCCC',
          '--color-link': '#0066CC',
          '--color-muted': '#555555',
          '--color-nav-text': '#222222',
        },
      },
    };
    const before = structuredClone(theme);
    const failures = auditThemeContrast(theme);
    expect(failures.length).toBeGreaterThan(0);
    expect(theme).toEqual(before);
  });

  it('enforce leaves a compliant theme untouched', () => {
    const theme = structuredClone(compliant);
    const { fixes, failures } = enforceThemeContrast(theme);
    expect(fixes).toEqual([]);
    expect(failures).toEqual([]);
    expect(theme).toEqual(compliant);
  });

  it('enforce auto-fixes recoverable low contrast', () => {
    const theme = {
      colors: {
        light: {
          '--color-bg': '#FFFFFF',
          '--color-card-bg': '#FFFFFF',
          '--color-nav-bg': '#FFFFFF',
          '--color-text': '#BBBBBB',
          '--color-link': '#0066CC',
          '--color-muted': '#555555',
          '--color-nav-text': '#222222',
        },
      },
    };
    const { fixes } = enforceThemeContrast(theme);
    expect(fixes.length).toBeGreaterThan(0);
    expect(auditThemeContrast(theme)).toEqual([]);
  });

  it('exports AA thresholds on every registered pair', () => {
    expect(CONTRAST_PAIRS.length).toBeGreaterThanOrEqual(6);
    for (const [, , target] of CONTRAST_PAIRS) {
      expect(target).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('does not rewrite page background when fixing button and link contrast', () => {
    const theme = {
      colors: {
        light: {
          '--color-bg': '#FFFFFF',
          '--color-card-bg': '#FFFFFF',
          '--color-nav-bg': '#FFFFFF',
          '--color-sidebar-bg': '#FFFFFF',
          '--color-text': '#222222',
          '--color-link': '#88AADD',
          '--color-link-hover': '#88AADD',
          '--color-muted': '#555555',
          '--color-nav-text': '#222222',
        },
      },
    };
    enforceThemeContrast(theme);
    expect(theme.colors.light['--color-bg']).toBe('#FFFFFF');
    expect(contrastRatio(theme.colors.light['--color-bg'], theme.colors.light['--color-link'])).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(auditThemeContrast(theme)).toEqual([]);
  });

  it('guards apply-time color maps without mutating inputs', () => {
    const light = {
      '--color-bg': '#FFFFFF',
      '--color-card-bg': '#FFFFFF',
      '--color-nav-bg': '#FFFFFF',
      '--color-sidebar-bg': '#FFFFFF',
      '--color-text': '#222222',
      '--color-link': '#0066CC',
      '--color-link-hover': '#DDDDDD',
      '--color-muted': '#555555',
      '--color-nav-text': '#222222',
    };
    const dark = { ...light };
    const before = structuredClone(light);
    const guarded = guardThemeColorModes(light, dark);
    expect(light).toEqual(before);
    expect(contrastRatio(guarded.light['--color-link-hover'], guarded.light['--color-bg'])).toBeGreaterThanOrEqual(4.5);
  });
});
