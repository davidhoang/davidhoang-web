/** Primary top nav links — keep this list short; see Footer.astro for footer-only pages. */
export const navItems = [
  { path: '/about', label: 'About' },
  { path: '/writing', label: 'Writing' },
  { path: '/featured', label: 'Featured' },
  { path: '/subscribe', label: 'Subscribe' },
] as const;

/** Pages shown in the mobile full-screen menu below primary nav links */
export const mobileSecondaryNavItems = [
  { path: '/now', label: 'Now' },
  { path: '/photos', label: 'Photos' },
  { path: '/notes', label: 'Notes' },
  { path: '/blogroll', label: 'Blogroll' },
  { path: '/works', label: 'Works' },
  { path: '/cv', label: 'CV' },
  { path: '/career-odyssey', label: 'Career Odyssey' },
  { path: '/thesis', label: 'Thesis' },
  { path: '/investing', label: 'Investing' },
  { path: '/advising', label: 'Advising' },
  { path: '/design-resources', label: 'Design Resources' },
  { path: '/experiments', label: 'Experiments' },
  { path: '/design-guide', label: 'Design Guide' },
] as const;

export const commandPalettePages = [
  { title: 'About', description: 'About David Hoang', path: '/about', type: 'page' },
  { title: 'Writing', description: 'Essays and articles', path: '/writing', type: 'page' },
  { title: 'Featured', description: 'Featured work and press', path: '/featured', type: 'page' },
  { title: 'Subscribe', description: 'Subscribe to updates', path: '/subscribe', type: 'page' },
  { title: 'Now', description: 'What David is doing now', path: '/now', type: 'page' },
  { title: 'Photos', description: 'A feed of photographs by David Hoang', path: '/photos', type: 'page' },
  { title: 'Career Odyssey', description: 'Career journey and timeline', path: '/career-odyssey', type: 'page' },
  { title: 'Notes', description: 'Digital garden notes', path: '/notes', type: 'page' },
  {
    title: 'Blogroll',
    description: 'Sites I read, in the spirit of the old WordPress blogroll.',
    path: '/blogroll',
    type: 'page',
  },
  { title: 'Investing', description: 'Angel investments and advisory', path: '/investing', type: 'page' },
  { title: 'Advising', description: 'Advising for Heads of Design', path: '/advising', type: 'page' },
  { title: 'Daily Themes', description: 'AI-generated daily themes explorer', path: '/daily-themes', type: 'page' },
  { title: 'Design Guide', description: 'Theme-responsive design system primitives', path: '/design-guide', type: 'page' },
  {
    title: 'Works',
    description: 'Career, talks, and side projects',
    path: '/works',
    type: 'page',
  },
  {
    title: 'Design Resources',
    description: 'Curated design tools, references, and resources.',
    path: '/design-resources',
    type: 'page',
  },
  {
    title: 'Thesis',
    description:
      'Convictions on design and AI — with further reading into essays and notes.',
    path: '/thesis',
    type: 'page',
  },
  {
    title: 'CV',
    description: 'Curriculum vitae — roles and timeline.',
    path: '/cv',
    type: 'page',
  },
  {
    title: 'Prototypes',
    description: 'Standalone proof-of-concept visuals and experiments.',
    path: '/prototypes',
    type: 'page',
  },
  {
    title: 'Experiments',
    description: 'Daily themes, typed model output, WebGL scenes, and editorial prototypes.',
    path: '/experiments',
    type: 'page',
  },
  {
    title: 'Uses',
    description: 'Tools, hardware, and services used day to day.',
    path: '/uses',
    type: 'page',
  },
] as const;

/**
 * Static pages included in /search-index.json for agents and ⌘K.
 * Superset of commandPalettePages — covers intentional sitemap-visible
 * destinations that are easy to omit from nav/palette alone (e.g. /works).
 * Utility/deprecated routes are listed in searchIndexConfig.ts (not here).
 */
