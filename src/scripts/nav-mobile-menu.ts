import { BREAKPOINT_NAV_BAR_MAX } from '../utils/breakpoints';
import {
  modalChromeExclusions,
  popPageBackgroundInert,
  pushPageBackgroundInert,
  setModalDialogSurface,
  clearModalDialogSurface,
} from '../utils/pageInertLock';

export function initMobileMenu(): (() => void) | undefined {
  const menuButtonEl = document.getElementById('menuButton');
  const mobileMenuEl = document.getElementById('mobileMenu');
  const nav = document.querySelector<HTMLElement>('.site-nav');

  if (!menuButtonEl || !mobileMenuEl) return;

  const menuButton = menuButtonEl;
  const mobileMenu = mobileMenuEl;

  const hamburger = menuButton.querySelector('.hamburger-icon');
  let scrollPosition = 0;
  let isOpen = false;
  let openFrame = 0;
  let menuFocusGeneration = 0;

  function cancelPendingMenuFocus(): void {
    cancelAnimationFrame(openFrame);
    menuFocusGeneration += 1;
  }

  function focusInitialMenuLink(): void {
    const first = mobileMenu.querySelector<HTMLAnchorElement>('.mobile-menu__links a[href]');
    if (!first) return;

    const generation = menuFocusGeneration + 1;
    menuFocusGeneration = generation;

    const shouldMoveFocusToFirstLink = (): boolean => {
      const active = document.activeElement;
      if (active === menuButton || active === null || active === document.body) return true;
      return !mobileMenu.contains(active);
    };

    const attemptFocus = (attemptsLeft: number) => {
      if (generation !== menuFocusGeneration || !isOpen) return;
      if (!shouldMoveFocusToFirstLink()) return;

      first.focus({ preventScroll: true });
      if (document.activeElement === first || attemptsLeft <= 0) return;
      requestAnimationFrame(() => attemptFocus(attemptsLeft - 1));
    };

    openFrame = requestAnimationFrame(() => {
      if (generation !== menuFocusGeneration) return;
      mobileMenu.classList.add('is-open');
      requestAnimationFrame(() => attemptFocus(10));
    });
  }

  function isMobile(): boolean {
    return window.innerWidth <= BREAKPOINT_NAV_BAR_MAX;
  }

  function open(): void {
    if (isOpen || !isMobile()) return;

    cancelPendingMenuFocus();

    scrollPosition = window.scrollY;
    document.documentElement.style.setProperty('--scroll-position', `${scrollPosition}px`);
    document.body.classList.add('mobile-menu-open');
    nav?.classList.add('mobile-menu-active');

    mobileMenu.hidden = false;
    mobileMenu.inert = false;
    mobileMenu.setAttribute('aria-hidden', 'false');
    menuButton.setAttribute('aria-expanded', 'true');
    menuButton.setAttribute('aria-label', 'Close menu');
    hamburger?.classList.add('is-active');

    setModalDialogSurface(mobileMenu);
    pushPageBackgroundInert(
      ...modalChromeExclusions(...(nav ? [nav, mobileMenu] : [mobileMenu])),
    );

    isOpen = true;
    focusInitialMenuLink();
  }

  function close(restoreFocus = true): void {
    if (!isOpen) return;

    cancelPendingMenuFocus();

    mobileMenu.classList.remove('is-open');
    mobileMenu.setAttribute('aria-hidden', 'true');
    mobileMenu.inert = true;
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open mobile menu');
    hamburger?.classList.remove('is-active');
    document.body.classList.remove('mobile-menu-open');
    nav?.classList.remove('mobile-menu-active');

    clearModalDialogSurface(mobileMenu);
    popPageBackgroundInert();
    // CSS visibility owns the exit transition; inert removes its links immediately,
    // including when reduced motion means no transitionend event will fire.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) mobileMenu.hidden = true;

    window.scrollTo(0, scrollPosition);

    if (restoreFocus) {
      menuButton.focus();
    }

    isOpen = false;
  }

  function toggle(): void {
    if (isOpen) {
      close();
    } else {
      open();
    }
  }

  function handleMenuClick(event: MouseEvent): void {
    if (!isMobile()) return;
    event.preventDefault();
    event.stopPropagation();
    if (nav?.classList.contains('cmd-palette-active')) {
      window.__cmdPaletteClose?.();
      return;
    }
    toggle();
  }

  function handleMenuLinkClick(): void {
    close(false);
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (!isOpen) return;
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      close();
    }
    if (event.key === 'Tab') {
      const targets = [menuButton, ...mobileMenu.querySelectorAll<HTMLElement>('a[href], button')];
      const current = targets.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? current - 1 : current + 1;
      event.preventDefault();
      targets[(next + targets.length) % targets.length]?.focus();
    }
  }

  function handleResize(): void {
    if (!isMobile() && isOpen) {
      close(false);
    }
  }

  function handleTransitionEnd(event: TransitionEvent): void {
    if (event.target === mobileMenu && !isOpen) mobileMenu.hidden = true;
  }

  function handleBeforeSwap(): void {
    if (isOpen) {
      close(false);
    }
  }

  menuButton.addEventListener('click', handleMenuClick);
  mobileMenu.addEventListener('dh:open-search', handleMenuLinkClick);
  mobileMenu.addEventListener('transitionend', handleTransitionEnd);
  mobileMenu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', handleMenuLinkClick);
  });
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('resize', handleResize);
  document.addEventListener('astro:before-swap', handleBeforeSwap);

  return () => {
    menuButton.removeEventListener('click', handleMenuClick);
    mobileMenu.removeEventListener('dh:open-search', handleMenuLinkClick);
    mobileMenu.removeEventListener('transitionend', handleTransitionEnd);
    mobileMenu.querySelectorAll('a').forEach(link => {
      link.removeEventListener('click', handleMenuLinkClick);
    });
    document.removeEventListener('keydown', handleKeydown);
    window.removeEventListener('resize', handleResize);
    document.removeEventListener('astro:before-swap', handleBeforeSwap);
    close(false);
  };
}
