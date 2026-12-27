import {
  applyPageInertLock,
  capturePageInertLock,
  modalChromeExclusions,
  releasePageInertLock,
  type PageInertLock,
} from '../utils/pageInertLock';

let pageInertLock: PageInertLock = [];

function dailyThemeChromeRoots(calendar: HTMLElement): HTMLElement[] {
  const toggle = calendar.closest<HTMLElement>('.daily-theme-toggle');
  if (!toggle) return [calendar];
  const roots = [calendar, toggle];
  const parent = toggle.parentElement;
  if (parent instanceof HTMLElement && parent !== document.body) {
    roots.push(parent);
  }
  return roots;
}

export function lockPageForThemeCalendar(calendar: HTMLElement): void {
  pageInertLock = capturePageInertLock(
    ...modalChromeExclusions(...dailyThemeChromeRoots(calendar)),
  );
  applyPageInertLock(pageInertLock);
}

export function releasePageForThemeCalendar(): void {
  releasePageInertLock(pageInertLock);
  pageInertLock = [];
}

declare global {
  interface Window {
    __dhDailyThemePageInert?: {
      lock: (calendar: HTMLElement) => void;
      release: () => void;
    };
  }
}

export function registerDailyThemePageInertBridge(): void {
  if (window.__dhDailyThemePageInert) return;
  window.__dhDailyThemePageInert = {
    lock: lockPageForThemeCalendar,
    release: releasePageForThemeCalendar,
  };
}

registerDailyThemePageInertBridge();