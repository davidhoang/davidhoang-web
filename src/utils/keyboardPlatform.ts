/**
 * Platform detection for keyboard shortcut labels (command palette, 404 hint).
 * Client-only; safe defaults when `navigator` is unavailable.
 */

export function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;

  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const uaDataPlatform = nav.userAgentData?.platform;
  if (uaDataPlatform && /mac|iphone|ipad|ipod|ios/i.test(uaDataPlatform)) return true;

  return /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
}

/** Visible modifier key for the command palette (⌘ on Apple, Ctrl elsewhere). */
export function modifierKeyLabel(): string {
  return isApplePlatform() ? '⌘' : 'Ctrl';
}

/** Fills `[data-modifier-key]` with the platform-appropriate modifier label. */
export function applyModifierKeyLabels(root: ParentNode = document): void {
  const label = modifierKeyLabel();
  root.querySelectorAll<HTMLElement>('[data-modifier-key]').forEach((el) => {
    el.textContent = label;
  });
}