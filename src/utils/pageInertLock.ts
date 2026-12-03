/** Snapshot of `inert` on body children before a modal locks the page behind it. */
export type PageInertLock = Array<{ element: HTMLElement; wasInert: boolean }>;

const NON_INERTABLE_TAGS = new Set(['SCRIPT', 'STYLE', 'LINK']);

/** Body direct children to mark inert while a modal is open (nav / dialog roots stay interactive). */
/** Include banner wrapper so modal inert does not trap focus inside header (PCD-276). */
export function modalChromeExclusions(...roots: HTMLElement[]): HTMLElement[] {
  const excluded = new Set(roots);
  for (const root of roots) {
    const nav = root.classList.contains('site-nav')
      ? root
      : root.querySelector<HTMLElement>('.site-nav');
    const header = (nav ?? root).closest<HTMLElement>('.site-header');
    if (header) excluded.add(header);
    if (nav) excluded.add(nav);
  }
  return [...excluded];
}

export function capturePageInertLock(...exclude: HTMLElement[]): PageInertLock {
  const excludeSet = new Set(exclude);
  return Array.from(document.body.children)
    .filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement
        && !excludeSet.has(element)
        && !NON_INERTABLE_TAGS.has(element.tagName),
    )
    .map((element) => ({ element, wasInert: element.inert }));
}

export function applyPageInertLock(lock: PageInertLock): void {
  lock.forEach(({ element }) => {
    element.inert = true;
  });
}

export function releasePageInertLock(lock: PageInertLock): void {
  lock.forEach(({ element, wasInert }) => {
    element.inert = wasInert;
  });
}

export function setModalDialogSurface(
  surface: HTMLElement,
  { label, labelledBy }: { label?: string; labelledBy?: string } = {},
): void {
  surface.setAttribute('role', 'dialog');
  surface.setAttribute('aria-modal', 'true');
  if (labelledBy) {
    surface.setAttribute('aria-labelledby', labelledBy);
    surface.removeAttribute('aria-label');
  } else if (label) {
    surface.setAttribute('aria-label', label);
    surface.removeAttribute('aria-labelledby');
  }
}

export function clearModalDialogSurface(surface: HTMLElement): void {
  surface.removeAttribute('role');
  surface.removeAttribute('aria-modal');
  surface.removeAttribute('aria-labelledby');
  // Leave static aria-label on markup when present.
}