import { afterEach, describe, expect, it, vi } from 'vitest';
import { markdownToHtml, parseBioMarkdown } from '../src/utils/aboutBioMarkdown';
import { resolveBioPreviews } from '../src/utils/aboutLinkPreviews';

describe('About bio sections', () => {
  it('uses the Markdown order, keeping tab names separate from display titles', () => {
    const { sections: bios } = parseBioMarkdown("# Long Form\n\n## It's a long story\n\nI **draw**.\n\n# Medium\n\nHello.");
    expect(bios).toEqual([
      { type: 'Long Form', title: "It's a long story", content: '<p>I <strong>draw</strong>.</p>', headings: [] },
      { type: 'Medium', title: 'Medium', content: '<p>Hello.</p>', headings: [] },
    ]);
  });

  it('keeps subheadings, quotes, and code examples in the same bio', () => {
    const { sections: bios } = parseBioMarkdown('# Short\n## Hello\n### Early days\n\n> # In a quote\n\n~~~\n# In a code block\n~~~');
    expect(bios).toHaveLength(1);
    expect(bios[0].content).toContain('<h3 id="bio-section-early-days">Early days</h3>');
    expect(bios[0].content).toContain('<code># In a code block');
  });

  it('indexes only top-level H3s with plain labels and unique anchors across tabs', () => {
    const { sections } = parseBioMarkdown([
      '# Long Form', '## A story', '### **New** York', '> ### Quote', '#### Detail',
      '~~~', '### Example', '~~~', '### New York', '# Short', '### New York', '### Hà Nội',
    ].join('\n'));
    expect(sections[0].headings).toEqual([
      { slug: 'bio-section-new-york', text: 'New York' },
      { slug: 'bio-section-new-york-2', text: 'New York' },
    ]);
    expect(sections[1].headings).toEqual([
      { slug: 'bio-section-new-york-3', text: 'New York' },
      { slug: 'bio-section-hà-nội', text: 'Hà Nội' },
    ]);
    for (const section of sections) {
      for (const { slug } of section.headings) expect(section.content).toContain(`<h3 id="${slug}">`);
    }
  });

  it('keeps consecutive photos together without rendering images or empty paragraphs', () => {
    const html = markdownToHtml('![My "art"](/art.jpg)  \n![Home](/home.webp)\n\nHello.\n\n![Team](/team.avif)');
    expect(html).not.toContain('<img');
    expect(html).toContain('aria-label="My &quot;art&quot;"');
    expect(html).toContain('</span><span class="sr-only" data-bio-photo="/home.webp"');
    expect(html.match(/<p>/g)).toHaveLength(1);
    expect(html).toContain('<p>Hello.</p>');
  });

  it('resolves the singular About image path for scrolling photos and word previews', () => {
    const html = markdownToHtml('![Street](/image/about/street.jpg)\n\n[Home](/image/about/home.png)');
    expect(html).toContain('data-bio-photo="/images/about/street.jpg"');
    expect(html).toContain('href="/images/about/home.png"');
  });

  it('keeps inline figures between photo stacks with optional captions and alt text', () => {
    const html = markdownToHtml([
      '![First](/first.jpg)',
      '![View & sky](/image/about/sky.jpg “April & May”){inline}',
      '![Last](/last.jpg)',
      '',
      '![](/images/about/street.jpg){inline}',
    ].join('\n'));
    expect(html.match(/data-bio-photo=/g)).toHaveLength(2);
    expect(html.match(/<figure class="bio-inline-photo">/g)).toHaveLength(2);
    expect(html).toContain('src="/images/about/sky.jpg" alt="View &amp; sky"');
    expect(html).toContain('<figcaption>April &amp; May</figcaption>');
    expect(html.match(/<figcaption>/g)).toHaveLength(1);
    expect(html).not.toContain('{inline}');
    expect(html).not.toContain('<p>');
  });

  it('leaves inline examples in prose and code alone', () => {
    expect(markdownToHtml('Type `![](/image.jpg){inline}` or {inline}.')).toContain(
      '<code>![](/image.jpg){inline}</code> or {inline}.',
    );
  });

  it('keeps the Carnage sprite sheet out of photo stacks and preserves the accessible label', () => {
    const html = markdownToHtml([
      '![Before](/before.jpg)',
      '![Maximum Carnage the game](/image/about/img-sprite-carnage.png)',
      '![After](/after.jpg)',
    ].join('\n'));
    expect(html).toContain('data-bio-carnage="/images/about/img-sprite-carnage.png"');
    expect(html).toContain('aria-label="Maximum Carnage the game"');
    expect(html.match(/data-bio-photo=/g)).toHaveLength(2);
    expect(html).not.toContain('<img');
  });

  it('keeps optional captions on each scrolling photo, separate from its alt text', () => {
    const html = markdownToHtml([
      '![A family portrait](/family.jpg "At home & away")',
      '![A sketch](/sketch.jpg)',
      '![](/family.jpg "Another memory")',
    ].join('\n'));
    expect(html).toContain('data-bio-photo="/family.jpg" data-caption="At home &amp; away"');
    expect(html).toContain('aria-label="A family portrait" aria-description="At home &amp; away"');
    expect(html).toContain('data-bio-photo="/sketch.jpg" role="img" aria-label="A sketch"');
    expect(html).toContain('data-caption="Another memory" role="img" aria-label="Another memory"');
    expect(html.match(/<\/span><span/g)).toHaveLength(2);
    expect(html).not.toContain('<img');
  });

  it('escapes caption markup and quotes on scrolling photos', () => {
    const html = markdownToHtml(`![Print](/print.jpg 'The "first" <print>')`);
    expect(html).toContain('data-caption="The &quot;first&quot; &lt;print&gt;"');
    expect(html).not.toContain('<print>');
  });

  it('accepts smart quotes in both kinds of photo captions and preserves quoted prose', () => {
    const html = markdownToHtml('“Hello”\n\n![](/family.jpg “My brother and I”)\n\n[Wilson](/cat.jpg “As a kitten”)');
    expect(html).toContain('“Hello”');
    expect(html).toContain('data-bio-photo="/family.jpg" data-caption="My brother and I"');
    expect(html).toContain('href="/cat.jpg" data-caption="As a kitten"');
  });

  it('distinguishes word previews from ordinary links, even with queries and fragments', () => {
    const html = markdownToHtml('[Photo](https://example.org/a.JPG?w=800#photo) and [post](/post?name=b.png)');
    expect(html).toContain('href="https://example.org/a.JPG?w=800#photo" class="bio-photo-link"');
    expect(html).toContain('<a href="/post?name=b.png">post</a>');
    expect(html).not.toContain('target="_blank"');
  });

  it('uses a quoted photo title as a caption and accessible description without a tooltip', () => {
    const html = markdownToHtml('[Wilson](/images/about/img-wilson.jpg "Wilson as a kitten")');
    expect(html).toContain('data-caption="Wilson as a kitten"');
    expect(html).toContain('aria-description="Wilson as a kitten"');
    expect(html).not.toContain(' title=');
    expect(markdownToHtml('[Wilson](/images/about/img-wilson.jpg)')).not.toContain('data-caption');
    expect(markdownToHtml('[Writing](/writing "Essays")')).toContain('title="Essays"');
  });

  it('escapes raw HTML and leaves unsafe links inert', () => {
    const html = markdownToHtml('<script>alert(1)</script> [open](javascript:alert(1))');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('href=');
  });
});