export const discoverableStaticPages = [
  {
    title: 'Home',
    description: 'Designer, investor, and builder at Atlassian',
    path: '/',
    type: 'page' as const,
  },
  ...commandPalettePages,
  {
    title: 'Tectonic Cross-Section',
    description:
      'Prototype: design leadership plate tectonics — uplift, thrust, and the new mountain range.',
    path: '/prototypes/design-leadership-obduction',
    type: 'page' as const,
  },
] as const;

export const footerBrand = {
  tagline: 'Design, writing, and experiments.',
  emailHref: 'mailto:david@davidhoang.com',
} as const;

export const footerSections = [
  {
    title: 'Practice',
    links: [
      { href: '/about', label: 'About', ariaLabel: 'About David Hoang', external: false },
      { href: '/featured', label: 'Featured', ariaLabel: 'Featured work and press', external: false },
      { href: '/works', label: 'Works', ariaLabel: 'Selected work', external: false },
      { href: '/cv', label: 'CV', ariaLabel: 'Curriculum vitae', external: false },
      { href: '/thesis', label: 'Thesis', ariaLabel: 'Thesis hub: convictions with further reading', external: false },
      { href: '/advising', label: 'Advising', ariaLabel: 'Advising for design leaders', external: false },
      { href: '/career-odyssey', label: 'Career Odyssey', ariaLabel: 'Career Odyssey', external: false },
      { href: '/experiments', label: 'Experiments', ariaLabel: 'Experiments running on this site', external: false },
      {
        href: 'https://curius.app/david-hoang',
        label: 'Curius',
        ariaLabel: 'David Hoang on Curius (opens in new tab)',
        external: true,
      },
      { href: '/design-resources', label: 'Design Resources', ariaLabel: 'Design resources and tools', external: false },
      { href: '/design-guide', label: 'Design Guide', ariaLabel: 'Design system guide', external: false },
      { href: '/uses', label: 'Uses', ariaLabel: 'Tools and setup', external: false },
    ],
  },
  {
    title: 'Writing',
    links: [
      { href: '/writing', label: 'Writing', ariaLabel: 'Writing', external: false },
      { href: '/notes', label: 'Notes', ariaLabel: 'Digital garden notes', external: false },
      { href: '/photos', label: 'Photos', ariaLabel: 'Photographs by David Hoang', external: false },
      { href: '/blogroll', label: 'Blogroll', ariaLabel: 'Blogroll of sites I read', external: false },
      { href: '/now', label: 'Now', ariaLabel: 'What David is doing now', external: false },
      { href: '/subscribe', label: 'Subscribe', ariaLabel: 'Subscribe to updates', external: false },
      { href: '/rss.xml', label: 'RSS', ariaLabel: 'Writing RSS feed', external: false },
      {
        href: 'https://www.proofofconcept.pub',
        label: 'Newsletter',
        ariaLabel: 'Proof of Concept newsletter (opens in new tab)',
        external: true,
      },
      {
        href: 'https://blog.davidhoang.com',
        label: 'Personal Blog',
        ariaLabel: "David Hoang's personal blog (opens in new tab)",
        external: true,
      },
      {
        href: 'https://substack.com/@davidhoang/notes',
        label: 'Substack Notes',
        ariaLabel: "David Hoang's Substack Notes (opens in new tab)",
        external: true,
      },
    ],
  },
  {
    title: 'Connect',
    links: [
      {
        href: 'https://linkedin.com/in/dhoang2',
        label: 'LinkedIn',
        ariaLabel: 'David Hoang on LinkedIn (opens in new tab)',
        external: true,
      },
      {
        href: 'https://twitter.com/davidhoang',
        label: 'Twitter',
        ariaLabel: 'David Hoang on Twitter (opens in new tab)',
        external: true,
      },
      {
        href: 'https://github.com/davidhoang',
        label: 'GitHub',
        ariaLabel: 'David Hoang on GitHub (opens in new tab)',
        external: true,
      },
      {
        href: 'https://sublime.app/davidhoang',
        label: 'Sublime',
        ariaLabel: 'David Hoang on Sublime (opens in new tab)',
        external: true,
      },
    ],
  },
] as const;
