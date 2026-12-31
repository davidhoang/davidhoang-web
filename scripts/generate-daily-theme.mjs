#!/usr/bin/env node

/**
 * Daily Theme Generator
 *
 * Generates a new color palette, font pairing, and layout variations
 * using Claude API. Keeps 7 days of theme history.
 *
 * When Claude is unavailable (outage, auth, rate limit, network), reuses the
 * cached last-good theme for today so the scheduled workflow can still build
 * and deploy. See scripts/lib/theme-api-fallback.mjs.
 *
 * Usage:
 *   node scripts/generate-daily-theme.mjs
 *
 * Environment:
 *   ANTHROPIC_API_KEY - Required for Claude API access (falls back to last-good if missing/unreachable)
 *   TYPESAFE_API_KEY  - Optional. When set, Jev (TypeSafe System One) reweights taste
 *                       among viewport/contrast-safe candidates. Generation still uses Claude.
 *   DAILY_THEME_SKIP_JEV=1 - Skip the Jev judge even when a key is present
 *
 * Options:
 *   --inspiration "Name"   Pick a design inspiration from the bank
 *   --recipe "id"          Force an art-direction recipe
 *   --prompt "text"        Additional creative direction
 *   --candidates 3          Number of candidates to generate in parallel, then render and rank (1-5)
 *   --time-period dawn      Force time-of-day: dawn|morning|afternoon|evening|night|lateNight
 *   --skip-render           Rank from theme data only (local fallback)
 *   --skip-jev              Skip the optional Jev taste judge
 *   --list                 List available inspirations
 *   --list-recipes         List available art-direction recipes
 *   --list-context         List context files in scripts/context/
 */

import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import Anthropic from '@anthropic-ai/sdk';
import { generateInspirationPrompt, getRotatingTimePeriod, listInspirations, TIME_PERIOD_ORDER } from './lib/inspiration.mjs';
import { loadContext, listContextFiles } from './lib/context-loader.mjs';
import { generateShowcaseSpec } from './lib/showcase-generator.mjs';
import {
  auditThemeContrast,
  enforceThemeContrast,
  formatContrastFailures,
  validateThemeContrast,
} from './lib/contrast.mjs';
import { enforceHeadingHeavierThanBody } from './lib/typography-weights.mjs';
import {
  enforceThemeRecipe,
  formatThemeRecipePrompt,
  listThemeRecipes,
} from './lib/theme-recipes.mjs';
import { scheduleThemeStructure } from './lib/theme-scheduler.mjs';
import { renderThemeSet } from './lib/theme-renderer.mjs';
import { rankThemeCandidates, recentThemeId } from './lib/theme-ranking.mjs';
import { judgeThemeCandidates } from './lib/theme-jev.mjs';
import { CARD_SHADOW_OPTIONS } from './lib/theme-validation.mjs';
import { requestThemeCandidate } from './lib/theme-candidate.mjs';
import {
  assessDiversity,
  formatRecentThemesPromptSection,
} from './lib/theme-diversity.mjs';
import {
  loadSignatureCache,
  mergeRenderResultsIntoCache,
  partitionCachedEntries,
  saveSignatureCache,
} from './lib/theme-signature-cache.mjs';
import { hexToHsl } from './lib/theme-color-distance.mjs';
import {
  ANTHROPIC_API_KEY_MISSING_CODE,
  allErrorsAreClaudeApiUnavailable,
  createClaudeApiUnavailableError,
  loadDailyThemesData,
  loadLastGoodTheme,
  saveLastGoodTheme,
  resolveLastGoodFallback,
} from './lib/theme-api-fallback.mjs';

const DEFAULT_THEME_CANDIDATE_COUNT = process.env.GITHUB_ACTIONS ? 5 : 3;
const CANDIDATE_LENSES = [
  'Typography-led: maximize hierarchy and font contrast while keeping surfaces restrained.',
  'Material-led: make card treatment, borders, radius, image crop, and density carry the concept.',
  'Color-led: create a memorable palette and image treatment while preserving the recipe hierarchy.',
  'Rhythm-led: push the contrast between dense detail and generous breathing room.',
  'Restraint-led: remove one expected effect and make the remaining primitives exceptionally precise.',
];

// Color conversion helpers for surface harmony validation

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = join(__dirname, '..');
const THEME_PROMPT_PATH = join(__dirname, 'theme-prompt.md');
const FONTS_PATH = join(__dirname, 'data', 'fonts.json');

