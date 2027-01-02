import { shouldEnablePointerHoverMotion } from '../utils/viewport-capabilities';
import { revealStagger } from '../utils/motion';
import type { resolveBioPreviews } from '../utils/aboutLinkPreviews';
import { initCarnage } from './aboutCarnage';

type BioPhoto = { src: string; caption?: string };
type LinkPreview = Awaited<ReturnType<typeof resolveBioPreviews>>[number];

// Follow the order of the passages, even when scrolling backwards or jumping by heading.
const passagePositions = ['top-right', 'bottom-left', 'top-left', 'middle-right', 'bottom-right'] as const;
type PhotoPosition = typeof passagePositions[number] | 'lower-middle-left' | 'lower-middle-right';

function readPhotoGroups(panel: HTMLElement) {
  const groups: { marker: HTMLElement; photos: BioPhoto[]; position?: PhotoPosition; edge: 'top' | 'bottom' }[] = [];
  let positionIndex = 0;
  for (const marker of panel.querySelectorAll<HTMLElement>('[data-bio-photo], [data-bio-carnage], .bio-inline-photo')) {
    // A print directly before an inline image shares its reading position.
    // Keep it alongside the image until the bottom crosses the reading line.
    if (!marker.hasAttribute('data-bio-photo')) {
      const paired = marker.matches('.bio-inline-photo') && marker.previousElementSibling?.hasAttribute('data-bio-photo');
      groups.push({ marker, photos: [], edge: paired ? 'bottom' : 'top' });
      continue;
    }
    const photo = { src: marker.dataset.bioPhoto!, caption: marker.dataset.caption };
    const previous = groups.at(-1);
    if (previous && marker.previousElementSibling?.hasAttribute('data-bio-photo')) {
      previous.photos.push(photo);
    } else {
      const position = passagePositions[positionIndex++ % passagePositions.length];
      groups.push({ marker, photos: [photo], position, edge: 'top' });
    }
  }
  return groups;
}

function createGroup(photos: BioPhoto[]) {
  const group = document.createElement('div');
  group.className = 'photo-group';
  group.setAttribute('aria-hidden', 'true');
  const count = photos.length;
  // Give each print a distinct release while keeping long stacks bounded.
  const stagger = 2 * revealStagger(count);
  group.style.setProperty('--count', String(count));
  photos.forEach(({ src, caption }, index) => {
    const image = new Image();
    image.alt = '';
    image.src = src;
    let photo: HTMLElement = image;
    if (caption) {
      photo = document.createElement('figure');
      const label = document.createElement('figcaption');
      label.textContent = caption;
      photo.append(image, label);
    }
    photo.style.zIndex = String(count - index);
    photo.style.setProperty('--deal-delay', `${(count - index - 1) * stagger}s`);
    photo.style.setProperty('--tilt', String(count === 1 ? 0 : 2 * index / (count - 1) - 1));
    photo.style.setProperty('--slot', String((index + 0.5) / count - 0.5));
    group.append(photo);
  });
  return group;
}

function createLinkGroup(template: HTMLTemplateElement, link: HTMLAnchorElement, card?: LinkPreview) {
  const group = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
  const image = group.querySelector('img')!;
  if (card?.image) image.src = card.image;
  else image.remove();
  group.querySelector('strong')!.textContent = card?.title || link.innerText;
  group.querySelector('small')!.textContent = card?.host || link.hostname;
  const description = group.querySelector('span')!;
  if (card?.description) description.textContent = card.description;
  else description.remove();
  return group;
}

