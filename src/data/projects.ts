/** Each id is a shareable anchor on /projects. */
export type Project = {
  id: string;
  title: string;
  builtWith?: string;
  summary: string;
  href: string;
  links?: { label: string; href: string }[];
};

/** Software also shown in the /works sidebar. */
export const projects: (Project & { builtWith: string })[] = [
  {
    id: 'tapestry',
    title: 'Tapestry',
    builtWith: 'Replit',
    summary:
      'A recruiting tool for keeping track of designers, matching them with open roles, and sharing shortlists with hiring teams.',
    href: 'https://tapestry.design',
    links: [
      { label: 'GitHub', href: 'https://github.com/davidhoang/tapestry' },
      { label: 'Notes on the rewrite', href: 'https://www.proofofconcept.pub/p/re-writing-tapestry-for-ai-workflows' },
    ],
  },
  {
    id: 'members',
    title: 'Proof of Concept members',
    builtWith: 'Astro, Clerk, Stripe',
    summary:
      'A home for Proof of Concept subscribers to read past essays and find members-only resources.',
    href: 'https://members.proofofconcept.pub',
  },
];

export const siteProjects: Project[] = [
  {
    id: 'daily-themes',
    title: 'Daily themes',
    href: '/daily-themes',
    summary:
      'A new palette, type pairing, and surface treatment generated every morning, then checked against the layout and contrast rules before it ships. Browse the archive, or switch themes from the palette button in the corner of any page.',
  },
  {
    id: 'jev-editorial-router',
    title: 'Jev editorial router',
    href: '/experiments/jev-editorial-router',
    summary:
      'Paste a rough idea and get a typed decision back — Writing, Notes, or Projects — with the full probability distribution, a readiness score, and a check for whether the idea makes a clear claim.',
  },
  {
    id: 'greco-diorama',
    title: 'Clay diorama',
    href: '/experiments/greco-diorama',
    summary:
      'A soft-clay desert house you can spin, and the Blender-to-GLB pipeline behind the interactive homes on Now.',
  },
  {
    id: 'prototypes',
    title: 'Prototypes',
    href: '/prototypes',
    summary:
      'Standalone proof-of-concept visuals built for Proof of Concept essays, starting with the plate tectonics of design leadership.',
  },
];

export const retiredProjects: Project[] = [
  {
    id: 'labs',
    title: 'Labs',
    href: '/labs',
    summary:
      'The original playground of interactive demos and generative previews. Paused — the page stays up for old links.',
  },
];
