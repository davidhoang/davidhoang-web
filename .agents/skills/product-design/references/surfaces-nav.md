# Surface: navigation

Themes **cannot** vary nav style, height, or padding. The generator strips `navigation` from theme JSON.

## Primary navigation

Keep exactly **About**, **Projects**, **Writing**, **Featured**, and **Newsletter** in that order. Both primary lists render `navItems` from `src/data/navigation.ts`. DH links home. Keep Search, shortcut hints, and RSS out of the bar. See the [navigation contract](../../../../design.md#primary-navigation).

## Source of truth

| Concern | File |
|---------|------|
| Markup | `src/components/Navigation.astro` |
| Layout | `src/styles/modules/nav.css` |
| Command palette | `src/styles/modules/command-palette.css` |
| Critical height (wins over `@layer`) | `src/layouts/MainLayout.astro` inline critical CSS |
| Mobile `--nav-height` | `src/styles/modules/accessibility-responsive.css` |

Cursor rule with full contract: `.cursor/rules/site-nav-css.mdc` (always applied).

## Hard rules

- Use `.site-nav` and `.nav-container` — **never** `.container` on nav markup
- Never unscoped `nav { … }` in CSS outside `nav.css`
- Desktop horizontal padding on `.site-nav`, not `.nav-container`
- Mirror nav height changes in MainLayout critical CSS, not layered CSS alone

## Layout contract (verify at 390px, 639px, 640px, and 768px)

**Phone (≤639px):** full-width `.site-nav`, `.nav-container` exactly 56px tall, logo and menu vertically centered.

**Foldable/tablet/desktop (≥640px):** floating pill, `padding: 0 40px`, `--nav-height: 48px`.

## When editing nav

Read `site-nav-css.mdc` first. Do not refactor global `.container` or unscoped `nav` selectors without checking nav at both breakpoints.

## Footer

Edit `footerSections` in `src/data/navigation.ts` for both desktop columns and stacked mobile lists. The [footer guide](../../../../docs/footer-navigation.md) covers group order, link placement, and responsive checks.

## Command palette

Keep the closed navigation bar and desktop pill free of search buttons and ⌘K hints.

Search still opens from `src/scripts/command-palette.ts`:

- **⌘K** or **Ctrl+K** toggles the palette on desktop and mobile.
- Clicking empty space on the desktop nav pill opens it. Links and the menu button keep their own actions.
- The 404 page uses `[data-open-command-palette]`.

Escape closes it. Results come from `/search-index.json` (pages, writing, and notes).