describe('About link previews', () => {
  afterEach(() => vi.restoreAllMocks());

  it('collects distinct destinations across tabs and keeps image links separate', () => {
    const { links } = parseBioMarkdown('# One\nhttps://example.org/\n\n# Two\n[Site](https://example.org/) [Art](/art.png) [Now](/now)');
    expect([...links.keys()]).toEqual(['https://example.org/', '/now']);
  });

  it('resolves local writing and site pages without fetching them', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const post = { title: 'My post', description: 'New work', coverImage: '/images/post.webp' };
    const cards = await resolveBioPreviews(
      new Map([['/writing/post#art', 'Art'], ['/career-odyssey', 'odyssey'], ['mailto:me@example.org', 'Email']]),
      new Map([['/writing/post', post]]),
    );
    expect(cards).toMatchObject([
      { title: 'My post', image: '/images/post.webp' },
      { title: 'Career Odyssey', host: 'davidhoang.com' },
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('resolves relative share images and degrades to the label and domain on failure', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('<title>My studio</title><meta property="og:image" content="/share.jpg">'))
      .mockRejectedValueOnce(new Error('offline'));
    const cards = await resolveBioPreviews(
      new Map([['https://example.org/about', 'Studio'], ['https://offline.example.org/', 'Notes']]),
      new Map(),
    );
    expect(cards).toMatchObject([
      { title: 'My studio', image: 'https://example.org/share.jpg' },
      { title: 'Notes', host: 'offline.example.org' },
    ]);
  });
});

describe('About bio markdownToHtml links', () => {
  it.each([
    'https://www.youtube.com/watch?v=FV2zr-TdxuU&list=example',
    'https://youtu.be/FV2zr-TdxuU?t=30',
    'https://m.youtube.com/shorts/FV2zr-TdxuU',
    'https://www.youtube-nocookie.com/embed/FV2zr-TdxuU',
  ])('adds a play icon and keeps the preview and new-tab hint for %s', href => {
    const { sections, links } = parseBioMarkdown(`# Long Form\n[Song](${href})`);
    const html = sections[0].content;
    expect(links.get(href)).toBe('Song');
    expect(html).toContain('class="bio-video-link"');
    expect(html).toContain('aria-description="YouTube"');
    expect(html).toContain('Song<svg aria-hidden="true"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('(opens in a new tab)');
  });

  it('only marks YouTube hosts and keeps the icon inside its own link', () => {
    const html = markdownToHtml(
      'https://youtu.be/FV2zr-TdxuU [Other](https://notyoutube.com/watch?v=FV2zr-TdxuU) ' +
      '[Redirect](https://example.org/?url=https://youtube.com/watch?v=FV2zr-TdxuU)',
    );
    expect(html.match(/<svg/g)).toHaveLength(1);
    expect(html).toContain('>https://youtu.be/FV2zr-TdxuU<svg');
  });

  it('adds target, rel, and sr-only hint for external http(s) URLs', () => {
    const html = markdownToHtml('Read [Example](https://example.com) for more.');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('<span class="sr-only"> (opens in a new tab)</span>');
    expect(html).toMatch(/<a[^>]*>Example<span class="sr-only"> \(opens in a new tab\)<\/span><\/a>/);
  });

  it('omits target, rel, and sr-only hint for internal relative URLs', () => {
    const html = markdownToHtml('See [Writing](/writing) on this site.');
    expect(html).toContain('href="/writing"');
    expect(html).not.toContain('target="_blank"');
    expect(html).not.toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('sr-only');
    expect(html).toMatch(/<a href="\/writing">Writing<\/a>/);
  });
});
