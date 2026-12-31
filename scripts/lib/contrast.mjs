/**
 * WCAG AA Contrast Validation
 *
 * Validates and fixes color contrast ratios in generated themes
 * to ensure accessibility compliance (WCAG AA: 4.5:1 for normal text,
 * 3:1 for large text and UI components).
 */

/** @typedef {'foreground' | 'background'} ContrastAdjustTarget */
/** @typedef {{ mode: string, pair: string, foreground: string, background: string, ratio: number, target: number }} ContrastFailure */
/** @typedef {{ mode: string, pair: string, original: string, fixed: string, originalRatio: string, fixedRatio: string, target: number }} ContrastFix */

/**
 * Pairs checked for WCAG AA body-text contrast (4.5:1).
 * Exported so evals and audits stay in sync with the generator gate.
 * Optional fifth entry adjusts the background token (e.g. primary buttons use page bg as label color).
 * @type {ReadonlyArray<[string, string, number, string, ContrastAdjustTarget?]>}
 */
export const CONTRAST_PAIRS = [
  ['--color-text', '--color-bg', 4.5, 'body text on background'],
  ['--color-link', '--color-bg', 4.5, 'link on background'],
  ['--color-link-hover', '--color-bg', 4.5, 'link hover on background'],
  ['--color-muted', '--color-bg', 4.5, 'muted text on background'],
  ['--color-muted', '--color-card-bg', 4.5, 'muted text on card background'],
  ['--color-muted', '--color-sidebar-bg', 4.5, 'muted text on sidebar background'],
  ['--color-text', '--color-card-bg', 4.5, 'text on card background'],
  ['--color-text', '--color-sidebar-bg', 4.5, 'text on sidebar background'],
  ['--color-link', '--color-card-bg', 4.5, 'link on card background'],
  ['--color-link-hover', '--color-card-bg', 4.5, 'link hover on card background'],
  ['--color-nav-text', '--color-nav-bg', 4.5, 'nav text on nav background'],
  ['--color-bg', '--color-link', 4.5, 'button label on link (primary)', 'background'],
  ['--color-bg', '--color-link-hover', 4.5, 'button label on link hover', 'background'],
];

// Match variables.css for themes created before the marker token was added.
const COLOR_DEFAULTS = { '--color-highlighter': '#F4E76E' };

/** The hero's large type needs 3:1. Adjust the marker without changing body text.
 * @type {typeof CONTRAST_PAIRS}
 */
const ALL_PAIRS = [
  ...CONTRAST_PAIRS,
  ['--color-text', '--color-highlighter', 3, 'display text on hero marker', 'background'],
];

/** Last-resort foreground when lightness nudges cannot reach the target ratio. */
const EXTREME_FG_CANDIDATES = ['#000000', '#FFFFFF'];

/**
 * Parse a hex color string to RGB values
 */
function hexToRgb(hex) {
  const cleaned = hex.replace('#', '');
  const r = parseInt(cleaned.substring(0, 2), 16);
  const g = parseInt(cleaned.substring(2, 4), 16);
  const b = parseInt(cleaned.substring(4, 6), 16);
  return { r, g, b };
}

/**
 * Convert RGB to hex
 */
