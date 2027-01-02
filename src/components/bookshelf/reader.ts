import { navigate } from 'astro:transitions/client';
import { springValue, type MotionValue } from 'motion';

// Use volume as a proxy for mass. Critical damping keeps the return heavy
// without bouncing, and retains velocity when the pointer changes direction.
function bookSpring(link: HTMLElement, stiffness: number) {
  const mass = .7 + Number(link.dataset.litres) * .75;
  return { mass, stiffness, damping: 2 * Math.sqrt(mass * stiffness) };
}

class BookShelf extends HTMLElement {
  private events = new AbortController();

  disconnectedCallback() {
    this.events.abort();
  }

  connectedCallback() {
    this.events = new AbortController();
    const { signal } = this.events;
    const dialog = this.querySelector('dialog')!;
    const detail = dialog.querySelector<HTMLElement>('.book-detail')!;
    const links = [...this.querySelectorAll<HTMLAnchorElement>('[data-book]')];
    const modes = this.querySelectorAll<HTMLButtonElement>('[data-mode]');
    const picker = this.querySelector<HTMLElement>('.shelf-picker')!;
    const shelves = this.querySelectorAll<HTMLElement>('.shelf');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let stopTurn: (() => void) | undefined;
    let current = -1;

    function releaseCover() {
      stopTurn?.();
      stopTurn = undefined;
    }
    signal.addEventListener('abort', releaseCover);

    function selectShelf(index: number) {
      shelves.forEach((shelf, i) => {
        shelf.toggleAttribute('data-active', i === index);
        picker.children[i].setAttribute('aria-pressed', String(i === index));
      });
    }

    this.querySelector<HTMLElement>('.shelf-controls')!.hidden = false;
    picker.hidden = false;
    picker.querySelectorAll('button').forEach((button, i) => {
      button.addEventListener('click', () => selectShelf(i), { signal });
    });
    modes.forEach(button => {
      button.addEventListener('click', () => {
        this.dataset.view = button.dataset.mode;
        modes.forEach(mode => mode.setAttribute('aria-pressed', String(mode === button)));
      }, { signal });
    });

    function show(index: number) {
      if (index === -1) {
        dialog.close();
        return;
      }
      releaseCover();
      const link = links[index];
      current = index;
      const template = link.parentElement!.querySelector('template')!;
      const active = document.activeElement;
      const refocusBookCopy =
        active instanceof Node && detail.contains(active);
      detail.replaceChildren(template.content.cloneNode(true));
      detail.querySelector('.book-edge')!.append(link.querySelector('.binding')!.cloneNode(true));
      dialog.querySelector('.book-position')!.textContent = `${index + 1} / ${links.length}`;
      if (!reduced.matches) stopTurn = enableTurn(detail.querySelector<HTMLElement>('.book-stage')!, link);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      if (refocusBookCopy) {
        const cta = detail.querySelector<HTMLElement>('.primary-cta');
        cta?.focus({ preventScroll: true });
        cta?.scrollIntoView({ block: 'nearest' });
      }
    }

    function open(index: number) {
      // Keep one history entry while paging through the collection.
      const hash = '#' + links[index].dataset.book;
      if (dialog.open) history.replaceState(history.state, '', hash);
      else void navigate(hash, { state: { fromShelf: true } });
      show(index);
    }

    links.forEach((link, i) => {
      const shelf = link.closest('.shelf')!;
      const label = shelf.querySelector<HTMLElement>('.book-label')!;
      const identify = () => { label.textContent = link.querySelector('.index-title')!.textContent; };
      link.addEventListener('focus', identify, { signal });
      let pull: MotionValue<number> | undefined;
      link.addEventListener('pointerenter', event => {
        identify();
        if (this.dataset.view !== 'stacks' || reduced.matches || event.pointerType !== 'mouse' ||
            document.documentElement.dataset.hoverMotion !== 'true') return;
        if (!pull) {
          pull = springValue<number>(0, bookSpring(link, 300));
          pull.on('change', value => link.style.setProperty('--pull', String(value)));
          signal.addEventListener('abort', () => pull?.destroy());
        }
        pull.set(1);
      }, { signal });
      link.addEventListener('pointerleave', () => {
        pull?.set(0);
        const focused = shelf.querySelector('.book-link:focus-visible .index-title');
        if (focused) label.textContent = focused.textContent;
      }, { signal });
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open(i);
      }, { signal });
    });
    this.querySelector('[data-random]')!.addEventListener('click', () => {
      const choices = links.filter((_, index) => index !== current);
      const pick = choices[Math.floor(Math.random() * choices.length)];
      open(links.indexOf(pick));
    }, { signal });

    const step = (delta: number) => open((current + delta + links.length) % links.length);
    dialog.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(button => {
      button.addEventListener('click', () => step(Number(button.dataset.step)), { signal });
    });
    dialog.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        step(-1);
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        step(1);
      }
    }, { signal });
    dialog.querySelector('[data-close]')!.addEventListener('click', () => dialog.close(), { signal });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    }, { signal });
    dialog.addEventListener('close', () => {
      releaseCover();
      if (location.hash !== '#' + links[current]?.dataset.book) return;
      if (history.state?.fromShelf) history.back();
      else history.replaceState(history.state, '', location.pathname + location.search);
    }, { signal });

    const syncLocation = () => {
      const index = links.findIndex(link => link.dataset.book === location.hash.slice(1));
      if (index >= 0 && !dialog.open) {
        selectShelf([...shelves].findIndex(shelf => shelf.contains(links[index])));
      }
      show(index);
    };
    window.addEventListener('hashchange', syncLocation, { signal });
    syncLocation();
  }
}

function enableTurn(stage: HTMLElement, link: HTMLElement) {
  const spring = bookSpring(link, 510);
  const turn = springValue<number>(0, spring);
  const pitch = springValue<number>(0, spring);
  turn.on('change', value => stage.style.setProperty('--turn', `${value}deg`));
  pitch.on('change', value => stage.style.setProperty('--pitch', `${value}deg`));
  let startX = 0;
  let startY = 0;
  let startTurn = 0;
  let startPitch = 0;
  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    stage.setPointerCapture(event.pointerId);
    startX = event.clientX;
    startY = event.clientY;
    startTurn = turn.get();
    startPitch = pitch.get();
  });
  stage.addEventListener('pointermove', event => {
    const dragging = stage.hasPointerCapture(event.pointerId);
    if (!dragging && (event.pointerType !== 'mouse' || document.documentElement.dataset.hoverMotion !== 'true')) return;
    const box = stage.getBoundingClientRect();
    const x = (event.clientX - (dragging ? startX : box.left + box.width / 2)) / box.width;
    const y = (event.clientY - (dragging ? startY : box.top + box.height / 2)) / box.height;
    // Resistance builds near the limits so a long drag cannot flip the cover.
    const yaw = dragging ? startTurn + x * 118 : x * 23;
    const limit = yaw < 0 ? 88 : 62;
    turn.set(limit * Math.tanh(yaw / limit));
    pitch.set(16 * Math.tanh((dragging ? startPitch - y * 45 : -y * 12) / 16));
  });
  function reset() {
    turn.set(0);
    pitch.set(0);
  }
  stage.addEventListener('lostpointercapture', reset);
  stage.addEventListener('pointerleave', reset);
  return () => {
    turn.destroy();
    pitch.destroy();
  };
}

customElements.define('book-shelf', BookShelf);