// Load .env file
const envPath = join(rootDir, '.env');
try {
  const envFile = readFileSync(envPath, 'utf-8');
  envFile.split('\n').forEach(line => {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const value = match[2].trim().replace(/^["']|["']$/g, '');
      if (key && value && !process.env[key]) {
        process.env[key] = value;
      }
    }
  });
} catch (error) {
  // .env file doesn't exist, rely on environment variables
}

/**
 * Load the creative direction from theme-prompt.md
 */
function loadThemePromptFile() {
  try {
    return readFileSync(THEME_PROMPT_PATH, 'utf-8');
  } catch (error) {
    console.warn('Warning: theme-prompt.md not found, using defaults');
    return '';
  }
}

/**
 * Load recent themes for diversity checks and prompt context.
 * @param {string | null} excludeDate - Skip a date (e.g. when regenerating today)
 */
function loadRecentThemes(excludeDate = null) {
  const themesPath = join(rootDir, 'src', 'data', 'daily-themes.json');
  try {
    const themesData = JSON.parse(readFileSync(themesPath, 'utf-8'));
    return themesData.themes.filter((t) => !excludeDate || t.date !== excludeDate);
  } catch {
    return [];
  }
}

function loadRecentSuccessfulBuilds(limit = 7) {
  const logPath = join(rootDir, 'src', 'data', 'build-log.json');
  try {
    const logData = JSON.parse(readFileSync(logPath, 'utf-8'));
    return (logData.builds || [])
      .filter((build) => build.status && build.status !== 'error')
      .slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * Load fonts from fonts.json (generated by fetch-google-fonts.mjs)
 */
function loadFontsData() {
  try {
    return JSON.parse(readFileSync(FONTS_PATH, 'utf-8'));
  } catch (error) {
    console.warn('Warning: fonts.json not found, using fallback fonts');
    return null;
  }
}

// Google Fonts - diverse range for heading/body pairings (fallback)
const HEADING_FONTS = [
  // Serifs - elegant and editorial
  { name: 'Playfair Display', category: 'serif', weight: '400;500;600;700;800;900' },
  { name: 'Cormorant Garamond', category: 'serif', weight: '300;400;500;600;700' },
  { name: 'Libre Baskerville', category: 'serif', weight: '400;700' },
  { name: 'Lora', category: 'serif', weight: '400;500;600;700' },
  { name: 'Fraunces', category: 'serif', weight: '300;400;500;600;700;800;900' },
  { name: 'DM Serif Display', category: 'serif', weight: '400' },
  { name: 'Bodoni Moda', category: 'serif', weight: '400;500;600;700;800;900' },
  // Sans-serifs - modern and clean
  { name: 'Space Grotesk', category: 'sans-serif', weight: '300;400;500;600;700' },
  { name: 'Outfit', category: 'sans-serif', weight: '300;400;500;600;700;800;900' },
  { name: 'Syne', category: 'sans-serif', weight: '400;500;600;700;800' },
  { name: 'Plus Jakarta Sans', category: 'sans-serif', weight: '300;400;500;600;700;800' },
  // Display & unique
  { name: 'Unbounded', category: 'display', weight: '300;400;500;600;700;800;900' },
  { name: 'Bricolage Grotesque', category: 'display', weight: '300;400;500;600;700;800' },
  { name: 'Bebas Neue', category: 'display', weight: '400' },
  { name: 'Anton', category: 'display', weight: '400' },
];

const BODY_FONTS = [
  // Readable serifs
  { name: 'Source Serif 4', category: 'serif', weight: '300;400;500;600;700' },
  { name: 'Crimson Text', category: 'serif', weight: '400;600;700' },
  { name: 'Merriweather', category: 'serif', weight: '300;400;700;900' },
  { name: 'Literata', category: 'serif', weight: '300;400;500;600;700' },
  // Clean sans-serifs
  { name: 'Inter', category: 'sans-serif', weight: '300;400;500;600;700' },
  { name: 'IBM Plex Sans', category: 'sans-serif', weight: '300;400;500;600;700' },
  { name: 'Work Sans', category: 'sans-serif', weight: '300;400;500;600;700' },
  { name: 'Nunito Sans', category: 'sans-serif', weight: '300;400;500;600;700' },
  { name: 'DM Sans', category: 'sans-serif', weight: '300;400;500;600;700' },
  { name: 'Instrument Sans', category: 'sans-serif', weight: '400;500;600;700' },
];

/**
 * Build the theme prompt with dynamic font list
 */
function buildThemePrompt(headingFonts, bodyFonts) {
  // Format fonts with mood info for Claude
  const formatFont = (f) => {
    const moods = f.moods ? ` [${f.moods.join(', ')}]` : '';
    return `- ${f.name} (${f.category})${moods}`;
  };

  const headingFontList = headingFonts.map(formatFont).join('\n');
  const bodyFontList = bodyFonts.map(formatFont).join('\n');

  return `You are an art director creating a clearly different daily theme for a portfolio website. Make the scheduled recipe immediately legible through one dominant gesture and disciplined supporting choices.

## CRITICAL: MAKE THE RECIPE OBVIOUS
- Someone visiting two days in a row should think "Wow, this looks completely different!"
- Every element should reinforce the theme's personality
- The theme should feel intentionally recomposed, not like a color tweak or a pile of effects

## COLOR REQUIREMENTS (BE SPECIFIC)
Light mode backgrounds — use a deliberate near-neutral or tint rather than accidental default white:
- Warm: #FFF5E6 (peach), #FEF3E2 (cream), #FDEBD0 (sand), #FDEDEC (blush), #FDF2E9 (apricot)
- Cool: #E8F6F3 (mint), #EBF5FB (ice), #F4ECF7 (lavender), #E8DAEF (lilac), #D5F5E3 (seafoam)
- Bold: #FCF3CF (lemon), #FADBD8 (rose), #D4EFDF (sage), #D6EAF8 (sky)

Dark mode backgrounds — use a deliberate near-neutral or tint rather than pure black:
- Warm: #1A0F0A (chocolate), #1C1410 (espresso), #2C1810 (mahogany), #261A11 (umber)
- Cool: #0A1628 (navy), #0D1F22 (forest), #1A1A2E (midnight), #16213E (deep blue), #1B1B3A (purple night)
- Bold: #0F2027 (dark teal), #1A1A2E (indigo night), #2D132C (wine)

Link colors — create an unmistakable, accessible accent. Use saturation for energetic recipes and deeper tonal contrast for restrained recipes:
- Electric: #FF6B35, #00D4AA, #FF3366, #00BFFF, #FFD700, #FF1493, #00FF7F, #FF4500
- Rich: #E63946, #2A9D8F, #E9C46A, #F4A261, #264653, #023E8A, #9D4EDD

## NAVIGATION — DO NOT VARY
The site nav is fixed across all themes. Do NOT include a \`navigation\` field in your JSON output. Nav style, height, and padding are off-limits — they cause layout breakage at small viewports. Express theme personality through typography, color, padding, and card treatments instead.

## CARD TREATMENTS - VARY THE FEEL!
Cards can be: project cards, content blocks, any boxed element
- cardStyle: "flat" (no shadow, border only) | "elevated" (shadow) | "outlined" (strong border) | "filled" (solid bg) — cards must always be opaque, never transparent
- cards.shadow: ${CARD_SHADOW_OPTIONS.map((shadow) => JSON.stringify(shadow)).join(' | ')} — choose exactly one of these values; do not invent other shadows
- cardBorderWidth: "0px" | "1px" | "2px" | "3px"
- cardPadding: "1rem" to "2rem"

## FONT PAIRINGS - USE TWO FONTS!
You MUST pick a HEADING font and a BODY font - they should contrast but complement.
Each font has mood tags in brackets to help you match fonts to the theme personality.

HEADING FONTS (for h1, h2, h3, nav):
${headingFontList}

BODY FONTS (for paragraphs, lists, general text):
${bodyFontList}

Great pairings contrast categories:
- Serif heading + Sans body = Editorial elegance (Playfair Display + Inter)
- Display heading + Serif body = Bold statement (Bebas Neue + Literata)
- Sans heading + Sans body = Clean modern (Outfit + DM Sans)
- Serif heading + Serif body = Classic literary (Bodoni Moda + Source Serif 4)

## TYPOGRAPHY - MAKE IT FEEL DIFFERENT!
**HIERARCHY RULE (non-negotiable):** \`headingWeight\` MUST be a **larger number** than \`bodyWeight\` on the 100–900 scale (e.g. body 400 → heading at least 500). Aim for at least **+100** between them so headings read clearly above body copy. Never output equal weights; never make body heavier than headings.

Mix up these dramatically (within that rule):
- headingWeight: use **500–900** for most themes; **400** only if body is **300**
- bodyWeight: **300–500** typical for readable paragraphs (must stay below headingWeight)
- bodyLineHeight: "1.5" (compact/dense) vs "2.0" (airy/spacious)
- letterSpacing: "-0.03em" (tight/modern) vs "0.05em" (loose/classic)
- headingLetterSpacing: "-0.04em" (compressed) vs "0.08em" (expanded/uppercase feel)
- headingTransform: "none" | "uppercase" | "lowercase"

## LAYOUT - CREATE DISTINCT PERSONALITIES!
- borderRadius: "0px" (brutalist) to "24px" (soft); pill radii are reserved for fixed component primitives
- sectionSpacing: "2rem" (compact) vs "6rem" (dramatic whitespace)
- contentPadding: "1rem" (minimum inset) vs "2rem" (cushioned) — never below 1rem
- containerMaxWidth: "640px" (narrow/focused) to "1200px" (wide/expansive)

LAYOUT + GRID HARMONY RULES:
- Multi-column grids need room! Match containerMaxWidth to gridStyle:
  - "standard": any width works (640px-1200px)
  - "asymmetric"/"split": use 1000px-1200px
  - "magazine": use 1100px-1200px
  - "sidebar": use 1000px-1200px
- sectionSpacing is used as grid gap — keep ≤4rem for containers under 900px
- contentPadding: minimum 1rem, max 2rem (never 0 or tiny values — looks broken next to full-width hero)
- Body text and grids MUST stay within the viewport — no accidental horizontal overflow

CRITICAL LAYOUT RULES:
1. Never add top margins or padding to the main container that would clip or push down the hero section. The hero must always be fully visible without any awkward gaps at the top. Top spacing should come from the navigation height only, not from container margins.
2. Pages with hero images (like About) must have the hero extend fully to the top of the viewport beneath the navigation. No background color should be visible between the nav and the hero image.
3. The shader/background color should never create a visible gap or border above the main content area.

BACKGROUND COLOR + PADDING HARMONY RULES:
4. When using a tinted --color-bg, ALL surface colors MUST form a smooth visual hierarchy — no jarring jumps between bg, card-bg, sidebar-bg, and nav-bg. These should be tonal variations of the same hue (e.g., if bg is warm peach, card-bg should be a slightly lighter or darker peach, NOT a completely different color).
5. --color-card-bg should be within ~5% lightness of --color-bg. Cards should feel embedded in the page, not floating on a mismatched surface.
6. --color-sidebar-bg should also be a close tonal neighbor of --color-bg — same hue, slightly shifted lightness.
7. --color-nav-bg should blend seamlessly with the page. Never use a nav background that creates a harsh band of color against the page bg.
8. When contentPadding is at the minimum (1rem), avoid high-contrast card styles like "outlined" or "filled" — tight inset makes color boundaries feel cramped. Minimum-padding themes work best with "flat" or "elevated" cards.
9. sectionSpacing must be >= "2rem" when using tinted backgrounds to give visual breathing room between content blocks. Dense themes (sectionSpacing < 2rem) should only use neutral/white backgrounds.

## HERO LAYOUT - SET THE TONE!
The hero section is the first thing visitors see - make it count with a SPATIAL layout:
- "stacked-fan": Classic fanned card stack, centered and balanced - familiar, refined
- "editorial": Split-screen with title left, cards cascading vertically right - magazine cover feel
- "scattered": Cards tossed organically across viewport, seeded by date - editorial, playful
- "rolodex": 3D perspective carousel with depth navigation - bold, interactive
- "cinematic": Featured hero card with filmstrip navigation - immersive, dramatic

## LINK STYLES - PERSONALITY IN INTERACTIONS!
How links look and behave says a lot about the design:
- "underline": Classic underline, timeless
- "highlight": Background highlight on hover (like a highlighter)
- "animated-underline": Underline grows/animates on hover
- "color-only": No underline, just color change
- "bracket": Decorative brackets appear on hover

## BACKGROUND TEXTURE - ADD DEPTH!
Subtle CSS-based textures (no images):
- "none": Clean, solid color
- "grain": Subtle film grain noise effect
- "dots": Polka dot pattern
- "grid": Faint grid lines
- "gradient": Subtle gradient overlay

## IMAGE TREATMENTS - PORTFOLIO PERSONALITY!
How images appear affects the whole feel:
- imageStyle: "vivid" (full color, punchy) | "muted" (slightly desaturated) | "grayscale" (B&W) | "duotone" (tinted)
- imageHover: "zoom" (scale up) | "lift" (shadow + translate) | "colorize" (grayscale to color) | "glow" (subtle glow) | "none"
- imageOpacity: "1" (full) | "0.9" | "0.85" (slightly faded for texture)
- imageBorderRadius: "0px" to "24px" (match or contrast with layout radius)

## FOOTER STYLES - END WITH IMPACT!
The footer can dramatically change the feel of the entire page:
- "classic": Default clean grid, simple border-top
- "minimal": Centered, sparse, no headers, all links inline
- "brutalist": Inverted colors (bg becomes text color), heavy borders, uppercase, loud
- "inverted": Sidebar-bg background with CTA button for email
- "editorial": Double border, large italic email CTA, newspaper feel
- "gradient": Fading gradient background into sidebar color
- "boxed": Footer contained in a rounded card
- "retro": Dashed border, monospace fonts, terminal feel
- "split": Two-column asymmetric layout
- "marquee": Animated scrolling email (use sparingly!)

Match footer to theme personality:
- Swiss/Grid themes → brutalist or minimal
- Editorial/Serif themes → editorial or classic
- Modern/Tech themes → gradient or boxed
- Playful themes → retro or marquee

## SHADER BACKGROUNDS - SUBTLE CANVAS MAGIC!
WebGL shader effects for dynamic, living backgrounds (via Paper Design):
- "none": No shader, just solid color
- "grain": Film grain texture - classic, editorial feel
- "mesh-gradient": Flowing animated color gradients - modern, dreamy
- "neuro": Organic neural network patterns - tech, futuristic
- "waves": Gentle wave animations - calm, oceanic
- "dot-grid": Animated dot grid pattern - Swiss, geometric
- "swirl": Hypnotic swirling patterns - playful, psychedelic
- "perlin": Perlin noise clouds - organic, natural
- "simplex": Simplex noise patterns - smooth, ethereal

Shader colors should use 2-4 colors from the theme palette (link color, accent, bg variants).
Keep opacity subtle (0.05-0.15) so content remains readable.

Match shaders to theme:
- Editorial/Classic → grain or none
- Swiss/Grid → dot-grid or waves
- Tech/Modern → neuro or mesh-gradient
- Dreamy/Soft → mesh-gradient or perlin
- Bold/Experimental → swirl or simplex

Generate a JSON object with this EXACT structure (no markdown, just raw JSON):
{
  "name": "Theme Name (2-3 words, evocative)",
  "description": "One sentence describing the mood/inspiration",
  "colors": {
    "colorScheme": "complementary|triadic|analogous|split-complementary",
    "contrastMode": "standard|high|low",
    "light": {
      "--color-text": "#hex",
      "--color-bg": "#hex (deliberate near-neutral or tint)",
      "--color-link": "#hex (clear accessible accent)",
      "--color-link-hover": "#hex",
      "--color-border": "#hex",
      "--color-muted": "#hex",
      "--color-sidebar-bg": "#hex",
      "--color-nav-bg": "#hex",
      "--color-nav-text": "#hex",
      "--color-card-bg": "#hex (slightly different from bg)"
    },
    "dark": {
      "--color-text": "#hex",
      "--color-bg": "#hex (deliberate near-neutral or tint)",
      "--color-link": "#hex (clear accessible accent)",
      "--color-link-hover": "#hex",
      "--color-border": "#hex",
      "--color-muted": "#hex",
      "--color-sidebar-bg": "#hex",
      "--color-nav-bg": "#hex",
      "--color-nav-text": "#hex",
      "--color-card-bg": "#hex"
    }
  },
  "fonts": {
    "heading": "Font Name for headings",
    "body": "Font Name for body text"
  },
  "typography": {
    "headingWeight": "500-900 (must be > bodyWeight)",
    "bodyWeight": "300-500 (must be < headingWeight)",
    "bodyLineHeight": "1.5-2.0",
    "letterSpacing": "-0.03em to 0.05em",
    "headingLetterSpacing": "-0.04em to 0.08em",
    "headingTransform": "none|uppercase|lowercase",
    "scaleRatio": "1.2|1.333|1.414|1.618|2.0 (type scale ratio)",
    "fontVariationSettings": "normal"
  },
  "cards": {
    "style": "flat|elevated|outlined|filled",
    "shadow": ${JSON.stringify(CARD_SHADOW_OPTIONS.join('|'))},
    "borderWidth": "0px-3px",
    "padding": "1rem-2rem"
  },
  "layout": {
    "borderRadius": "0px-24px",
    "containerMaxWidth": "640px-1200px",
    "sectionSpacing": "2rem-6rem",
    "contentPadding": "1rem-2rem",
    "gridStyle": "standard|asymmetric|split|magazine|sidebar"
  },
  "hero": {
    "layout": "stacked-fan|editorial|scattered|rolodex|cinematic"
  },
  "links": {
    "style": "underline|highlight|animated-underline|color-only|bracket"
  },
  "background": {
    "texture": "none|grain|dots|grid|gradient"
  },
  "images": {
    "style": "vivid|muted|grayscale|duotone",
    "hover": "zoom|lift|colorize|glow|none",
    "opacity": "0.85-1",
    "borderRadius": "0px-24px"
  },
  "footer": {
    "style": "classic|minimal|brutalist|inverted|editorial|gradient|boxed|retro|split|marquee"
  },
  "shader": {
    "type": "none|grain|mesh-gradient|neuro|waves|dot-grid|swirl|perlin|simplex",
    "colors": ["#color1", "#color2", "#color3 (optional)"]
  }
}

EXAMPLE COHESIVE THEMES (use as quality bars, never as templates to copy):
1. "Concrete Chorus" — poster recipe, warm gray + vermilion, condensed uppercase display, flat sharp cards, grayscale imagery, no shader
2. "Field Notes" — journal recipe, moss paper palette, serif/sans pairing, magazine grid, muted imagery, editorial footer, no shader
3. "Blue Archive" — index recipe, navy + cyan, compact technical type, outlined cards, sidebar grid, dot-grid shader
4. "Afterimage Hall" — gallery recipe, tonal violet, cinematic hero, filled soft cards, vivid imagery, barely visible mesh-gradient shader
5. "Tangerine Static" — playground recipe, cream + electric orange, scattered hero, filled cards, animated links, no shader

Today is ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} - let this inspire a UNIQUE theme!`;
}

function buildFontStack(fontInfo) {
  if (fontInfo.category === 'sans-serif') {
    return `'${fontInfo.name}', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
  }
  if (fontInfo.category === 'display') {
    return `'${fontInfo.name}', 'Helvetica Neue', Arial, sans-serif`;
  }
  return `'${fontInfo.name}', Georgia, 'Times New Roman', serif`;
}

/**
 * Parse and normalize raw theme JSON from Claude.
 */
function normalizeThemeData(themeData, headingFonts, bodyFonts, context, recipe, schedule) {
  const allFonts = [...headingFonts, ...bodyFonts];

  if (themeData.fonts) {
    const headingInfo = headingFonts.find(f => f.name === themeData.fonts.heading) || headingFonts[0];
    const bodyInfo = bodyFonts.find(f => f.name === themeData.fonts.body) || bodyFonts[0];

    themeData.fonts = {
      heading: {
        name: headingInfo.name,
        url: headingInfo.url || `https://fonts.googleapis.com/css2?family=${headingInfo.name.replace(/ /g, '+')}:wght@${headingInfo.weight}&display=swap`,
        category: headingInfo.category,
        stack: headingInfo.stack || buildFontStack(headingInfo)
      },
      body: {
        name: bodyInfo.name,
        url: bodyInfo.url || `https://fonts.googleapis.com/css2?family=${bodyInfo.name.replace(/ /g, '+')}:wght@${bodyInfo.weight}&display=swap`,
        category: bodyInfo.category,
        stack: bodyInfo.stack || buildFontStack(bodyInfo)
      }
    };

    themeData.font = themeData.fonts.heading;
  } else if (themeData.font) {
    const fontInfo = allFonts.find(f => f.name === themeData.font.name);
    if (fontInfo) {
      themeData.font.url = fontInfo.url || `https://fonts.googleapis.com/css2?family=${fontInfo.name.replace(/ /g, '+')}:wght@${fontInfo.weight}&display=swap`;
      themeData.font.category = fontInfo.category;
      themeData.font.stack = fontInfo.stack || buildFontStack(fontInfo);
    } else {
      const fallback = headingFonts[0];
      themeData.font.name = fallback.name;
      themeData.font.category = fallback.category;
      themeData.font.url = fallback.url || `https://fonts.googleapis.com/css2?family=${fallback.name.replace(/ /g, '+')}:wght@${fallback.weight}&display=swap`;
      themeData.font.stack = fallback.stack || buildFontStack(fallback);
    }

    themeData.fonts = {
      heading: themeData.font,
      body: themeData.font
    };
  }

  enforceThemeRecipe(themeData, recipe, schedule);

  const validGridStyles = ['standard', 'asymmetric', 'split', 'magazine', 'sidebar'];
  if (!themeData.layout) themeData.layout = {};
  if (!validGridStyles.includes(themeData.layout.gridStyle)) {
    themeData.layout.gridStyle = 'standard';
  }

  const multiColGrids = ['asymmetric', 'split', 'sidebar'];
  const wideGrids = ['magazine'];
  const containerPx = parseInt(themeData.layout.containerMaxWidth) || 1200;
  if (multiColGrids.includes(themeData.layout.gridStyle) && containerPx < 1000) {
    themeData.layout.containerMaxWidth = '1000px';
  }
  if (wideGrids.includes(themeData.layout.gridStyle) && containerPx < 1100) {
    themeData.layout.containerMaxWidth = '1100px';
  }

  const sectionPx = parseFloat(themeData.layout.sectionSpacing) || 4;
  if (sectionPx > 6) {
    themeData.layout.sectionSpacing = '6rem';
  }
  const contentPx = parseFloat(themeData.layout.contentPadding) || 1.5;
  if (contentPx < 1) {
    themeData.layout.contentPadding = '1rem';
    console.log(`  contentPadding raised to minimum 1rem (was ${contentPx}rem)`);
  }
  if (contentPx > 2) {
    themeData.layout.contentPadding = '2rem';
  }

  if (!themeData.typography) themeData.typography = {};
  const scaleRatio = parseFloat(themeData.typography.scaleRatio);
  if (isNaN(scaleRatio) || scaleRatio < 1.0 || scaleRatio > 3.0) {
    themeData.typography.scaleRatio = '1.333';
  } else {
    themeData.typography.scaleRatio = String(scaleRatio);
  }
  if (themeData.typography.fontVariationSettings != null) {
    const fvs = String(themeData.typography.fontVariationSettings).trim();
    if (fvs === '' || fvs === 'normal') {
      themeData.typography.fontVariationSettings = 'normal';
    } else {
      themeData.typography.fontVariationSettings = fvs;
    }
  } else {
    themeData.typography.fontVariationSettings = 'normal';
  }

  enforceHeadingHeavierThanBody(themeData.typography);

  if (!themeData.hero) themeData.hero = {};
  const validHeroLayouts = ['stacked-fan', 'editorial', 'scattered', 'rolodex', 'cinematic'];
  const legacyHeroMap = {
    'centered': 'stacked-fan',
    'left-aligned': 'editorial',
    'minimal': 'scattered',
    'bold': 'rolodex',
  };
  if (legacyHeroMap[themeData.hero.layout]) {
    themeData.hero.layout = legacyHeroMap[themeData.hero.layout];
  }
  if (!validHeroLayouts.includes(themeData.hero.layout)) {
    themeData.hero.layout = 'stacked-fan';
  }

  if (!themeData.colors) themeData.colors = {};
  const validColorSchemes = ['complementary', 'triadic', 'analogous', 'split-complementary'];
  if (!validColorSchemes.includes(themeData.colors.colorScheme)) {
    themeData.colors.colorScheme = 'complementary';
  }
  const validContrastModes = ['standard', 'high', 'low'];
  if (!validContrastModes.includes(themeData.colors.contrastMode)) {
    themeData.colors.contrastMode = 'standard';
  }

  // Start from the site's default marker, then tune it for each text color.
  for (const mode of ['light', 'dark']) {
    const colors = themeData.colors[mode];
    if (colors) colors['--color-highlighter'] ||= '#F4E76E';
  }

  const contrastFixes = validateThemeContrast(themeData);
  if (contrastFixes.length > 0) {
    console.log(`\nContrast fixes applied (${contrastFixes.length}):`);
    for (const fix of contrastFixes) {
      console.log(`  [${fix.mode}] ${fix.pair}: ${fix.original} → ${fix.fixed} (${fix.originalRatio} → ${fix.fixedRatio}, target: ${fix.target}:1)`);
    }
  } else {
    console.log('\nAll color pairs pass WCAG AA contrast checks.');
  }

  for (const mode of ['light', 'dark']) {
    const colors = themeData.colors?.[mode];
    if (!colors) continue;

    const bg = colors['--color-bg'];
    const cardBg = colors['--color-card-bg'];
    const sidebarBg = colors['--color-sidebar-bg'];
    const navBg = colors['--color-nav-bg'];

    if (bg) {
      const bgHsl = hexToHsl(bg);
      if (bgHsl) {
        for (const [prop, surface] of [['--color-card-bg', cardBg], ['--color-sidebar-bg', sidebarBg], ['--color-nav-bg', navBg]]) {
          if (!surface) continue;
          const surfaceHsl = hexToHsl(surface);
          if (!surfaceHsl) continue;

          const hueDiff = Math.abs(surfaceHsl.h - bgHsl.h);
          const wrappedDiff = Math.min(hueDiff, 360 - hueDiff);
          if (wrappedDiff > 30 && bgHsl.s > 5) {
            const fixed = hslToHex(bgHsl.h, Math.min(surfaceHsl.s, bgHsl.s + 10), surfaceHsl.l);
            console.log(`  [${mode}] ${prop}: hue realigned ${surface} → ${fixed} (hue diff was ${Math.round(wrappedDiff)}°)`);
            colors[prop] = fixed;
          }
        }
      }
    }
  }

  // Surface hue realignment can break text/link contrast — re-enforce before shipping.
  const { fixes: postHarmonyContrastFixes } = enforceThemeContrast(themeData);
  if (postHarmonyContrastFixes.length > 0) {
    console.log(`\nContrast re-fixes after surface harmony (${postHarmonyContrastFixes.length}):`);
    for (const fix of postHarmonyContrastFixes) {
      console.log(`  [${fix.mode}] ${fix.pair}: ${fix.original} → ${fix.fixed} (${fix.originalRatio} → ${fix.fixedRatio}, target: ${fix.target}:1)`);
    }
  }

  const contentPadVal = parseFloat(themeData.layout?.contentPadding) || 1.5;
  const cardStyle = themeData.cards?.style;
  if (contentPadVal <= 1 && (cardStyle === 'outlined' || cardStyle === 'filled')) {
    themeData.cards.style = 'elevated';
    console.log(`  Card style changed from "${cardStyle}" to "elevated" (contentPadding ${contentPadVal}rem at minimum — ${cardStyle} cards feel cramped)`);
  }

  if (themeData.cards?.style === 'glass') {
    themeData.cards.style = 'elevated';
    console.log(`  Card style "glass" promoted to "elevated" (cards must never be transparent — see design.md)`);
  }

  if (themeData.navigation) {
    delete themeData.navigation;
    console.log(`  Stripped navigation field from theme output (nav is fixed across themes)`);
  }

  if (!themeData.cards) themeData.cards = {};
  const cardPadVal = parseFloat(themeData.cards.padding) || 1.5;
  if (cardPadVal > 2) {
    themeData.cards.padding = '2rem';
    console.log(`  cardPadding capped to 2rem (was ${cardPadVal}rem — oppressive on phones)`);
  } else if (cardPadVal < 1) {
    themeData.cards.padding = '1rem';
    console.log(`  cardPadding raised to 1rem (was ${cardPadVal}rem — content sits flush against edges)`);
  }

  const radiusVal = parseInt(themeData.layout?.borderRadius) || 8;
  if (radiusVal > 24) {
    themeData.layout.borderRadius = '24px';
    console.log(`  borderRadius capped to 24px (was ${radiusVal}px — extreme values turn cards into ovals at non-1:1 aspect ratios)`);
  }

  const sectionVal = parseFloat(themeData.layout?.sectionSpacing) || 4;
  const bgColor = themeData.colors?.light?.['--color-bg'] || '#ffffff';
  const isTinted = bgColor.toLowerCase() !== '#ffffff' && bgColor.toLowerCase() !== '#fff';
  if (isTinted && sectionVal < 2) {
    themeData.layout.sectionSpacing = '2rem';
    console.log(`  Section spacing bumped from ${sectionVal}rem to 2rem (tinted background needs breathing room)`);
  }

  const today = new Date().toISOString().split('T')[0];
  themeData.date = today;
  themeData._contextImage = context.image?.filename || null;
  themeData._contextMarkdown = context.markdown?.filename || null;

  return themeData;
}

async function generateTheme(options = {}) {
  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    throw createClaudeApiUnavailableError(
      'ANTHROPIC_API_KEY environment variable is required',
      { code: ANTHROPIC_API_KEY_MISSING_CODE },
    );
  }

  const client = new Anthropic({ apiKey });

  // Load fonts from JSON (or use fallback)
  const fontsData = loadFontsData();
  const headingFonts = fontsData?.headingFonts || HEADING_FONTS;
  const bodyFonts = fontsData?.bodyFonts || BODY_FONTS;

  console.log(`Loaded ${headingFonts.length} heading fonts and ${bodyFonts.length} body fonts`);

  const today = new Date().toISOString().split('T')[0];
  const recentThemes = loadRecentThemes(options.replaceDate || today);
  const recentBuilds = loadRecentSuccessfulBuilds();
  const recentThemesSection = formatRecentThemesPromptSection(recentThemes);
  const schedule = scheduleThemeStructure(recentThemes, {
    recipeName: options.recipeName,
    date: today,
  });
  const recipeSection = formatThemeRecipePrompt(schedule.recipe, schedule);

  const { inspirationName, userPrompt } = options;
  const inspiration = generateInspirationPrompt({
    inspirationName,
    userPrompt,
    timePeriod: options.timePeriod || getRotatingTimePeriod(new Date(`${today}T12:00:00Z`)),
    includeTimeModifier: true,
    excludeNames: inspirationName ? [] : recentBuilds.map((build) => build.inspiration).filter(Boolean),
  });

  const creativeDirection = loadThemePromptFile();
  const context = loadContext({
    excludeMarkdown: recentBuilds.map((build) => build.contextMarkdown).filter(Boolean),
    excludeImages: recentBuilds.map((build) => build.contextImage).filter(Boolean),
  });

  console.log('Generating daily theme with Claude...');
  console.log(`Inspiration: ${inspiration.inspirationName}`);
  console.log(`Time period: ${inspiration.timePeriod}`);
  console.log(`Recipe: ${schedule.recipe.name} (${schedule.recipe.id})`);
  console.log(`Scheduled structure: ${schedule.heroLayout} hero / ${schedule.gridStyle} grid`);
  if (schedule.relaxation) {
    console.warn(`Cooldown relaxation: ${schedule.relaxation}`);
  }
  if (context.image) {
    console.log(`Context image: ${context.image.filename}`);
  }
  if (context.markdown) {
    console.log(`Context note: ${context.markdown.filename}`);
  }
  if (recentThemes.length > 0) {
    console.log(`Comparing against ${recentThemes.length} recent theme(s) for diversity`);
    console.log(`Most recent: "${recentThemes[0].name}" (${recentThemes[0].hero?.layout}/${recentThemes[0].layout?.gridStyle})`);
  }
  console.log('');

  const themePrompt = buildThemePrompt(headingFonts, bodyFonts);
  const markdownContext = context.markdown
    ? `\n\n## PERSONAL CONTEXT\nUse this as additional mood and material — blend it with the design inspiration and time-of-day above. Do not name the theme after this note's title or its most obvious nouns. Translate the feeling into a different vocabulary.\n\n${context.markdown.text}`
    : '';

  const basePrompt = `${creativeDirection}\n\n${recipeSection}\n\n${inspiration.fullPrompt}\n\n${themePrompt}`;
  const contextSections = [
    recentThemesSection ? `\n\n${recentThemesSection}` : '',
    markdownContext,
  ].join('');

  const imagePrefixBlocks = [];
  if (context.image) {
    imagePrefixBlocks.push(context.image.contentBlock);
    imagePrefixBlocks.push({
      type: 'text',
      text: 'Above is a mood board image. Let its colors, textures, and overall feeling influence today\'s theme.\n\n'
    });
  }

  const candidateCount = Math.min(5, Math.max(1, options.candidateCount || DEFAULT_THEME_CANDIDATE_COUNT));
  console.log(`\nGenerating ${candidateCount} candidates in parallel...`);

  const candidateAttempts = await Promise.all(
    Array.from({ length: candidateCount }, async (_, index) => {
      const id = `candidate-${index + 1}`;
      const candidateDirection = [
        '## CANDIDATE EXPLORATION',
        `Candidate ${index + 1} of ${candidateCount}`,
        `Lens: ${CANDIDATE_LENSES[index % CANDIDATE_LENSES.length]}`,
        'Keep the scheduled hero, grid, and recipe. Make the styling materially different from the other likely interpretations of this recipe.',
      ].join('\n');
      const fullPrompt = `${basePrompt}${contextSections}\n\n${candidateDirection}`;
      try {
        const themeData = await requestThemeCandidate({
          client,
          fullPrompt,
          imagePrefixBlocks,
          normalizeTheme: (theme) => normalizeThemeData(
            theme, headingFonts, bodyFonts, context, schedule.recipe, schedule,
          ),
        });
        const assessment = assessDiversity(themeData, recentThemes);
        return { id, theme: themeData, assessment };
      } catch (error) {
        console.warn(`Candidate ${index + 1} rejected: ${error.message}`);
        return { id, theme: null, assessment: null, error };
      }
    }),
  );

  const candidates = candidateAttempts.filter((candidate) => candidate.theme);
  if (candidates.length === 0) {
    const candidateErrors = candidateAttempts.map((candidate) => candidate.error);
    const reasons = candidateErrors
      .map((error) => error?.message || 'unknown failure')
      .join(' | ');

    if (allErrorsAreClaudeApiUnavailable(candidateErrors)) {
      throw createClaudeApiUnavailableError(
        `Claude API unavailable while generating theme candidates. ${reasons}`,
        { cause: candidateErrors[0] },
      );
    }

    throw new Error(
      `All theme candidates failed validation or WCAG AA contrast checks. No theme was saved. ${reasons}`,
    );
  }

  for (const candidate of candidates) {
    console.log(
      `Candidate ${candidate.id}: "${candidate.theme.name}" — ${(candidate.assessment.score * 100).toFixed(0)}% max similarity, ` +
      `${candidate.assessment.changesFromYesterday} changes from yesterday.`,
    );
  }

  let renderReport = null;
  let signatureCache = null;
  if (!options.skipRender) {
    signatureCache = loadSignatureCache(rootDir);
    const recentEntries = recentThemes.map((theme, index) => ({
      id: recentThemeId(theme, index),
      theme,
    }));
    const { cachedResults, missing: recentToRender } = partitionCachedEntries(
      signatureCache,
      recentEntries,
    );
    const candidateEntries = candidates.map(({ id, theme }) => ({ id, theme }));
    const renderEntries = [...candidateEntries, ...recentToRender];

    console.log(
      `\nRendering ${renderEntries.length} themes at 390px, 1440px, and 1920px` +
      ` (${Object.keys(cachedResults).length} recent signature cache hit(s))...`,
    );
    try {
      if (renderEntries.length > 0) {
        renderReport = await renderThemeSet({ rootDir, entries: renderEntries });
        renderReport.results = { ...cachedResults, ...renderReport.results };
      } else {
        renderReport = {
          results: { ...cachedResults },
          viewports: [{ name: 'mobile' }, { name: 'desktop' }, { name: 'wide' }],
        };
      }

      // Recent themes have unique dates; candidates share today's date so only
      // the eventual winner is written after ranking.
      mergeRenderResultsIntoCache(signatureCache, recentToRender, renderReport);
    } catch (renderError) {
      if (process.env.DAILY_THEME_REQUIRE_RENDER === '1') throw renderError;
      console.warn(`Render ranking unavailable; falling back to data-only ranking: ${renderError.message}`);
      signatureCache = null;
    }
  }

  let ranking = rankThemeCandidates(candidates, recentThemes, renderReport);
  const judged = await judgeThemeCandidates({
    ranking,
    recipe: schedule.recipe,
    inspiration: inspiration.inspirationName,
    recentThemes,
    skipJev: Boolean(options.skipJev),
  });
  ranking = judged.ranking;

  if (judged.jev.used) {
    console.log(
      `\nJev taste judge (${judged.jev.model}): pick ${judged.jev.pick || 'n/a'}` +
      (typeof judged.jev.pickConfidence === 'number'
        ? ` (${(judged.jev.pickConfidence * 100).toFixed(0)}% confidence)`
        : ''),
    );
  } else if (judged.jev.reason === 'error') {
    console.warn(`Jev taste judge unavailable; keeping heuristic ranking: ${judged.jev.error}`);
  } else if (judged.jev.reason === 'missing-key') {
    console.log('\nJev taste judge skipped (set TYPESAFE_API_KEY to enable).');
  } else if (judged.jev.reason === 'skip-flag' || judged.jev.reason === 'skip-env') {
    console.log('\nJev taste judge skipped.');
  }

  console.log('\nCandidate ranking:');
  for (const [index, candidate] of ranking.ranked.entries()) {
    const jevBit = candidate.jev
      ? `, jev q${candidate.jev.quality.toFixed(1)}/g${candidate.jev.generic.toFixed(2)}/r${candidate.jev.recipeFit.toFixed(1)}`
      : '';
    console.log(
      `  ${index + 1}. "${candidate.theme.name}" — score ${candidate.score.toFixed(1)}, ` +
      `visual ${(candidate.visualDistance * 100).toFixed(1)}%, ` +
      `color ${(candidate.colorDistance * 100).toFixed(1)}%, ` +
      `attractor ${(candidate.attractorPenalty * 100).toFixed(0)}%, ` +
      `similarity ${(candidate.assessment.score * 100).toFixed(0)}%${jevBit}, ` +
      `${candidate.issues.length ? candidate.issues.join(', ') : 'safe at all viewports'}`,
    );
  }

  if (renderReport && ranking.ranked.every((candidate) => candidate.issues.length > 0)) {
    throw new Error('All rendered theme candidates failed viewport safety checks. No theme was saved.');
  }

  // Final contrast gate — never persist a theme that still fails WCAG AA.
  const winnerContrastFailures = auditThemeContrast(ranking.winner.theme);
  if (winnerContrastFailures.length > 0) {
    throw new Error(
      `Selected theme "${ranking.winner.theme.name}" failed WCAG AA contrast checks. ` +
        `No theme was saved. ${formatContrastFailures(winnerContrastFailures)}`,
    );
  }

  if (signatureCache && renderReport) {
    mergeRenderResultsIntoCache(
      signatureCache,
      [{ id: ranking.winner.id, theme: ranking.winner.theme }],
      renderReport,
    );
    saveSignatureCache(rootDir, signatureCache);
  }

  console.log(`\nSelected "${ranking.winner.theme.name}".`);
  ranking.winner.theme._inspirationName = inspiration.inspirationName;
  ranking.winner.theme._timePeriod = inspiration.timePeriod;
  return ranking.winner.theme;
}

