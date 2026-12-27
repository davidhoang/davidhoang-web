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

let calendarPageLockHeld = false;

export function lockPageForThemeCalendar(calendar: HTMLElement): void {
  if (calendarPageLockHeld) return;
  pushPageBackgroundInert(...modalChromeExclusions(...dailyThemeChromeRoots(calendar)));
  calendarPageLockHeld = true;
}

export function releasePageForThemeCalendar(): void {
  if (!calendarPageLockHeld) return;
  popPageBackgroundInert();
  calendarPageLockHeld = false;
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
    const cal = document.getElementById('theme-calendar');
    if (cal?.classList.contains('open')) {
      lockPageForThemeCalendar(pending);
    }
  }
}

registerDailyThemePageInertBridge();