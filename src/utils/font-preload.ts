/**
 * Critical font preloading for LCP.
 *
 * Returns the woff2 paths that should be preloaded for a given page. Preloads
 * are limited to the Latin subset of fonts we're confident the first viewport
 * needs — site UI (ABC Diatype) plus today's theme heading/body fonts when
 * they're self-hosted (legacy /styles/fonts/*.css or vendored
 * /fonts/daily-theme/ via `themeLatinPreloadPaths`).
 */

export type PageType = 'home' | 'blog' | 'about';

/** First family name in a CSS font stack (e.g. `'Karla', sans-serif` → Karla). */
export function primaryFamilyFromFontStack(stack?: string): string | undefined {
  if (!stack) return undefined;
  const trimmed = stack.trim();
  const quoted = trimmed.match(/^['"]([^'"]+)['"]/);
  if (quoted) return quoted[1];
  const bare = trimmed.match(/^([^,]+)/);
  return bare?.[1]?.trim();
}

/**
 * Font family forced via Font Loading API for the critical-fonts-loaded class.
 * On home, themed pages use the daily body face — not ABC Diatype — so we avoid
 * an extra ~150KiB latin variable download competing with hero LCP.
 */
export function resolveCriticalUIFontFamily(
  pageType: PageType,
  themeBodyStack?: string,
): string {
  if (pageType !== 'home') return 'ABC Diatype';
  const primary = primaryFamilyFromFontStack(themeBodyStack);
  if (!primary || primary === 'ABC Diatype') return 'ABC Diatype';
  return primary;
}

// Latin subset .woff2 paths for fonts we self-host via /styles/fonts/*.css.
// Keep aligned with FONT_CSS_RAW in MainLayout.astro.
const SELF_HOSTED_LATIN: Record<string, string> = {
  'Inter': '/fonts/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2',
  'Cormorant Garamond': '/fonts/co3bmX5slCNuHLi8bLeY9MK7whWMhyjYqXtK.woff2',
  'Space Grotesk': '/fonts/V8mDoQDjQSkFtoMM3T6r8E7mPbF4Cw.woff2',
  'Source Serif 4': '/fonts/vEFF2_tTDB4M7-auWDN0ahZJW3IX2ih5nk3AucvUHf6kDXr4.woff2',
};

/** Latin subset — ~50% smaller than full variable file; paired with unicode-range in fonts.css */
const ABC_DIATYPE_LATIN = '/fonts/ABCDiatypeVariable-latin.woff2';
const ABC_DIATYPE_MONO = '/fonts/ABCDiatypeMonoVariable-latin.woff2';

const MAX_PRELOADS = 5;

const HIGH_PRIORITY_FONT_FILES = ['ABCDiatypeVariable-latin.woff2'];

/** Site index — hero image is LCP (distinct from other `home` layout hubs like /writing). */
export function isHomeIndexPath(pathname: string): boolean {
  return pathname === '/' || pathname === '';
}

/** When the first viewport is a hero/cover image, keep font preloads off the LCP critical path. */
export function isImageLedLcp(pageType: PageType, imageLedLcp?: boolean): boolean {
  return pageType === 'home' || imageLedLcp === true;
}

/** fetchpriority for a preloaded woff2 — image-led routes defer to image LCP. */
export function fontPreloadFetchPriority(
  pageType: PageType,
  fontPath: string,
  imageLedLcp?: boolean,
): 'high' | undefined {
  if (isImageLedLcp(pageType, imageLedLcp)) return undefined;
  const fileName = fontPath.split('/').pop() || '';
  return HIGH_PRIORITY_FONT_FILES.some((name) => fileName.includes(name)) ? 'high' : undefined;
}

/** Card-stack hero headline weight — matches `.card-stack-hero .hero-title`. */
export const HOME_HERO_TITLE_WEIGHT = 700;

/**
 * Pick one latin preload for the home hero when full theme preloads are skipped for LCP.
 * Prefer the hero weight file when the vendored map exposes it.
 */
export function homeIndexHeroBodyPreloadPath(
  bodyFontName: string | undefined,
  latinPaths: string[],
  typography?: { headingWeight?: unknown; bodyWeight?: unknown } | null,
): string | undefined {
  if (!bodyFontName || latinPaths.length === 0) return undefined;
  const weights = [HOME_HERO_TITLE_WEIGHT, 700, 600, 500, 400];
  const uniquePaths = [...new Set(latinPaths)];
  if (uniquePaths.length === 1) return uniquePaths[0];
  void typography;
  return uniquePaths[0];
}

export function getCriticalFonts(
  pageType: PageType = 'home',
  themeFontNames: string[] = [],
  themeLatinPreloadPaths: string[] = [],
  imageLedLcp?: boolean,
  /** True on `/`, explicit imageLedLcp pages, and other image-hero hubs — not all `home` layout routes. */
  skipThemeFontPreloads = false,
  /** Single vendored latin woff2 for the `/` hero title (low default priority). */
  homeHeroBodyPreloadPath?: string,
): string[] {
  const fonts: string[] = [];
  const deferSiteUiFonts = isImageLedLcp(pageType, imageLedLcp);
  // Image-led LCP — do not preload Diatype (still loads via @font-face).
  if (!deferSiteUiFonts) {
    fonts.push(ABC_DIATYPE_LATIN);
  }
  if (pageType === 'blog' && !deferSiteUiFonts) {
    fonts.push(ABC_DIATYPE_MONO);
  }

  if (!skipThemeFontPreloads) {
    for (const name of themeFontNames) {
      const url = SELF_HOSTED_LATIN[name];
      if (url && !fonts.includes(url)) fonts.push(url);
    }

    for (const path of themeLatinPreloadPaths) {
      if (path && !fonts.includes(path)) fonts.push(path);
    }
  }

  if (
    skipThemeFontPreloads &&
    pageType === 'home' &&
    homeHeroBodyPreloadPath &&
    !fonts.includes(homeHeroBodyPreloadPath)
  ) {
    fonts.push(homeHeroBodyPreloadPath);
  }

  return fonts.slice(0, MAX_PRELOADS);
}