function updateThemeHistory(newTheme) {
  const themesPath = join(rootDir, 'src', 'data', 'daily-themes.json');

  // Strip internal tracking fields before saving
  const { _contextImage, _contextMarkdown, _fallback, _inspirationName, _timePeriod, ...themeToSave } = newTheme;

  let themesData;
  try {
    themesData = JSON.parse(readFileSync(themesPath, 'utf-8'));
  } catch {
    themesData = { themes: [], currentDate: null };
  }

  // Check if we already have a theme for today
  const existingIndex = themesData.themes.findIndex(t => t.date === themeToSave.date);
  if (existingIndex >= 0) {
    themesData.themes[existingIndex] = themeToSave;
  } else {
    themesData.themes.unshift(themeToSave);
  }

  // Keep only 7 days of history
  themesData.themes = themesData.themes.slice(0, 7);
  themesData.currentDate = newTheme.date;

  writeFileSync(themesPath, JSON.stringify(themesData, null, 2));
  console.log(`Updated ${themesPath}`);

  return themesData;
}

function updateBuildLog(theme, status = 'success', extras = {}) {
  const logPath = join(rootDir, 'src', 'data', 'build-log.json');

  let logData;
  try {
    logData = JSON.parse(readFileSync(logPath, 'utf-8'));
  } catch {
    logData = { builds: [] };
  }

  logData.builds.unshift({
    date: new Date().toISOString(),
    themeName: theme.name,
    status,
    colors: {
      light: theme.colors?.light?.['--color-bg'],
      dark: theme.colors?.dark?.['--color-bg']
    },
    fonts: {
      heading: theme.fonts?.heading?.name || theme.font?.name,
      body: theme.fonts?.body?.name || theme.font?.name
    },
    cardStyle: theme.cards?.style,
    heroLayout: theme.hero?.layout,
    linkStyle: theme.links?.style,
    texture: theme.background?.texture,
    imageStyle: theme.images?.style,
    imageHover: theme.images?.hover,
    gridStyle: theme.layout?.gridStyle,
    scaleRatio: theme.typography?.scaleRatio,
    fontVariationSettings: theme.typography?.fontVariationSettings,
    colorScheme: theme.colors?.colorScheme,
    contrastMode: theme.colors?.contrastMode,
    recipe: theme.artDirection?.recipe,
    contextImage: theme._contextImage || null,
    contextMarkdown: theme._contextMarkdown || null,
    inspiration: theme._inspirationName || null,
    timePeriod: theme._timePeriod || null,
    ...extras,
  });

  // Keep 30 days of build history
  logData.builds = logData.builds.slice(0, 30);

  writeFileSync(logPath, JSON.stringify(logData, null, 2));
  console.log(`Updated ${logPath}`);
}