/** The active passage owns the photos until a word preview takes priority. */
export function initBioPhotos(stage: HTMLElement, initialPanel: HTMLElement) {
  const controller = new AbortController();
  const { signal } = controller;
  const wrapper = stage.parentElement!;
  const carnage = initCarnage(wrapper.querySelector<HTMLCanvasElement>('.bio-carnage')!, signal);
  const toggle = stage.querySelector('button')!;
  const template = stage.querySelector('template')!;
  // One static index replaces a full copy of the card markup for every URL.
  // A missing index still leaves the link label, domain and destination usable.
  const cards = fetch('/about-previews.json', { signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]) })
    .then(response => response.json() as Promise<LinkPreview[]>)
    .then(items => new Map(items.map(item => [new URL(item.href, document.baseURI).href, item])))
    .catch(() => new Map<string, LinkPreview>());
  const cache = new Map<string, Promise<HTMLElement>>();
  let panel = initialPanel;
  let cues = readPhotoGroups(panel);
  let preview: HTMLAnchorElement | null = null;
  let current: HTMLElement | undefined;
  let requested = '';
  let hoverTimer = 0;
  let frame = 0;

  function spread(open: boolean, pinned = false) {
    stage.toggleAttribute('data-spread', open);
    toggle.setAttribute('aria-pressed', String(pinned));
  }

  async function prepare(photos: BioPhoto[], position: PhotoPosition) {
    const trigger = preview;
    const card = trigger && !trigger.classList.contains('bio-photo-link') ? trigger : null;
    const group = card
      ? createLinkGroup(template, card, (await cards).get(card.href))
      : createGroup(photos);
    group.classList.toggle('preview', !!trigger);
    const slot = document.createElement('div');
    slot.className = 'photo-slot';
    slot.dataset.position = position;
    slot.append(group);
    stage.append(slot);
    // Decode as a group so network timing can't change the order of the deal.
    await Promise.all([...group.querySelectorAll('img')].map(async image => {
      // A slow third-party thumbnail shouldn't hold up the text preview.
      const deadline = card ? window.setTimeout(() => image.removeAttribute('src'), 650) : 0;
      try {
        await image.decode();
      } catch {
        // Link captions can stand on their own if a remote thumbnail fails.
        if (card) image.remove();
        else (image.closest('figure') ?? image).remove();
      } finally {
        clearTimeout(deadline);
      }
    }));
    // Commit the starting pose even when all the images came from cache.
    group.getBoundingClientRect();
    return group;
  }

  async function show(photos: BioPhoto[] = [], position: PhotoPosition = 'middle-right') {
    // A photo can have different captions in different passages.
    const key = photos.length ? JSON.stringify([photos, position, !!preview]) : '';
    if (requested === key) return;
    requested = key;
    if (key && !cache.has(key)) cache.set(key, prepare(photos, position));
    const next = key ? await cache.get(key) : undefined;
    // A newer scroll position or pointer target can supersede a pending load.
    if (signal.aborted || requested !== key || current === next) return;
    current?.classList.remove('current');
    current = next;
    current?.classList.add('current');
    stage.toggleAttribute('data-visible', !!current);
    if (!preview) delete stage.dataset.float;
    toggle.hidden = !next || next.children.length < 2;
    if (next && !toggle.hidden) next.parentElement!.append(toggle);
    spread(false);
  }

  function update() {
    frame = 0;
    const bounds = panel.getBoundingClientRect();
    if (bounds.top >= innerHeight || bounds.bottom <= 0) {
      preview = null;
      carnage.stop();
      show();
      return;
    }
    const leading = cues[0]?.marker.matches('.bio-prose > [data-bio-photo]:nth-child(1 of :not(h3))');
    if (preview) {
      const rect = preview.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < innerHeight) {
        if (!leading) stage.dataset.float = rect.top < innerHeight / 2 ? 'bottom' : 'top';
        // Keep the lower previews away from their trigger, including keyboard focus.
        const position = rect.bottom < innerHeight * 0.64 ? wordPositions.get(preview) : undefined;
        show([{ src: preview.href, caption: preview.dataset.caption }], position);
        return;
      }
      preview = null;
    }

    let active = leading ? cues[0] : undefined;
    for (const cue of cues) {
      if (cue.marker.getBoundingClientRect()[cue.edge] > innerHeight * 0.52) break;
      active = cue;
    }
    show(active?.photos, active?.position);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function dismiss() {
    clearTimeout(hoverTimer);
    hoverTimer = 0;
    preview = null;
    schedule();
  }

  toggle.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch' && shouldEnablePointerHoverMotion()) {
      stage.setAttribute('data-spread', '');
    }
  }, { signal });
  toggle.addEventListener('pointerleave', () => {
    if (!toggle.matches(':focus-visible, [aria-pressed=true]')) spread(false);
  }, { signal });
  toggle.addEventListener('focus', () => {
    if (toggle.matches(':focus-visible')) stage.setAttribute('data-spread', '');
  }, { signal });
  toggle.addEventListener('blur', () => spread(false), { signal });
  toggle.addEventListener('click', () => {
    const pin = toggle.getAttribute('aria-pressed') !== 'true';
    spread(pin, pin);
  }, { signal });

  const wordPositions = new Map<HTMLAnchorElement, PhotoPosition>();
  for (const link of wrapper.querySelectorAll<HTMLAnchorElement>('.bio-prose a[href]')) {
    const isPhoto = link.classList.contains('bio-photo-link');
    const sprite = link.getAttribute('href') === '/images/about/img-amazing-spider-man.webp'
      ? link.closest('.bio-prose')?.querySelector<HTMLElement>('[data-bio-carnage]')?.dataset.bioCarnage
      : undefined;
    if (isPhoto) {
      // Leave the bottom of the viewport open for the attack.
      wordPositions.set(link, sprite ? 'top-right' : wordPositions.size % 2 ? 'lower-middle-right' : 'lower-middle-left');
    }
    if (!isPhoto && (link.getAttribute('href')?.startsWith('#') || !/^https?:$/.test(link.protocol))) continue;
    function reveal() {
      if (sprite && preview !== link) void carnage.play(sprite);
      preview = link;
      schedule();
    }
    // Scrolling under a stationary cursor can fire pointerenter on unrelated links.
    link.addEventListener('pointermove', event => {
      if (preview === link || hoverTimer || event.pointerType === 'touch' || !shouldEnablePointerHoverMotion()) return;
      hoverTimer = window.setTimeout(() => {
        hoverTimer = 0;
        if (panel.contains(link) && link.matches(':hover')) reveal();
      }, 90);
    }, { signal });
    link.addEventListener('pointerleave', event => {
      // Touch sends pointerleave before click, even on a second tap of the same link.
      if (event.pointerType === 'touch' || !shouldEnablePointerHoverMotion()) return;
      clearTimeout(hoverTimer);
      hoverTimer = 0;
      if (preview === link && !link.matches(':focus-visible')) dismiss();
    }, { signal });
    link.addEventListener('focus', () => {
      if (link.matches(':focus-visible')) reveal();
    }, { signal });
    link.addEventListener('blur', () => {
      if (preview === link) dismiss();
    }, { signal });
    if (!isPhoto) continue;
    link.addEventListener('click', event => {
      if (event.detail === 0 || shouldEnablePointerHoverMotion() || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      if (preview === link) dismiss();
      else reveal();
    }, { signal });
  }

  document.addEventListener('pointerdown', event => {
    if (preview && !preview.contains(event.target as Node)) dismiss();
    if (!stage.contains(event.target as Node)) spread(false);
  }, { signal });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      carnage.stop();
      spread(false);
      dismiss();
    }
  }, { signal });
  window.addEventListener('scroll', schedule, { passive: true, signal });
  function fitContents() {
    const height = panel.querySelector<HTMLElement>('.contents-nav__inner')?.offsetHeight ?? 0;
    wrapper.style.setProperty('--bio-contents-height', `${height}px`);
    // Leave at least a fifth of the screen for each corner, or deal to the right.
    stage.toggleAttribute('data-left-space', height <= innerHeight * 0.6);
    schedule();
  }
  window.addEventListener('resize', fitContents, { signal });
  const observer = new ResizeObserver(fitContents);
  observer.observe(wrapper);
  wrapper.querySelectorAll('.contents-nav__inner').forEach(inner => observer.observe(inner));
  document.addEventListener('astro:before-swap', () => {
    controller.abort();
    clearTimeout(hoverTimer);
    observer.disconnect();
    cancelAnimationFrame(frame);
  }, { once: true });

  schedule();
  return (selected: HTMLElement) => {
    if (selected === panel) return;
    panel = selected;
    carnage.stop();
    cues = readPhotoGroups(panel);
    show();
    dismiss();
  };
}