function rgbToHex({ r, g, b }) {
  const toHex = (c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

/**
 * Calculate relative luminance per WCAG 2.0
 * https://www.w3.org/TR/WCAG20/#relativeluminancedef
 */
function relativeLuminance({ r, g, b }) {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

/**
 * Calculate contrast ratio between two colors
 * https://www.w3.org/TR/WCAG20/#contrast-ratiodef
 */
export function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hexToRgb(hex1));
  const l2 = relativeLuminance(hexToRgb(hex2));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Darken or lighten a color to meet a target contrast ratio against a background
 */
function adjustColorForContrast(fgHex, bgHex, targetRatio) {
  const bgLum = relativeLuminance(hexToRgb(bgHex));
  const fgRgb = hexToRgb(fgHex);
  const fgLum = relativeLuminance(fgRgb);

  // Determine if we need to lighten or darken
  const fgIsLighter = fgLum > bgLum;

  let bestColor = fgHex;
  let bestRatio = contrastRatio(fgHex, bgHex);

  // Adjust in small steps
  for (let step = 0.05; step <= 1.0; step += 0.05) {
    let adjusted;
    if (fgIsLighter) {
      // Make lighter
      adjusted = {
        r: fgRgb.r + (255 - fgRgb.r) * step,
        g: fgRgb.g + (255 - fgRgb.g) * step,
        b: fgRgb.b + (255 - fgRgb.b) * step,
      };
    } else {
      // Make darker
      adjusted = {
        r: fgRgb.r * (1 - step),
        g: fgRgb.g * (1 - step),
        b: fgRgb.b * (1 - step),
      };
    }

    const adjustedHex = rgbToHex(adjusted);
    const ratio = contrastRatio(adjustedHex, bgHex);

    if (ratio >= targetRatio) {
      return adjustedHex;
    }

    if (ratio > bestRatio) {
      bestColor = adjustedHex;
      bestRatio = ratio;
    }
  }

  // If we can't reach the target by going in one direction, try the other
  for (let step = 0.05; step <= 1.0; step += 0.05) {
    let adjusted;
    if (fgIsLighter) {
      adjusted = {
        r: fgRgb.r * (1 - step),
        g: fgRgb.g * (1 - step),
        b: fgRgb.b * (1 - step),
      };
    } else {
      adjusted = {
        r: fgRgb.r + (255 - fgRgb.r) * step,
        g: fgRgb.g + (255 - fgRgb.g) * step,
        b: fgRgb.b + (255 - fgRgb.b) * step,
      };
    }

    const adjustedHex = rgbToHex(adjusted);
    const ratio = contrastRatio(adjustedHex, bgHex);

    if (ratio >= targetRatio) {
      return adjustedHex;
    }
  }

  return bestColor;
}

/**
 * Pick black or white — whichever meets the target against the background.
 * @param {string} bgHex
 * @param {number} targetRatio
 * @returns {string | null}
 */
function extremeContrastForeground(bgHex, targetRatio) {
  for (const candidate of EXTREME_FG_CANDIDATES) {
    if (contrastRatio(candidate, bgHex) >= targetRatio) {
      return candidate;
    }
  }
  return null;
}

/**
 * Nudge a foreground toward WCAG AA; fall back to black/white when hue steps stall.
 * @param {string} fgHex
 * @param {string} bgHex
 * @param {number} targetRatio
 */
function resolveForegroundContrast(fgHex, bgHex, targetRatio) {
  const adjusted = adjustColorForContrast(fgHex, bgHex, targetRatio);
  if (contrastRatio(adjusted, bgHex) >= targetRatio) {
    return adjusted;
  }
  const extreme = extremeContrastForeground(bgHex, targetRatio);
  return extreme ?? adjusted;
}

/**
 * Non-mutating audit of one color mode.
 * @returns {ContrastFailure[]}
 */
function auditMode(colors, modeName) {
  /** @type {ContrastFailure[]} */
  const failures = [];
  if (!colors) return failures;

  for (const [fgVar, bgVar, minRatio, label] of ALL_PAIRS) {
    const fg = colors[fgVar];
    const bgColor = colors[bgVar] ?? COLOR_DEFAULTS[bgVar];
    if (!fg || !bgColor) continue;

    const ratio = contrastRatio(fg, bgColor);
    if (ratio < minRatio) {
      failures.push({
        mode: modeName,
        pair: label,
        foreground: fg,
        background: bgColor,
        ratio,
        target: minRatio,
      });
    }
  }

  return failures;
}

/**
 * Validate and fix contrast issues in a theme's color mode (light or dark)
 *
 * Returns an object with { colors, fixes } where fixes lists any changes made
 */
function validateMode(colors, modeName) {
  /** @type {ContrastFix[]} */
  const fixes = [];

  const fixed = { ...colors };

  for (const entry of ALL_PAIRS) {
    const [fgVar, bgVar, minRatio, label, adjustTarget = 'foreground'] = entry;
    const fg = fixed[fgVar];
    const bgColor = fixed[bgVar] ?? COLOR_DEFAULTS[bgVar];
    if (!fg || !bgColor) continue;

    const ratio = contrastRatio(fg, bgColor);
    if (ratio < minRatio) {
      const adjustBackground = adjustTarget === 'background';
      const original = adjustBackground ? bgColor : fg;
      const resolved = adjustBackground
        ? resolveForegroundContrast(bgColor, fg, minRatio)
        : resolveForegroundContrast(fg, bgColor, minRatio);
      const newRatio = contrastRatio(
        adjustBackground ? fg : resolved,
        adjustBackground ? resolved : bgColor,
      );
      fixes.push({
        mode: modeName,
        pair: label,
        original,
        fixed: resolved,
        originalRatio: ratio.toFixed(2),
        fixedRatio: newRatio.toFixed(2),
        target: minRatio,
      });
      if (adjustBackground) {
        fixed[bgVar] = resolved;
      } else {
        fixed[fgVar] = resolved;
      }
    }
  }

  return { colors: fixed, fixes };
}

/**
 * Fix contrast on color maps before applying tokens in layouts or the theme explorer.
 * Does not mutate the source theme object.
 *
 * @param {Record<string, string>} lightColors
 * @param {Record<string, string>} darkColors
 * @returns {{ light: Record<string, string>, dark: Record<string, string> }}
 */
export function guardThemeColorModes(lightColors, darkColors) {
  const themeData = {
    colors: {
      // Reset a previous mode's custom marker when switching back to the default.
      light: { ...COLOR_DEFAULTS, ...lightColors },
      dark: { ...COLOR_DEFAULTS, ...darkColors },
    },
  };
  validateThemeContrast(themeData);
  return {
    light: themeData.colors.light,
    dark: themeData.colors.dark,
  };
}

/**
 * Non-mutating WCAG AA audit for a theme.
 * Does not change theme colors — safe for regression checks and --check mode.
 *
 * @param {object} themeData
 * @returns {ContrastFailure[]}
 */
export function auditThemeContrast(themeData) {
  /** @type {ContrastFailure[]} */
  const failures = [];

  if (themeData?.colors?.light) {
    failures.push(...auditMode(themeData.colors.light, 'light'));
  }

  if (themeData?.colors?.dark) {
    failures.push(...auditMode(themeData.colors.dark, 'dark'));
  }

  return failures;
}

/**
 * Validate and fix contrast for an entire theme.
 *
 * Modifies colors in-place and returns a list of fixes applied.
 * Prefer {@link enforceThemeContrast} at generation time so unfixable
 * palettes cannot ship.
 *
 * @param {object} themeData
 * @returns {ContrastFix[]}
 */
export function validateThemeContrast(themeData) {
  const allFixes = [];

  if (themeData.colors?.light) {
    const { colors, fixes } = validateMode(themeData.colors.light, 'light');
    themeData.colors.light = colors;
    allFixes.push(...fixes);
  }

  if (themeData.colors?.dark) {
    const { colors, fixes } = validateMode(themeData.colors.dark, 'dark');
    themeData.colors.dark = colors;
    allFixes.push(...fixes);
  }

  return allFixes;
}

/**
 * Format contrast failures for logs and error messages.
 * @param {ContrastFailure[]} failures
 */
export function formatContrastFailures(failures) {
  return failures
    .map(
      (f) =>
        `[${f.mode}] ${f.pair}: ${f.foreground} on ${f.background} ` +
        `(${f.ratio.toFixed(2)}:1 < ${f.target}:1)`,
    )
    .join('; ');
}

/**
 * Fix contrast issues, then hard-fail if any pair still misses WCAG AA.
 * Mutates theme colors in place when fixes are applied.
 *
 * @param {object} themeData
 * @returns {{ fixes: ContrastFix[], failures: ContrastFailure[] }}
 * @throws {Error} when contrast still fails after auto-fix
 */
export function enforceThemeContrast(themeData) {
  const fixes = validateThemeContrast(themeData);
  const failures = auditThemeContrast(themeData);

  if (failures.length > 0) {
    throw new Error(
      `Theme failed WCAG AA contrast checks after auto-fix (${failures.length}): ` +
        formatContrastFailures(failures),
    );
  }

  return { fixes, failures };
}