/**
 * Reuse the cached last-good theme so API outages do not fail the workflow.
 * @param {unknown} error
 * @returns {object | null} reused theme, or null when fallback is not possible
 */
function applyLastGoodThemeFallback(error) {
  const today = new Date().toISOString().split('T')[0];
  const themesData = loadDailyThemesData(rootDir);
  const existingToday = themesData.themes?.find((theme) => theme.date === today) || null;
  // Only consult the cached last-good theme when today has nothing to keep.
  const lastGood = existingToday ? null : loadLastGoodTheme(rootDir);

  const outcome = resolveLastGoodFallback({ error, today, existingToday, lastGood });

  if (outcome.action === 'keep') {
    // Prefer keeping a previously written theme for today over rewriting history.
    console.warn(
      `Claude API unavailable (${outcome.reason}). Keeping existing theme "${outcome.theme.name}" for ${today}.`,
    );
    updateBuildLog(outcome.theme, 'fallback-kept', {
      fallbackReason: outcome.reason,
      fallbackSourceDate: outcome.sourceDate,
    });
    return outcome.theme;
  }

  if (outcome.action === 'reuse') {
    console.warn(
      `Claude API unavailable (${outcome.reason}). Reusing last-good theme "${outcome.theme.name}"` +
        `${outcome.sourceDate ? ` from ${outcome.sourceDate}` : ''} for ${today}.`,
    );
    updateThemeHistory(outcome.theme);
    updateBuildLog(outcome.theme, 'fallback', {
      fallbackReason: outcome.reason,
      fallbackSourceDate: outcome.sourceDate,
    });
    return outcome.theme;
  }

  return null;
}

