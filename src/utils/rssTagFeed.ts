import { rssEntriesForFeed, type RssCollectionEntry } from './rssFeed';
import { collectWritingTags } from './writingTags';

type TaggedWritingEntry = RssCollectionEntry & {
  data: RssCollectionEntry['data'] & { tags?: string[] };
};

/** Tags that have at least one visible writing post for RSS (production omits drafts). */
export function writingTagsForRssFeed<T extends TaggedWritingEntry>(
  entries: T[],
  options: { production?: boolean } = {},
): string[] {
  const posts = rssEntriesForFeed(entries, options);
  return collectWritingTags(posts).map(({ tag }) => tag);
}

/** Absolute `atom:link rel="self"` href for `/rss/tag/{tag}.xml`. */
export function rssTagFeedAtomSelfHref(site: string | URL, tag: string): string {
  return new URL(`rss/tag/${encodeURIComponent(tag)}.xml`, site).href;
}