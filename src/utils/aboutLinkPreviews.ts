import { discoverableStaticPages } from '../data/navigation';
import { CANONICAL_SITE } from './structuredData';
import { fetchOpenGraphPreview, type OpenGraphPreview } from './openGraph';

type Page = { title: string; description: string; coverImage?: string; ogImage?: string };

const localImages: Record<string, string> = {
  '/now': '/images/img-david-now.webp',
  '/career-odyssey': '/images/about/img-ody-2009-san-francisco.webp',
  'onemedical.com': '/images/blog/img-181-one-medical-storyboards@2x.webp',
};

// About is static. Reuse requests across tabs and dev-server renders.
const previews = new Map<string, Promise<OpenGraphPreview | null>>();
function remotePreview(url: string) {
  if (!previews.has(url)) {
    previews.set(url, fetchOpenGraphPreview(url, 3000).catch(() => null));
  }
  return previews.get(url);
}

function previewImage(src: string | null | undefined, base: URL) {
  if (!src || !URL.canParse(src, base)) return null;
  const image = new URL(src, base);
  if (image.protocol !== 'https:') return null;
  return image.origin === CANONICAL_SITE ? image.pathname + image.search : image.href;
}

/** Resolve only links authored in bio.md. No URL lookup endpoint is exposed to visitors. */
export async function resolveBioPreviews(links: Map<string, string>, writing: Map<string, Page>) {
  const cards = await Promise.all([...links].map(async ([href, label]) => {
    if (!URL.canParse(href, CANONICAL_SITE)) return;
    const url = new URL(href, CANONICAL_SITE);
    if (!['https:', 'http:'].includes(url.protocol)) return;
    const host = url.hostname.replace(/^www\./, '');
    const path = url.pathname.replace(/\/$/, '') || '/';
    const internal = url.origin === CANONICAL_SITE;
    const article = internal ? writing.get(path) : undefined;
    const page = article ?? (internal ? discoverableStaticPages.find(item => item.path === path) : undefined);
    const og = !internal && url.protocol === 'https:' ? await remotePreview(url.href) : null;
    const title = page?.title || og?.title?.trim() || label || host;
    const description = page?.description || og?.description?.trim() || '';
    const image = previewImage(article?.coverImage || article?.ogImage || og?.image, url)
      ?? localImages[internal ? path : host];
    return { href, host, title: title.slice(0, 140), description: description.slice(0, 220), image };
  }));
  return cards.filter(card => card !== undefined);
}