// Parse CLI arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {};

  // Check for --list flag to show available inspirations
  if (args.includes('--list')) {
    console.log('Available inspirations:\n');
    listInspirations().forEach(name => console.log(`  - ${name}`));
    console.log('\nUsage: node generate-daily-theme.mjs [--inspiration "Name"] [--prompt "custom text"]');
    process.exit(0);
  }

  if (args.includes('--list-recipes')) {
    console.log('Available art-direction recipes:\n');
    listThemeRecipes().forEach(({ id, name }) => console.log(`  - ${id}: ${name}`));
    console.log('\nUsage: node generate-daily-theme.mjs --recipe "id"');
    process.exit(0);
  }

  // Check for --list-context flag to show context files
  if (args.includes('--list-context')) {
    const { images, markdowns } = listContextFiles();
    console.log('Context files (scripts/context/):\n');
    if (images.length > 0) {
      console.log('  Images:');
      images.forEach(f => console.log(`    - ${f}`));
    } else {
      console.log('  Images: (none)');
    }
    if (markdowns.length > 0) {
      console.log('  Markdown:');
      markdowns.forEach(f => console.log(`    - ${f}`));
    } else {
      console.log('  Markdown: (none)');
    }
    console.log('\nDrop images (.jpg, .png, .webp) and .md files into scripts/context/ to influence themes.');
    process.exit(0);
  }

  // Parse --inspiration flag
  const inspIdx = args.indexOf('--inspiration');
  if (inspIdx !== -1 && args[inspIdx + 1]) {
    options.inspirationName = args[inspIdx + 1];
  }

  // Parse --prompt flag for additional user direction
  const promptIdx = args.indexOf('--prompt');
  if (promptIdx !== -1 && args[promptIdx + 1]) {
    options.userPrompt = args[promptIdx + 1];
  }

  const recipeIdx = args.indexOf('--recipe');
  if (recipeIdx !== -1 && args[recipeIdx + 1]) {
    options.recipeName = args[recipeIdx + 1];
  }

  const candidatesIdx = args.indexOf('--candidates');
  if (candidatesIdx !== -1 && args[candidatesIdx + 1]) {
    const count = Number.parseInt(args[candidatesIdx + 1], 10);
    if (!Number.isInteger(count) || count < 1 || count > 5) {
      throw new Error('--candidates must be an integer from 1 to 5');
    }
    options.candidateCount = count;
  }

  const timePeriodIdx = args.indexOf('--time-period');
  if (timePeriodIdx !== -1 && args[timePeriodIdx + 1]) {
    const timePeriod = args[timePeriodIdx + 1];
    if (!TIME_PERIOD_ORDER.includes(timePeriod)) {
      throw new Error(`--time-period must be one of: ${TIME_PERIOD_ORDER.join(', ')}`);
    }
    options.timePeriod = timePeriod;
  }

  options.skipRender = args.includes('--skip-render');
  options.skipJev = args.includes('--skip-jev');

  return options;
}

