import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { rssEntriesForFeed } from '../../../utils/rssFeed';
import { rssTagFeedAtomSelfHref, writingTagsForRssFeed } from '../../../utils/rssTagFeed';
import { renderRssMarkdownContent } from '../../../utils/rssContentHtml';
import { RSS_TRAILING_SLASH, rssWritingItemPermalinks } from '../../../utils/rssFeedItems';

export async function getStaticPaths() {
  const allPosts = await getCollection('writing');
  const tags = writingTagsForRssFeed(allPosts, { production: import.meta.env.PROD });

  return tags.map((tag) => ({ params: { tag } }));
}

export async function GET(context) {
  const { tag } = context.params;

  const allPosts = await getCollection('writing');

  const taggedPosts = allPosts.filter((post) => (post.data.tags || []).includes(tag));
  const posts = rssEntriesForFeed(taggedPosts, { production: import.meta.env.PROD });

  const items = posts.map((post) => ({
    ...rssWritingItemPermalinks(context.site, post.id),
    title: post.data.title,
    pubDate: post.data.pubDate,
    description: post.data.description,
    content: renderRssMarkdownContent(post.body, context.site),
    categories: ['writing', ...(post.data.tags || [])],
  }));

  return rss({
    title: `David Hoang — Writing — ${tag}`,
    description: `Writing tagged “${tag}”. For notes, use /rss/notes.xml.`,
    site: context.site,
    trailingSlash: RSS_TRAILING_SLASH,
    items,
    customData: [
      `<language>en-us</language>`,
      `<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>`,
      `<atom:link href="${rssTagFeedAtomSelfHref(context.site, tag)}" rel="self" type="application/rss+xml"/>`,
    ].join(''),
    xmlns: {
      atom: 'http://www.w3.org/2005/Atom',
      content: 'http://purl.org/rss/1.0/modules/content/',
    },
    stylesheet: '/rss-styles.xsl',
  });
}
