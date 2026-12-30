import type { FeaturedMediaSource } from '../utils/featuredMedia';

/** Add a URL and fallback title. The optional source line defaults to the hostname. */
export const featuredMedia: FeaturedMediaSource[] = [
  {
    url: 'https://podcasts.apple.com/us/podcast/47-designing-creative-tools-with-david-hoang/id1504506097?i=1000547084657',
    kicker: 'Metamuse · Podcast',
    fallbackTitle: 'Designing creative tools',
  },
  {
    url: 'https://www.codenewbie.org/podcast/how-no-code-tools-can-help-your-coding',
    kicker: 'CodeNewbie · Podcast',
    fallbackTitle: 'How no-code tools can help your coding',
  },
  {
    url: 'https://webflow.com/blog/from-no-code-to-know-code',
    kicker: 'Webflow · Essay',
    fallbackTitle: 'From no-code to know code',
  },
];