// Main
async function main() {
  try {
    const options = parseArgs();
    const theme = await generateTheme(options);

    console.log(`Generated theme: "${theme.name}"`);
    console.log(`Description: ${theme.description}`);
    console.log(`Recipe: ${theme.artDirection?.name || theme.artDirection?.recipe || 'unspecified'}`);
    console.log(`Heading font: ${theme.fonts?.heading?.name || theme.font?.name}`);
    console.log(`Body font: ${theme.fonts?.body?.name || theme.font?.name}`);
    console.log(`Light bg: ${theme.colors.light['--color-bg']}`);
    console.log(`Dark bg: ${theme.colors.dark['--color-bg']}`);
    console.log(`Card style: ${theme.cards?.style || 'default'}`);
    console.log(`Hero: ${theme.hero?.layout || 'stacked-fan'}`);
    console.log(`Links: ${theme.links?.style || 'underline'}`);
    console.log(`Texture: ${theme.background?.texture || 'none'}`);
    console.log(`Images: ${theme.images?.style || 'vivid'} / hover: ${theme.images?.hover || 'zoom'}`);
    console.log(`Grid style: ${theme.layout?.gridStyle || 'standard'}`);
    console.log(`Scale ratio: ${theme.typography?.scaleRatio || '1.333'}`);
    console.log(`Font variation: ${theme.typography?.fontVariationSettings || 'normal'}`);
    console.log(`Color scheme: ${theme.colors?.colorScheme || 'complementary'}`);
    console.log(`Contrast mode: ${theme.colors?.contrastMode || 'standard'}\n`);

    // Generate showcase spec (json-render UI preview)
    console.log('\nGenerating showcase spec...');
    try {
      const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const showcase = await generateShowcaseSpec(client, theme);
      theme.showcase = showcase;
      console.log(`Showcase spec: ${Object.keys(showcase.elements).length} elements, root="${showcase.root}"`);
    } catch (showcaseError) {
      console.warn(`Warning: Showcase generation failed: ${showcaseError.message}`);
      // Not fatal — theme still works without showcase
    }

    updateThemeHistory(theme);
    saveLastGoodTheme(rootDir, theme);
    updateBuildLog(theme);

    console.log('\nDaily theme generation complete!');
  } catch (error) {
    console.error('Error generating theme:', error.message);

    try {
      const reused = applyLastGoodThemeFallback(error);
      if (reused) {
        console.log('\nDaily theme fallback complete (last-good theme reused).');
        return;
      }
    } catch (fallbackError) {
      console.error('Last-good theme fallback failed:', fallbackError.message);
    }

    // Log failure when fallback is unavailable or inappropriate
    updateBuildLog({ name: 'Generation Failed' }, 'error', {
      fallbackReason: error.message,
    });

    process.exit(1);
  }
}

main();
