import MarkdownIt from 'markdown-it';
import type Token from 'markdown-it/lib/token.mjs';
import { resolveAssetImage } from './assetImages';

const md = new MarkdownIt({ linkify: true });
const imageUrl = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i;

function aboutImagePath(src: string) {
  return src.replace(/^\/image\/about\//, '/images/about/');
}

// Editors can turn the two Markdown title delimiters into typographic quotes.
md.core.ruler.before('inline', 'bio-photo-quotes', state => {
  for (const token of state.tokens) {
    if (token.type !== 'inline' || !token.content.includes('“')) continue;
    token.content = token.content.replace(/\]\((\S+)\s+“([^”\n]*)”\)/g, (match, src, caption) =>
      imageUrl.test(src.split(/[?#]/)[0]) ? `](${src} "${caption.replaceAll('"', '&quot;')}")` : match
    );
  }
});

const youtubeHost = /(?:^|\.)(?:youtube(?:-nocookie)?\.com|youtu\.be)$/i;
const newTabHint = '<span class="sr-only"> (opens in a new tab)</span>';
const videoIcon = `<svg aria-hidden="true" width="16" height="14" viewBox="0 0 16 14" fill="currentColor">
  <path fill-rule="evenodd" d="M3 1.5h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3ZM6.25 4.25v5.5L11 7Z"/>
</svg>`;
const photoIcon = '<svg aria-hidden="true" width="14" height="14"><use href="#bio-photo-icon"/></svg>';

md.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
  const link = tokens[index];
  const href = link.attrGet('href') ?? '';
  env.linkHint = '';
  if (imageUrl.test(href.split(/[?#]/)[0])) {
    link.attrSet('href', aboutImagePath(href));
    // Use the Markdown title on the photo, without a competing browser tooltip.
    const title = link.attrs?.find(([name]) => name === 'title');
    if (title) title[0] = 'data-caption';
    link.attrSet('class', 'bio-photo-link');
    link.attrSet('aria-description', title?.[1] || 'Image preview');
    env.linkHint = photoIcon;
  } else {
    if (href && !href.startsWith('#')) env.links?.set(href, tokens[index + 1].content);
    if (/^https?:\/\//i.test(href)) {
      link.attrSet('target', '_blank');
      link.attrSet('rel', 'noopener noreferrer');
      if (youtubeHost.test(URL.parse(href)?.hostname ?? '')) {
        link.attrSet('class', 'bio-video-link');
        link.attrSet('aria-description', 'YouTube');
        env.linkHint = videoIcon;
      }
      env.linkHint += newTabHint;
    }
  }
  return renderer.renderToken(tokens, index, options);
};

md.renderer.rules.link_close = (_tokens, _index, _options, env) => env.linkHint + '</a>';

// Keep the description at its reading position. Only the active photo is requested.
md.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const image = tokens[index];
  const path = aboutImagePath(image.attrGet('src') ?? '');
  const src = md.utils.escapeHtml(path);
  const alt = md.utils.escapeHtml(renderer.renderInlineAsText(image.children ?? [], options, env));
  const caption = md.utils.escapeHtml(image.attrGet('title')?.trim() ?? '');
  const label = alt || caption;
  if (image.meta?.inline) {
    const asset = resolveAssetImage(path.split(/[?#]/)[0]);
    const size = asset?.width && asset.height ? ` width="${asset.width}" height="${asset.height}"` : '';
    const credit = caption ? `<figcaption>${caption}</figcaption>` : '';
    return `<figure class="bio-inline-photo"><img src="${src}" alt="${alt}"${size} loading="lazy" decoding="async">${credit}</figure>`;
  }
  // This sheet is an animation cue, never a photograph in the passage stack.
  const marker = src === '/images/about/img-sprite-carnage.png' ? 'data-bio-carnage' : 'data-bio-photo';
  const attributes = [`class="sr-only"`, `${marker}="${src}"`];
  if (caption) attributes.push(`data-caption="${caption}"`);
  if (label) attributes.push('role="img"', `aria-label="${label}"`);
  else attributes.push('aria-hidden="true"');
  if (caption && caption !== label) attributes.push(`aria-description="${caption}"`);
  return `<span ${attributes.join(' ')}></span>`;
};

function renderBody(tokens: Token[], links?: Map<string, string>): string {
  // Standalone images mark a point between paragraphs without adding a paragraph gap.
  for (const [i, token] of tokens.entries()) {
    if (token.type !== 'paragraph_open') continue;
    const inline = tokens[i + 1].children;
    if (inline?.length && inline.every((item, index) =>
      ['image', 'softbreak', 'hardbreak'].includes(item.type) ||
      (item.type === 'text' && item.content.trim() === '{inline}' && inline[index - 1]?.type === 'image')
    )) {
      // Only consume the suffix on image-only lines, never in prose or code.
      for (const [index, item] of inline.entries()) {
        if (item.type === 'text') inline[index - 1].meta = { inline: true };
      }
      tokens[i + 1].children = inline.filter(item => item.type === 'image');
      token.hidden = tokens[i + 2].hidden = true;
    }
  }
  return md.renderer.render(tokens, md.options, { links }).trim();
}

export function markdownToHtml(markdown: string): string {
  return renderBody(md.parse(markdown, {}));
}

export function parseBioMarkdown(markdown: string) {
  type Heading = { slug: string; text: string };
  const sections: { type: string; title: string; content: string; headings: Heading[] }[] = [];
  const ids = new Set<string>();
  const links = new Map<string, string>();
  const tokens = md.parse(markdown, {});
  let type = '';
  let title = '';
  let body: Token[] = [];

  function finishSection() {
    if (!type) return;
    const headings: Heading[] = [];
    for (const [i, token] of body.entries()) {
      if (token.type !== 'heading_open' || token.level !== 0 || token.tag !== 'h3') continue;
      const text = (body[i + 1].children ?? []).map(child => child.content).join('').trim();
      if (!text) continue;
      const name = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
      const base = `bio-section-${name || 'untitled'}`;
      let slug = base;
      for (let n = 2; ids.has(slug); n++) slug = `${base}-${n}`;
      ids.add(slug);
      token.attrSet('id', slug);
      headings.push({ slug, text });
    }
    sections.push({ type, title: title || type, content: renderBody(body, links), headings });
  }

  // Only top-level headings count, so examples in quotes and code fences stay intact.
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === 'heading_open' && token.level === 0 && token.tag === 'h1') {
      finishSection();
      type = tokens[i + 1].content.trim();
      title = '';
      body = [];
      i += 2;
    } else if (token.type === 'heading_open' && token.level === 0 && token.tag === 'h2' && !title) {
      title = tokens[i + 1].content.trim();
      i += 2;
    } else if (type) {
      body.push(token);
    }
  }
  finishSection();
  return { sections, links };
}
