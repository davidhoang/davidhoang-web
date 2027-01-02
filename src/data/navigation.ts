/** Primary navigation links in reading order. See design.md. */
export const navItems = [
  { path: '/about', label: 'About' },
  { path: '/projects', label: 'Projects' },
  { path: '/writing', label: 'Writing' },
  { path: '/featured', label: 'Featured' },
  { path: '/newsletter', label: 'Newsletter' },
] as const;

/** Pages shown in the mobile full-screen menu below primary nav links */
export const mobileSecondaryNavItems = [
  { path: '/now', label: 'Now' },
  { path: '/photos', label: 'Photos' },
  { path: '/notes', label: 'Notes' },
  { path: '/blogroll', label: 'Blogroll' },
  { path: '/bookshelf', label: 'Bookshelf' },
  { path: '/works', label: 'Works' },
  { path: '/cv', label: 'CV' },
  { path: '/career-odyssey', label: 'Career Odyssey' },
  { path: '/thesis', label: 'Thesis' },
  { path: '/investing', label: 'Investing' },
  { path: '/advising', label: 'Advising' },
  { path: '/design-resources', label: 'Design Resources' },
  { path: '/design-guide', label: 'Design Guide' },
] as const;

export const commandPalettePages = [
  { title: 'About', description: 'About David Hoang', path: '/about', type: 'page' },
  { title: 'Projects', description: 'Ongoing projects and independent work', path: '/projects', type: 'page' },
  { title: 'Writing', description: 'Essays and articles', path: '/writing', type: 'page' },
  { title: 'Featured', description: 'Featured work and press', path: '/featured', type: 'page' },
  {
    title: 'Newsletter',
    description: 'Proof of Concept weekly newsletter — subscribe and start here',
    path: '/newsletter',
    type: 'page',
  },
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
  {
    title: 'Bookshelf',
    description: 'Non-fiction, fiction, and comic books with links to Goodreads.',
    path: '/bookshelf',
    type: 'page',
  },
  { title: 'Investing', description: 'Angel investments and advisory', path: '/investing', type: 'page' },
  { title: 'Advising', description: 'Advising for Heads of Design', path: '/advising', type: 'page' },
  { title: 'Daily Themes', description: 'AI-generated daily themes explorer', path: '/daily-themes', type: 'page' },
  { title: 'Design Guide', description: 'Theme-responsive design system primitives', path: '/design-guide', type: 'page' },
  {
    title: 'Work',
    description: 'Curriculum vitae and independent practice',
    path: '/work',
    type: 'page',
  },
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
    title: 'Garage Studio build log',
    description: 'Building a workspace in my garage.',
    path: '/garage-studio',
    type: 'page' as const,
  },
  {
    title: 'Tectonic Cross-Section',
    description:
      'Prototype: design leadership plate tectonics — uplift, thrust, and the new mountain range.',
    path: '/prototypes/design-leadership-obduction',
    type: 'page' as const,
  },
] as const;

export const footerBrand = {
  tagline: 'Design, writing, and projects.',
} as const;

/** Shared desktop and mobile footer, in display order. See docs/footer-navigation.md. */
export const footerSections = [
  {
    title: 'Work',
    links: [
      { href: '/works', label: 'Selected work', ariaLabel: 'Selected work', external: false },
      { href: '/projects', label: 'Projects', ariaLabel: 'Projects I’m building in public', external: false },
      { href: '/featured', label: 'Speaking & media', ariaLabel: 'Speaking & media appearances', external: false },
      { href: '/photos', label: 'Photos', ariaLabel: 'Photographs by David Hoang', external: false },
      { href: '/advising', label: 'Advising', ariaLabel: 'Advising for design leaders', external: false },
    ],
  },
  {
    title: 'Writing',
    links: [
      { href: '/writing', label: 'Essays', ariaLabel: 'Essays and articles', external: false },
      { href: '/notes', label: 'Notes', ariaLabel: 'Digital garden notes', external: false },
      { href: '/thesis', label: 'Thesis', ariaLabel: 'Thesis hub: convictions with further reading', external: false },
      {
        href: 'https://www.proofofconcept.pub',
        label: 'Newsletter',
        ariaLabel: 'Proof of Concept newsletter (opens in new tab)',
        external: true,
      },
      { href: '/newsletter', label: 'Subscribe', ariaLabel: 'Subscribe to the newsletter', external: false },
      { href: '/rss.xml', label: 'RSS', ariaLabel: 'Writing RSS feed', external: false },
    ],
  },
  {
    title: 'Resources',
    links: [
      { href: '/design-resources', label: 'Design resources', ariaLabel: 'Design resources and tools', external: false },
      { href: '/design-guide', label: 'Design guide', ariaLabel: 'Design system guide', external: false },
      { href: '/uses', label: 'Uses', ariaLabel: 'Tools and setup', external: false },
      { href: '/blogroll', label: 'Blogroll', ariaLabel: 'Blogroll of sites I read', external: false },
      { href: '/bookshelf', label: 'Bookshelf', ariaLabel: 'Bookshelf', external: false },
      {
        href: 'https://curius.app/david-hoang',
        label: 'Curius',
        ariaLabel: 'David Hoang on Curius (opens in new tab)',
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
  {
    title: 'Elsewhere',
    links: [
      {
        href: 'https://linkedin.com/in/dhoang2',
        label: 'LinkedIn',
        ariaLabel: 'David Hoang on LinkedIn (opens in new tab)',
        external: true,
      },
      {
        href: 'https://github.com/davidhoang',
        label: 'GitHub',
        ariaLabel: 'David Hoang on GitHub (opens in new tab)',
        external: true,
      },
      {
        href: 'https://twitter.com/davidhoang',
        label: 'Twitter',
        ariaLabel: 'David Hoang on Twitter (opens in new tab)',
        external: true,
      },
      {
        href: 'https://blog.davidhoang.com',
        label: 'Personal blog',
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
] as const;
