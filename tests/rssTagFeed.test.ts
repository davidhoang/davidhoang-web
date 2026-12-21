import { describe, expect, it } from 'vitest';
import {
  rssTagFeedAtomSelfHref,
  writingTagsForRssFeed,
} from '../src/utils/rssTagFeed';

const SITE = 'https://www.davidhoang.com';

describe('writingTagsForRssFeed', () => {
  const posts = [
    {
      id: 'draft-only-tag',
      data: {
        draft: true,
        pubDate: new Date('2026-01-10'),
        tags: ['secret-wip'],
      },
    },
    {
      id: 'published',
      data: {
        draft: false,
        pubDate: new Date('2026-01-05'),
        tags: ['design'],
      },
    },
    {
      id: 'another-published',
      data: {
        draft: false,
        pubDate: new Date('2026-01-01'),
        tags: ['design'],
      },
    },
  ];

  it('excludes tags that only appear on draft posts in production', () => {
    const tags = writingTagsForRssFeed(posts, { production: true });
    expect(tags).toEqual(['design']);
    expect(tags).not.toContain('secret-wip');
  });

  it('includes draft-only tags when not in production mode', () => {
    const tags = writingTagsForRssFeed(posts, { production: false });
    expect(tags).toContain('design');
    expect(tags).toContain('secret-wip');
  });
});

describe('rssTagFeedAtomSelfHref', () => {
  it('URL-encodes spaces and reserved characters in the tag segment', () => {
    expect(rssTagFeedAtomSelfHref(SITE, 'interface design')).toBe(
      `${SITE}/rss/tag/interface%20design.xml`,
    );
    expect(rssTagFeedAtomSelfHref(SITE, 'c++')).toBe(`${SITE}/rss/tag/c%2B%2B.xml`);
    expect(rssTagFeedAtomSelfHref(SITE, 'foo&bar')).toBe(`${SITE}/rss/tag/foo%26bar.xml`);
  });

  it('leaves simple slug tags unencoded', () => {
    expect(rssTagFeedAtomSelfHref(SITE, 'design')).toBe(`${SITE}/rss/tag/design.xml`);
  });
});