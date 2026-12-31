/**
 * Schema.org JSON-LD builders for davidhoang.com.
 * Keep entities linked via stable @ids; only emit facts supported by page/content data.
 */

import { siteBioLead, siteBioMetaThirdPerson } from '../data/siteCopy';
import { writingHubDescription } from '../data/writingCopy';

export const CANONICAL_SITE = 'https://www.davidhoang.com';

export const PERSON_ID = `${CANONICAL_SITE}/#person`;
export const WEBSITE_ID = `${CANONICAL_SITE}/#website`;
export const BLOG_ID = `${CANONICAL_SITE}/writing#blog`;
export const NOTES_ID = `${CANONICAL_SITE}/notes#garden`;

export const SITE_NAME = 'David Hoang';
export const SITE_ALTERNATE_NAME = 'davidhoang.com';
/** Sitewide meta / WebSite JSON-LD — aligned with homepage description (siteCopy). */
export const SITE_DESCRIPTION = siteBioMetaThirdPerson;
export const SITE_LANGUAGE = 'en-US';

/** Default `<meta name="robots">` for public indexable pages (matches MainLayout). */
export const DEFAULT_PAGE_ROBOTS = 'index, follow';

/** Stable portrait used on About — safe Person.image. */
export const PERSON_IMAGE = `${CANONICAL_SITE}/images/img-david-sf.webp`;

/** Matches About page copy — do not invent titles beyond this. */
export const PERSON_JOB_TITLE = 'VP and Head of Design, Rovo & AI and Ecosystem';
export const PERSON_WORKS_FOR = 'Atlassian';

export const PERSON_DESCRIPTION = siteBioLead;

export const PERSON_SAME_AS = [
  'https://twitter.com/davidhoang',
  'https://github.com/davidhoang',
  'https://linkedin.com/in/dhoang2',
] as const;

export type JsonLd = Record<string, unknown>;

export function absoluteUrl(pathOrUrl: string, site: string = CANONICAL_SITE): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = site.replace(/\/+$/, '');
  const path = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  const normalized = path.length > 1 ? path.replace(/\/+$/, '') : path;
  // trailingSlash: 'never' — root canonical matches sitemap (no trailing slash).
  if (normalized === '/') return base;
  return `${base}${normalized}`;
}

export function toIsoDate(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date for structured data: ${value}`);
  }
  return parsed.toISOString();
}

/** Calendar date (YYYY-MM-DD) for pages that only claim a day-level update. */
export function toIsoDateOnly(value: Date | string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return toIsoDate(value).slice(0, 10);
}

function idRef(id: string): JsonLd {
  return { '@id': id };
}

function webPageRef(canonicalUrl: string): JsonLd {
  return {
    '@type': 'WebPage',
    '@id': canonicalUrl,
  };
}

export function buildPersonJsonLd(): JsonLd {
  return {
    '@type': 'Person',
    '@id': PERSON_ID,
    name: SITE_NAME,
    url: CANONICAL_SITE,
    image: PERSON_IMAGE,
    jobTitle: PERSON_JOB_TITLE,
    description: PERSON_DESCRIPTION,
    worksFor: {
      '@type': 'Organization',
      name: PERSON_WORKS_FOR,
    },
    sameAs: [...PERSON_SAME_AS],
  };
}

export function buildWebSiteJsonLd(description: string = SITE_DESCRIPTION): JsonLd {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAME,
    url: CANONICAL_SITE,
    description,
    inLanguage: SITE_LANGUAGE,
    publisher: idRef(PERSON_ID),
    author: idRef(PERSON_ID),
    mainEntity: idRef(PERSON_ID),
  };
}

export function buildBlogJsonLd(): JsonLd {
  return {
    '@type': 'Blog',
    '@id': BLOG_ID,
    name: 'Writing',
    url: `${CANONICAL_SITE}/writing`,
    description: writingHubDescription,
    inLanguage: SITE_LANGUAGE,
    publisher: idRef(PERSON_ID),
    author: idRef(PERSON_ID),
    isPartOf: idRef(WEBSITE_ID),
  };
}

export function buildNotesGardenJsonLd(): JsonLd {
  return {
    '@type': 'CollectionPage',
    '@id': NOTES_ID,
    name: 'Notes',
    url: `${CANONICAL_SITE}/notes`,
    description: 'A digital garden of notes that may change as they grow.',
    inLanguage: SITE_LANGUAGE,
    isPartOf: idRef(WEBSITE_ID),
    author: idRef(PERSON_ID),
  };
}

/** The external newsletter has its own identity, separate from the Writing blog. */
export function buildPublicationJsonLd(publicationUrl: string, description: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Periodical',
    '@id': new URL('/#publication', publicationUrl).href,
    name: 'Proof of Concept',
    url: publicationUrl,
    description,
    inLanguage: SITE_LANGUAGE,
    author: idRef(PERSON_ID),
    publisher: idRef(PERSON_ID),
    mainEntityOfPage: idRef(absoluteUrl('/newsletter#webpage')),
  };
}

export type CollectionHubPageInput = {
  name: string;
  description: string;
  canonicalUrl: string;
  /** Stable collection @id from the site graph (e.g. BLOG_ID, NOTES_ID). */
  collectionEntityId: string;
};

/** Index pages for /writing and /notes — link the URL to the Blog/Notes entities in @graph. */
export function buildCollectionHubPageJsonLd(input: CollectionHubPageInput): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${input.canonicalUrl}#webpage`,
    url: input.canonicalUrl,
    name: input.name,
    description: input.description,
    inLanguage: SITE_LANGUAGE,
    isPartOf: idRef(WEBSITE_ID),
    author: idRef(PERSON_ID),
    mainEntity: idRef(input.collectionEntityId),
    mainEntityOfPage: webPageRef(input.canonicalUrl),
  };
}

