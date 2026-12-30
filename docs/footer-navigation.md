# Footer navigation

Edit [`footerSections` in navigation.ts](../src/data/navigation.ts) to add, rename, move, or remove links. The array order determines the reading order on every screen. The **DH** logo links home and sits beside the tagline from `footerBrand`.

## Current groups

| Group | What belongs here | Links in display order |
| --- | --- | --- |
| Work | Projects, appearances, and services | Selected work, Projects, Speaking & media, Photos, Advising |
| Writing | Published work and ways to follow it | Essays, Notes, Thesis, Newsletter, Subscribe, RSS |
| Resources | Design references, tools, and reading lists | Design resources, Design guide, Uses, Blogroll, Curius, Sublime |
| Elsewhere | Profiles and publishing channels on other sites | LinkedIn, GitHub, Twitter, Personal blog, Substack Notes |

About stays in the primary navigation. Now, CV, and Career Odyssey remain in the mobile menu and site search. The footer has no personal profile group or email link.

## Editing the links

1. Choose a group by what the visitor wants to do. For example, **Newsletter** opens Proof of Concept, while **Subscribe** opens the signup page on this site.
2. Set `label` to the visible text and `href` to the destination. Use a site-relative path for internal links. Include the visible label in `ariaLabel`.
3. Set `external: true` for other sites and include “opens in a new tab” in `ariaLabel`. [Footer.astro](../src/components/Footer.astro) adds the arrow and handles opening the new tab.
4. Review `navItems`, `mobileSecondaryNavItems`, and `commandPalettePages` separately if the destination also belongs in a menu or search. To add a person to the Blogroll, edit [blogroll.ts](../src/data/blogroll.ts).

## Checking a change

- [footer.css](../src/styles/modules/footer.css) lays out four columns when the footer has at least 42rem of space and two in narrower containers. Below a 768px viewport the groups stack with every link visible. Check the transition at 767px and 768px and tab through the links.
- [footer-themes.css](../src/styles/modules/footer-themes.css) controls theme variations. The wide split layout places the brand beside two rows of links. If the group count changes, review both grids and update this table.
- Run `npm test -- tests/navigationDiscovery.test.ts` for link placement and `npm run audit:ui:changed -- --check --strict` for design checks.
