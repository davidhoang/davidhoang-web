/**
 * Thin site-wide bootstrap for search (⌘K, phone menu, empty nav click,
 * 404 hint). Loads the full palette module on first use so the ~12 KiB
 * handler is not on every page's critical path.
 */

import { BREAKPOINT_NAV_BAR_MAX } from '../utils/breakpoints';
import type { SearchTrigger } from '../utils/agentExperienceMetrics';

declare global {
  interface Window {
    __cmdPaletteOpen?: (trigger: SearchTrigger) => void;
    __cmdPaletteClose?: () => void;
    __cmdPaletteListenerBound?: boolean;
    /** Captured synchronously before lazy-loading the palette module. */
    __cmdPaletteOpener?: Element | null;
  }
}

let paletteInitPromise: Promise<void> | null = null;
let paletteLoaded = false;
let bootstrapCleanup: (() => void) | null = null;

function loadCommandPaletteModule(): Promise<void> {
  if (!paletteInitPromise) {
    paletteInitPromise = import('./command-palette').then(({ initCommandPalette }) => {
      initCommandPalette();
      paletteLoaded = true;
      bootstrapCleanup?.();
      bootstrapCleanup = null;
    }).catch(error => {
      paletteInitPromise = null;
      throw error;
    });
  }
  return paletteInitPromise;
}

async function openPalette(trigger: SearchTrigger, opener?: Element | null): Promise<void> {
  window.__cmdPaletteOpener = opener ?? document.activeElement;
  await loadCommandPaletteModule();
  if (opener?.closest('#mobileMenu') && (!opener.isConnected || opener.closest('[inert]'))) {
    delete window.__cmdPaletteOpener;
    return;
  }
  window.__cmdPaletteOpen?.(trigger);
}

function bindBootstrapListeners(): () => void {
  const nav = document.querySelector<HTMLElement>('.site-nav');
  const desktopNav = document.querySelector<HTMLElement>('.desktop-nav');
  if (!nav || !desktopNav) return () => {};

  // iOS needs the input to take focus during the actual Search tap. Prepare
  // the handler when the phone menu opens, keeping the index lazy until use.
  const menuButton = nav.querySelector('#menuButton');
  const prepareSearch = () => { void loadCommandPaletteModule().catch(() => {}); };

  const onGlobalKeydown = (e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.key !== 'k') return;
    e.preventDefault();
    if (nav.classList.contains('cmd-palette-active')) {
      window.__cmdPaletteClose?.();
    } else {
      void openPalette('keyboard', document.activeElement);
    }
  };

  const onDocumentClick = (e: MouseEvent) => {
    const openTrigger = (e.target as HTMLElement).closest('[data-open-command-palette]');
    if (openTrigger && !nav.classList.contains('cmd-palette-active')) {
      e.preventDefault();
      void openPalette('click', openTrigger);
    }
  };

  const onNavClick = (e: MouseEvent) => {
    if (nav.classList.contains('cmd-palette-active')) return;
    if (window.innerWidth <= BREAKPOINT_NAV_BAR_MAX) return;
    const target = e.target as HTMLElement;
    if (target.closest('a') || target.closest('button')) return;
    void openPalette('click', document.activeElement);
  };

  const onDesktopNavClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('a')) return;
    e.preventDefault();
    void openPalette('click', document.activeElement);
  };

  document.addEventListener('keydown', onGlobalKeydown);
  menuButton?.addEventListener('click', prepareSearch);
  document.addEventListener('click', onDocumentClick);
  nav.addEventListener('click', onNavClick);
  desktopNav.addEventListener('click', onDesktopNavClick);

  return () => {
    document.removeEventListener('keydown', onGlobalKeydown);
    menuButton?.removeEventListener('click', prepareSearch);
    document.removeEventListener('click', onDocumentClick);
    nav.removeEventListener('click', onNavClick);
    desktopNav.removeEventListener('click', onDesktopNavClick);
  };
}

export function initCommandPaletteBootstrap(): void {
  if (paletteLoaded) {
    void loadCommandPaletteModule();
    return;
  }
  bootstrapCleanup?.();
  bootstrapCleanup = bindBootstrapListeners();
}