export type WritingTagCollectionInput = {
  name: string;
  description: string;
  canonicalUrl: string;
};

/** `/writing/tag/{tag}` topic hubs — child of the site Blog entity. */
export function buildWritingTagCollectionPageJsonLd(input: WritingTagCollectionInput): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${input.canonicalUrl}#collection`,
    url: input.canonicalUrl,
    name: input.name,
    description: input.description,
    inLanguage: SITE_LANGUAGE,
    isPartOf: idRef(BLOG_ID),
    author: idRef(PERSON_ID),
    publisher: idRef(PERSON_ID),
    mainEntityOfPage: webPageRef(input.canonicalUrl),
  };
}

/** Site-wide @graph: Person + WebSite (+ Blog + Notes collection for stable linking). */
export function buildSiteGraphJsonLd(options?: { description?: string }): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildPersonJsonLd(),
      buildWebSiteJsonLd(options?.description ?? SITE_DESCRIPTION),
      buildBlogJsonLd(),
      buildNotesGardenJsonLd(),
    ],
  };
}

export type BlogPostingInput = {
  title: string;
  description: string;
  canonicalUrl: string;
  datePublished: Date | string;
  /** Omit or match published when the content collection has no update field. */
  dateModified?: Date | string;
  imageUrl?: string;
  tags?: string[];
};

export function buildBlogPostingJsonLd(input: BlogPostingInput): JsonLd {
  const published = toIsoDate(input.datePublished);
  const modified = input.dateModified != null ? toIsoDate(input.dateModified) : published;
  const postId = `${input.canonicalUrl}#blogposting`;

  const jsonLd: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': postId,
    headline: input.title,
    name: input.title,
    description: input.description,
    datePublished: published,
    dateModified: modified,
    inLanguage: SITE_LANGUAGE,
    url: input.canonicalUrl,
    mainEntityOfPage: webPageRef(input.canonicalUrl),
    isPartOf: idRef(BLOG_ID),
    author: idRef(PERSON_ID),
    publisher: idRef(PERSON_ID),
  };

  if (input.imageUrl) {
    jsonLd.image = [input.imageUrl];
  }

  if (input.tags && input.tags.length > 0) {
    jsonLd.keywords = input.tags.join(', ');
  }

  return jsonLd;
}

export type NoteCreativeWorkInput = {
  title: string;
  description: string;
  canonicalUrl: string;
  datePublished: Date | string;
  dateModified?: Date | string;
  imageUrl?: string;
  tags?: string[];
};

/**
 * Notes are a digital garden, not a blog — CreativeWork (not BlogPosting).
 * Only includes dates/tags/images present in content frontmatter.
 */
