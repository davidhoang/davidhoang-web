# davidhoang.com

Personal portfolio website with AI-powered daily theme generation.

## Tech Stack

- **Framework:** [Astro](https://astro.build/) v7 with static output and Vercel serverless routes
- **UI Components:** React 19 with [Framer Motion](https://www.framer.com/motion/) for animations
- **Styling:** CSS with CSS custom properties for theming
- **Graphics:** [Three.js](https://threejs.org/) / React Three Fiber for interactive 3D, plus [Paper Design Shaders](https://www.npmjs.com/package/@paper-design/shaders-react) for WebGL backgrounds
- **Typography:** Self-hosted ABC Diatype, Inter, Cormorant Garamond, Space Grotesk, and theme-selected fonts
- **AI Integration:** [Anthropic Claude API](https://docs.anthropic.com/) for theme generation
- **Deployment:** Vercel
- **Language:** TypeScript

## Getting Started

### Prerequisites

- Node.js 22.12+
- npm

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

This starts the development server at `http://localhost:4321`.

### Editing the About page

Edit [src/content/bio.md](src/content/bio.md). Each `#` starts a tab. The first tab opens by default.
Use `##` for the title inside the tab. If omitted, the title matches the tab.
Each `###` adds a section to that tab’s sticky contents list. On smaller screens,
readers can open the list under the title.

```markdown
# Long Form

## It's a long story

### San Francisco

![David by the Bay Bridge](/images/about/img-ody-2009-san-francisco.webp "San Francisco, 2009")
![A black and white portrait](/images/img-dh.webp "David Hoang")

I studied [Drawing and Painting](/images/about/img-studied-art.webp).

[Wilson](/images/about/img-wilson.jpg "Wilson as a kitten")

![](/images/about/img-2011-12-04-brooklyn.jpg "Brooklyn, December 2011"){inline}

![David at a Webflow event](/images/odyssey/img-webflow.webp "Webflow")

I worked at [Webflow](https://webflow.com).
```

Use `![alt text](path "caption")` just before the passage a photo illustrates. The bracketed
text describes the image for screen readers. The quoted caption is optional. Adjacent photos
form a stack. Each keeps its own caption when readers spread the stack by hovering, focusing,
or tapping. Separate stacks with prose. On desktop, each passage gets a consistent
position in the page margins. Linked photos can also appear near the bottom of the
reading column while their link is hovered or focused.

Append `{inline}` to an image on its own line to show it in the reading column.
Keep the quoted caption for a label below the image, or omit it. An inline image
separates stacks. Both `/images/about/` and `/image/about/` work in the bio.

Omit the `!` to preview a photo from a linked word, as in the Wilson example.
YouTube links get a play icon automatically. Page links preview on hover or keyboard focus
and still open normally. External previews use available Open Graph metadata at build time.

Save new About photos in [src/assets/images/about/](src/assets/images/about/) and link to
them as `/images/about/filename.webp`. Photos shared with other pages can use their existing
URLs. The dev server and build generate `public/images/` from the source folder.

### Build

```bash
npm run build
```

### Performance

```bash
npm run analyze   # Build and write dist/bundle-stats.html
npm run budget    # Check JS bundle sizes and mobile performance on a production build
npm run budget:mobile  # Run only the mobile checks with Playwright Chromium
```

The mobile check runs three fresh visits per route at 390 × 844. It counts each requested
local file once, with gzip for text and the original sizes for images, media, and fonts.
The largest initial load must stay within 850 KiB on the homepage and 550 KiB on Notes
and the sample essay. Median largest contentful paint must stay within 2.5 seconds and
median time from a tap to the first open menu frame within 200 ms. These measurements
use local build output and exclude external requests and network latency.

### Preview Production Build

```bash
npm run preview
```

### UI regression checks

With the development server running in another terminal:

```bash
npm run test:ui
# To target a different local port or a preview:
UI_TEST_URL=http://127.0.0.1:4322 npm run test:ui
```

Uses the installed Playwright Chromium browser (`npx playwright install chromium` if needed).
Checks keyboard navigation, search, writing and notes filters, mobile menu focus,
newsletter form recovery, and responsive layouts from 320px to 1920px.
Newsletter submissions are canceled in the browser; the check never sends an email to Substack.

### PR accessibility smoke checks

The advisory `PR Accessibility` workflow checks newsletter labels, contrast and focus,
and article typography against a local static build of the PR head. It skips browser
setup for diffs limited to `README.md` and Markdown under `docs/`. It does not replace
`test:ui`, and it has no preview credentials or PR comment integration.

```bash
npx playwright install chromium
npm run build
python3 -m http.server 4323 --bind 127.0.0.1 --directory .vercel/output/static
# In another terminal:
npm run test:pr-a11y
```

The smoke checks only accept a loopback `UI_TEST_URL`. Axe's manual-review results appear
in the test log; this is not a full WCAG audit.

### Other Commands

```bash
npm run clean     # Remove dist, .vercel, and node_modules
npm run rebuild   # Clean install and rebuild
```

## Daily Theme Generation

The website features an AI-powered theme generation system that creates a unique visual identity each day, including colors, typography, layout styles, and more.

### How It Works

1. A GitHub Action runs daily at 6am UTC (or can be triggered manually)
2. A deterministic scheduler rotates art-direction recipes, hero templates, and grid templates with cooldowns
3. Claude generates three styling candidates in parallel inside the scheduled structure, including:
   - **Colors:** Light and dark mode palettes with tinted backgrounds
   - **Typography:** Heading and body font pairings from Google Fonts
   - **Cards:** Opaque treatment styles (flat, elevated, outlined, filled)
   - **Layout:** Safe inner-grid recipes, border radius, spacing, and container width
   - **Hero:** Framework templates (stacked-fan, editorial, scattered, rolodex, cinematic)
   - **Links:** Interaction styles (underline, highlight, animated-underline, color-only, bracket)
   - **Background:** CSS textures (grain, dots, grid, gradient)
   - **Images:** Treatment and hover effects
   - **Footer:** Style variations (classic, minimal, brutalist, editorial, retro, etc.)
   - **Shaders:** Optional WebGL background effects (mesh-gradient, waves, dot-grid, etc.)
4. Every model response passes a strict schema: exact theme keys, allowlisted enums, canonical hex colors, bounded CSS values, and capped strings/arrays
5. Playwright renders every candidate (and only cache-miss recent themes) at 390px, 1440px, and 1920px
6. Ranking prefers viewport-safe candidates with higher layout + palette distance from recent themes, and penalizes warm-cream / lavender AI attractors
7. Optional: if `TYPESAFE_API_KEY` is set, [Jev](https://typesafe.ai/blog/introducing-system-one-models-and-jev) scores taste, recipe commitment, and generic-AI-slop in one System One call and reweights the safe set. Jev cannot generate theme JSON and cannot override contrast or viewport failures.
8. The winning theme is saved to `src/data/daily-themes.json` (7-day history); edge signatures land in `src/data/theme-render-signatures.json` for the next run

Navigation dimensions and page scaffolding remain framework-controlled across every theme.

### Running Theme Generation Locally

```bash
# Requires ANTHROPIC_API_KEY in .env or environment
# Optional TYPESAFE_API_KEY enables the Jev taste judge
npm run generate-theme

# One-time install for full local render-and-rank support
npx playwright install chromium

# Run the same multi-layout browser safety matrix used by CI
npm run test:theme-renderer
```

#### CLI Options

```bash
# List available design inspirations
node scripts/generate-daily-theme.mjs --list

# Use a specific inspiration
node scripts/generate-daily-theme.mjs --inspiration "Bauhaus"

# Add custom creative direction
node scripts/generate-daily-theme.mjs --prompt "Use warm earth tones"

# List or force an art-direction recipe
node scripts/generate-daily-theme.mjs --list-recipes
node scripts/generate-daily-theme.mjs --recipe "gallery"

# Change candidate count or skip browser rendering for a quick local fallback
node scripts/generate-daily-theme.mjs --candidates 5
node scripts/generate-daily-theme.mjs --skip-render
node scripts/generate-daily-theme.mjs --skip-jev
```

### Customizing Theme Generation

Edit `scripts/theme-prompt.md` to change the creative direction. This file controls:
- Naming guidelines and preferred patterns
- Style direction and experimental combinations
- Shader usage guidelines
- What makes a theme memorable

### Theme Data Structure

Generated themes are stored in `src/data/daily-themes.json`:

```json
{
  "themes": [
    {
      "name": "Theme Name",
      "description": "One sentence describing the mood",
      "date": "2025-01-12",
      "colors": { "light": {...}, "dark": {...} },
      "fonts": { "heading": {...}, "body": {...} },
      "typography": {...},
      "artDirection": { "recipe": "gallery", ... },
      "cards": {...},
      "layout": {...},
      "hero": {...},
      "links": {...},
      "background": {...},
      "images": {...},
      "footer": {...},
      "shader": {...}
    }
  ],
  "currentDate": "2025-01-12"
}
```

## Project Structure

```
├── src/
│   ├── assets/          # Static assets
│   ├── components/      # Astro & React components
│   ├── content/         # Content collections (blog posts, etc.)
│   ├── data/            # JSON data files (themes, etc.)
│   ├── layouts/         # Page layouts
│   ├── pages/           # Route pages
│   ├── plugins/         # Astro plugins
│   ├── scripts/         # Client-side scripts
│   └── styles/          # Global styles
├── scripts/             # Build & generation scripts
│   ├── generate-daily-theme.mjs
│   ├── theme-prompt.md
│   └── data/fonts.json
├── .github/workflows/   # GitHub Actions
│   ├── ci.yml
│   └── daily-theme.yml
└── public/              # Static public files
```

## Footer navigation

The [footer guide](docs/footer-navigation.md) maps the current link groups and explains how to update and test them on desktop and mobile.

## Analytics & privacy

Privacy-conscious measurement for agent/answer-engine experience uses [Vercel Web Analytics](https://vercel.com/docs/analytics) (plus existing Speed Insights). Custom events cover AI referral classification, command-palette search outcomes, and newsletter submit attempts — never query text, emails, or page content. AI crawler traffic must be measured in Vercel Firewall/Observability, not the browser. See [docs/agent-experience-measurement.md](docs/agent-experience-measurement.md).

## Jev editorial routing

The unlisted [`/experiments/jev-editorial-router`](http://localhost:4321/experiments/jev-editorial-router)
experiment uses TypeSafe Jev to route ideas across Writing, Notes, and Projects
with typed choice, score, and boolean probabilities. It prefers Vercel AI Gateway
with OIDC and supports a direct TypeSafe key for local development. See
[docs/jev-editorial-router.md](docs/jev-editorial-router.md) for setup and testing.

## Learn More

- [Astro Documentation](https://docs.astro.build)
- [Astro Discord Server](https://astro.build/chat)

## License

MIT
