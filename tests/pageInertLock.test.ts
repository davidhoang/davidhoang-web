import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const pageInertLock = readFileSync(join(process.cwd(), 'src/utils/pageInertLock.ts'), 'utf-8');
const commandPalette = readFileSync(join(process.cwd(), 'src/scripts/command-palette.ts'), 'utf-8');
const mobileMenu = readFileSync(join(process.cwd(), 'src/scripts/nav-mobile-menu.ts'), 'utf-8');
const photosPage = readFileSync(join(process.cwd(), 'src/pages/photos/index.astro'), 'utf-8');

describe('modal surfaces (PCD-276)', () => {
  it('exposes dialog + page inert helpers', () => {
    expect(pageInertLock).toMatch(/setModalDialogSurface/);
    expect(pageInertLock).toMatch(/aria-modal/);
    expect(pageInertLock).toMatch(/capturePageInertLock/);
    expect(pageInertLock).toMatch(/modalChromeExclusions/);
    expect(pageInertLock).toMatch(/pushPageBackgroundInert/);
    expect(pageInertLock).toMatch(/popPageBackgroundInert/);
    expect(pageInertLock).toMatch(/getPageBackgroundInertDepth/);
  });

  it('wires command palette dialog semantics, background inert, and route teardown', () => {
    expect(commandPalette).toMatch(/setModalDialogSurface\(dropdown!/);
    expect(commandPalette).toMatch(/labelledBy: 'cmdPaletteInput'/);
    expect(commandPalette).toMatch(/modalChromeExclusions/);
    expect(commandPalette).toMatch(/pushPageBackgroundInert/);
    expect(commandPalette).toMatch(/clearModalDialogSurface/);
    expect(commandPalette).toMatch(/astro:before-swap/);
    expect(commandPalette).toMatch(/pickFocusRestoreTarget/);
    expect(commandPalette).toMatch(/consumeBootstrapOpener/);
  });

  it('wires mobile menu dialog semantics and background inert', () => {
    expect(mobileMenu).toMatch(/setModalDialogSurface\(mobileMenu\)/);
    expect(mobileMenu).toMatch(/modalChromeExclusions/);
    expect(mobileMenu).toMatch(/pushPageBackgroundInert/);
    expect(mobileMenu).toMatch(/clearModalDialogSurface\(mobileMenu\)/);
    expect(mobileMenu).toMatch(/astro:before-swap/);
    expect(mobileMenu).toMatch(/focusInitialMenuLink/);
  });

  it('wires photo viewer dialog inert lock and Tab focus wrap', () => {
    expect(photosPage).toMatch(/viewerLockedBackground/);
    expect(photosPage).toMatch(/getPageBackgroundInertDepth/);
    expect(photosPage).toMatch(/pushPageBackgroundInert/);
    expect(photosPage).toMatch(/modalChromeExclusions/);
    expect(photosPage).toMatch(/trapPhotoViewerFocus/);
    expect(photosPage).toMatch(/keepPhotoViewerFocus/);
    expect(photosPage).toMatch(/dismissOpenCommandPalette/);
    expect(photosPage).toMatch(/astro:before-swap/);
  });
});