export function buildNoteCreativeWorkJsonLd(input: NoteCreativeWorkInput): JsonLd {
  const published = toIsoDate(input.datePublished);
  const modified = input.dateModified != null ? toIsoDate(input.dateModified) : published;
  const noteId = `${input.canonicalUrl}#creativework`;

  const jsonLd: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    '@id': noteId,
    name: input.title,
    headline: input.title,
    description: input.description,
    datePublished: published,
    dateModified: modified,
    inLanguage: SITE_LANGUAGE,
    url: input.canonicalUrl,
    mainEntityOfPage: webPageRef(input.canonicalUrl),
    isPartOf: idRef(NOTES_ID),
    author: idRef(PERSON_ID),
    publisher: idRef(PERSON_ID),
  };

  if (input.imageUrl) {
    jsonLd.image = [input.imageUrl];
  }

  if (input.tags && input.tags.length > 0) {
    jsonLd.keywords = input.tags.join(', ');
  }

  return jsonLd;
}

/**
 * ProfilePage wrapping the About page, whose primary subject is the Person.
 * This is the schema.org pattern for a personal "about me" page and extends
 * the site-wide Person coverage with an explicit page→person relationship.
 */
export function buildProfilePageJsonLd(input?: {
  canonicalUrl?: string;
  dateModified?: Date | string;
}): JsonLd {
  const canonicalUrl = input?.canonicalUrl ?? `${CANONICAL_SITE}/about`;

  const jsonLd: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    '@id': `${canonicalUrl}#profilepage`,
    url: canonicalUrl,
    name: `About ${SITE_NAME}`,
    inLanguage: SITE_LANGUAGE,
    isPartOf: idRef(WEBSITE_ID),
    mainEntity: idRef(PERSON_ID),
    about: idRef(PERSON_ID),
  };

  if (input?.dateModified != null) {
    jsonLd.dateModified = toIsoDate(input.dateModified);
  }

  return jsonLd;
}

/**
 * ProfilePage for /cv — primary subject is the Person (résumé surface).
 */
export function buildCvPageJsonLd(input?: {
  canonicalUrl?: string;
  dateModified?: Date | string;
}): JsonLd {
  const canonicalUrl = input?.canonicalUrl ?? `${CANONICAL_SITE}/cv`;

  const jsonLd: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    '@id': `${canonicalUrl}#profilepage`,
    url: canonicalUrl,
    name: 'CV',
    inLanguage: SITE_LANGUAGE,
    isPartOf: idRef(WEBSITE_ID),
    mainEntity: idRef(PERSON_ID),
    about: idRef(PERSON_ID),
  };

  if (input?.dateModified != null) {
    jsonLd.dateModified = toIsoDate(input.dateModified);
  }

  return jsonLd;
}

export type BreadcrumbItem = {
  name: string;
  item: string;
};

export function buildBreadcrumbListJsonLd(items: BreadcrumbItem[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}

export type WebPageJsonLdInput = {
  name: string;
  description: string;
  canonicalUrl: string;
  /** Day-level last update when the page shows one (e.g. /now). */
  dateModified?: Date | string;
  /** Stable @id for mainEntity when the page is primarily about a graph node (e.g. Person on /now). */
  mainEntityId?: string;
};

/** Standalone marketing / utility pages linked into the site WebSite graph. */
export function buildWebPageJsonLd(input: WebPageJsonLdInput): JsonLd {
  const jsonLd: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${input.canonicalUrl}#webpage`,
    url: input.canonicalUrl,
    name: input.name,
    description: input.description,
    inLanguage: SITE_LANGUAGE,
    isPartOf: idRef(WEBSITE_ID),
    author: idRef(PERSON_ID),
    mainEntityOfPage: webPageRef(input.canonicalUrl),
  };

  if (input.dateModified != null) {
    jsonLd.dateModified = toIsoDateOnly(input.dateModified);
  }

  if (input.mainEntityId) {
    jsonLd.mainEntity = idRef(input.mainEntityId);
  }

  return jsonLd;
}

export type NowPageInput = {
  title?: string;
  description: string;
  /** Day-level last update shown on the page (YYYY-MM-DD or Date). */
  dateModified: Date | string;
  canonicalUrl?: string;
};

/** /now freshness: WebPage with dateModified aligned to visible "Last updated". */
export function buildNowPageJsonLd(input: NowPageInput): JsonLd {
  const canonicalUrl = input.canonicalUrl ?? `${CANONICAL_SITE}/now`;

  return buildWebPageJsonLd({
    name: input.title ?? 'Now',
    description: input.description,
    canonicalUrl,
    dateModified: input.dateModified,
    mainEntityId: PERSON_ID,
  });
}

/** Shared /now last-updated day — keep visible copy and JSON-LD in sync. */
export const NOW_LAST_UPDATED = '2026-10-09';
export const NOW_LAST_UPDATED_LABEL = 'Friday, October 9, 2026';
