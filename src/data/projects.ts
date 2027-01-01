/** Ongoing projects on /projects. */
export type Project = {
  id: string;
  title: string;
  summary: string;
  image: string;
  imageAlt: string;
  details: string[];
  href?: string;
  source?: string;
  writing: { title: string; href: string }[];
};

export const projects: Project[] = [
  {
    id: 'tapestry',
    title: 'Tapestry',
    summary:
      'A tool I’m building to stay in touch with designers I meet, even when I’m not hiring.',
    image: '/images/projects/tapestry-for-ai-workflows-1280.webp',
    imageAlt: 'A sketch of Tapestry connecting a directory of designers to a custom view and a chat window.',
    details: [
      'I often meet someone whose work I admire long before I have a role for them. By the time a position opens up, the part I want to remember is usually a detail from our conversation. What did they want to work on next?',
      'Tapestry keeps my notes alongside a directory of designers. I can make a shortlist for a team or ask an AI assistant to search the same directory through Tapestry’s MCP server. I still make the introductions myself.',
    ],
    href: 'https://tapestry.design',
    source: 'https://github.com/davidhoang/tapestry',
    writing: [
      { title: 'Re-writing Tapestry for AI workflows', href: 'https://www.proofofconcept.pub/p/re-writing-tapestry-for-ai-workflows' },
    ],
  },
  {
    id: 'members',
    title: 'Proof of Concept for Members',
    summary:
      'A library for paid subscribers to explore the Proof of Concept archive, digital zines, and guides to how I work.',
    image: '/images/projects/sketch-scan-build-1280.webp',
    imageAlt: 'Handwritten notes and drawings lead to an open notebook, then to code and a tablet.',
    details: [
      'An email is a good way to deliver an essay. It’s a harder place to find something you read six months ago. I’m building a library where members can search past issues by title, subtitle, or issue number.',
      'The site also gives me room to try other formats. I can put a digital zine next to a guide that walks through how I take a sketch on paper, scan it, and build a working prototype.',
    ],
    href: 'https://members.proofofconcept.pub',
    writing: [
      { title: 'Introducing Proof of Concept for Members', href: 'https://www.proofofconcept.pub/p/introducing-proof-of-concept-for' },
    ],
  },
  {
    id: 'garage-studio',
    title: 'Garage Studio',
    summary:
      'I’m turning my garage into a studio and sharing how the space changes as I work in it.',
    image: '/images/projects/work-beyond-laptops-1280.webp',
    imageAlt: 'A studio desk with a notebook, loose cards, a camera on a stand, and two screens above it.',
    details: [
      'A garage is close enough to the house that I can step into it for a few minutes. It’s also a place where I can leave a project spread out on a table and come back to it the next day.',
      'I’m exploring how to move between sketching on paper and working with software. In this sketch, a camera looks down at the desk. I can keep drawing while the screens above the table show what I’m building.',
    ],
    writing: [
      { title: 'Garage studios', href: 'https://www.proofofconcept.pub/p/garage-studios' },
      { title: 'Work beyond laptops', href: 'https://www.proofofconcept.pub/p/work-beyond-laptops' },
    ],
  },
];

/** Smaller experiments and archived pages linked from the Projects hub. */
export type SiteProject = {
  id: string;
  title: string;
  href: string;
  summary: string;
};

export const siteProjects: SiteProject[] = [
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

export const retiredProjects: SiteProject[] = [
  {
    id: 'labs',
    title: 'Labs',
    href: '/labs',
    summary:
      'The original playground of interactive demos and generative previews. Paused — the page stays up for old links.',
  },
];
