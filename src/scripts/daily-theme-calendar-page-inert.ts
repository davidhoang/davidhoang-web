import {
  modalChromeExclusions,
  popPageBackgroundInert,
  pushPageBackgroundInert,
} from '../utils/pageInertLock';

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
  pushPageBackgroundInert(...modalChromeExclusions(...dailyThemeChromeRoots(calendar)));
}

export function releasePageForThemeCalendar(): void {
  popPageBackgroundInert();
}

declare global {
  interface Window {
    __dhDailyThemePageInert?: {
      lock: (calendar: HTMLElement) => void;
      release: () => void;
    };
    __dhDailyThemePageInertPending?: HTMLElement;
  }
}

export function registerDailyThemePageInertBridge(): void {
  if (window.__dhDailyThemePageInert) return;
  window.__dhDailyThemePageInert = {
    lock: lockPageForThemeCalendar,
    release: releasePageForThemeCalendar,
  };

  const pending = window.__dhDailyThemePageInertPending;
  if (pending instanceof HTMLElement) {
    delete window.__dhDailyThemePageInertPending;
    lockPageForThemeCalendar(pending);
  }
}

registerDailyThemePageInertBridge();