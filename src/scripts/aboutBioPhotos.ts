import { shouldEnablePointerHoverMotion } from '../utils/viewport-capabilities';
import { revealStagger } from '../utils/motion';

type BioPhoto = { src: string; caption?: string };

function readPhotoGroups(panel: HTMLElement) {
  const groups: { marker: HTMLElement; photos: BioPhoto[] }[] = [];
  for (const marker of panel.querySelectorAll<HTMLElement>('[data-bio-photo]')) {
    const photo = { src: marker.dataset.bioPhoto!, caption: marker.dataset.caption };
    const previous = groups.at(-1);
    if (previous && marker.previousElementSibling?.hasAttribute('data-bio-photo')) {
      previous.photos.push(photo);
    } else {
      groups.push({ marker, photos: [photo] });
    }
  }
  return groups;
}

function createGroup(photos: BioPhoto[]) {
  const group = document.createElement('div');
  group.className = 'photo-group';
  group.setAttribute('aria-hidden', 'true');
  const count = photos.length;
  const stagger = revealStagger(count);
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

/** The active passage owns the photos until a word preview takes priority. */
export function initBioPhotos(stage: HTMLElement, initialPanel: HTMLElement) {
  const controller = new AbortController();
  const { signal } = controller;
  const wrapper = stage.parentElement!;
  const toggle = stage.querySelector('button')!;
  const cards = new Map<string, HTMLTemplateElement>();
  for (const template of stage.querySelectorAll<HTMLTemplateElement>('template[data-link]')) {
    cards.set(new URL(template.dataset.link!, document.baseURI).href, template);
  }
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

  async function prepare(photos: BioPhoto[]) {
    const card = photos.length === 1 ? cards.get(photos[0].src) : undefined;
    const group = card
      ? card.content.firstElementChild!.cloneNode(true) as HTMLElement
      : createGroup(photos);
    group.classList.toggle('preview', !!preview);
    stage.append(group);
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

  async function show(photos: BioPhoto[] = []) {
    // A photo can have different captions in different passages.
    const key = photos.length ? JSON.stringify(photos) : '';
    if (requested === key) return;
    requested = key;
    if (key && !cache.has(key)) cache.set(key, prepare(photos));
    const next = key ? await cache.get(key) : undefined;
    // A newer scroll position or pointer target can supersede a pending load.
    if (signal.aborted || requested !== key || current === next) return;
    current?.classList.remove('current');
    current = next;
    current?.classList.add('current');
    stage.toggleAttribute('data-visible', !!current);
    if (!preview) delete stage.dataset.float;
    toggle.hidden = !next || next.children.length < 2;
    spread(false);
  }

  function update() {
    frame = 0;
    const bounds = panel.getBoundingClientRect();
    if (bounds.top >= innerHeight || bounds.bottom <= 0) {
      preview = null;
      show();
      return;
    }
    const leading = cues[0]?.marker.matches('.bio-prose > :nth-child(1 of :not(h3))');
    if (preview) {
      const rect = preview.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < innerHeight) {
        if (!leading) stage.dataset.float = rect.top < innerHeight / 2 ? 'bottom' : 'top';
        show([{ src: preview.href, caption: preview.dataset.caption }]);
        return;
      }
      preview = null;
    }

    // A leading image opens the bio. Later groups enter as their passage reaches mid-screen.
    let active = leading ? cues[0] : undefined;
    for (const cue of cues) {
      if (cue.marker.getBoundingClientRect().top > innerHeight * 0.52) break;
      active = cue;
    }
    show(active?.photos);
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

  for (const link of wrapper.querySelectorAll<HTMLAnchorElement>('.bio-prose a[href]')) {
    const isPhoto = link.classList.contains('bio-photo-link');
    if (!isPhoto && !cards.has(link.href)) continue;
    function reveal() {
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
      spread(false);
      dismiss();
    }
  }, { signal });
  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', schedule, { signal });
  const observer = new ResizeObserver(schedule);
  observer.observe(wrapper);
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
    cues = readPhotoGroups(panel);
    show();
    dismiss();
  };
}
