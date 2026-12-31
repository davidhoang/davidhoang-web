import { setArcadeOpen } from '../utils/pageActivity';

const CODE = [
  'arrowup', 'arrowup', 'arrowdown', 'arrowdown',
  'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a',
];

const GAME_URL = '/games/super-c';

// Use the player's own slider so the TV dial and the in-game mute/volume controls agree.
function connectVolume(frame: HTMLIFrameElement, dial: HTMLInputElement) {
  const slider = frame.contentDocument?.querySelector<HTMLInputElement>('[data-range="volume"]');
  if (!slider) return;

  const syncDial = () => {
    dial.valueAsNumber = Math.round(slider.valueAsNumber * 100);
    dial.parentElement!.style.setProperty('--volume', dial.value);
  };
  const adjustVolume = () => {
    slider.valueAsNumber = dial.valueAsNumber / 100;
    slider.dispatchEvent(new Event('change'));
    syncDial();
  };

  const observer = new MutationObserver(syncDial);
  observer.observe(slider, { attributes: true, attributeFilter: ['aria-valuenow'] });
  dial.disabled = false;
  syncDial();
  dial.addEventListener('input', adjustVolume);
  return () => {
    dial.disabled = true;
    dial.removeEventListener('input', adjustVolume);
    observer.disconnect();
  };
}

function initKonamiArcade(dialog: HTMLDialogElement): () => void {
  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-arcade-close]')!;
  const frame = dialog.querySelector<HTMLIFrameElement>('[data-arcade-frame]')!;
  const status = dialog.querySelector<HTMLElement>('[data-arcade-status]')!;
  const volume = dialog.querySelector<HTMLInputElement>('[data-arcade-volume]')!;
  const abort = new AbortController();
  const { signal } = abort;
  const recent: string[] = [];
  let returnFocus: HTMLElement | null = null;
  let disconnectVolume: (() => void) | undefined;

  function closeGame() {
    disconnectVolume?.();
    disconnectVolume = undefined;
    frame.removeAttribute('src');
    setArcadeOpen(false);
    status.textContent = '';
    recent.length = 0;
  }

  function openGame() {
    if (dialog.open) return;
    const active = document.activeElement;
    returnFocus = active instanceof HTMLElement ? active : null;
    dialog.showModal();
    setArcadeOpen(true);
    status.textContent = 'Loading game…';
    frame.src = GAME_URL;
    frame.focus();
  }

  document.addEventListener('keydown', (event) => {
    if (dialog.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
    const target = event.target;
    if (target instanceof Element && target.closest('input, textarea, select, [contenteditable], [role="textbox"]')) {
      recent.length = 0;
      return;
    }

    recent.push(event.key.toLowerCase());
    if (recent.length > CODE.length) recent.shift();
    if (recent.length === CODE.length && CODE.every((key, index) => recent[index] === key)) {
      recent.length = 0;
      openGame();
    }
  }, { signal });

  closeButton.addEventListener('click', () => dialog.close(), { signal });
  volume.addEventListener('pointerup', () => {
    frame.contentDocument?.getElementById('game')?.focus({ preventScroll: true });
  }, { signal });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  }, { signal });
  dialog.addEventListener('close', () => {
    const target = returnFocus;
    returnFocus = null;
    closeGame();
    if (target?.isConnected) target.focus({ preventScroll: true });
  }, { signal });
  // Chrome can return focus to about:blank after Escape if the opener was the body.
  frame.addEventListener('load', () => {
    if (!dialog.open && document.activeElement === frame) frame.blur();
  }, { signal });
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow || !dialog.open) return;
    if (event.data === 'super-c-arcade-close') dialog.close();
    if (event.data === 'super-c-arcade-start') {
      status.textContent = '';
      disconnectVolume = connectVolume(frame, volume);
    }
  }, { signal });

  return () => {
    abort.abort();
    closeGame();
    if (dialog.open) dialog.close();
  };
}

let currentDialog: HTMLDialogElement | null = null;
let cleanup: (() => void) | null = null;

function mountArcade() {
  const dialog = document.querySelector<HTMLDialogElement>('[data-konami-arcade]');
  if (dialog === currentDialog) return;
  cleanup?.();
  currentDialog = dialog;
  cleanup = dialog ? initKonamiArcade(dialog) : null;
}

mountArcade();
document.addEventListener('astro:after-swap', mountArcade);
document.addEventListener('astro:page-load', mountArcade);
document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = null;
  currentDialog = null;
});
