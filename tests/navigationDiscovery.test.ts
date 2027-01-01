import { describe, expect, it } from 'vitest';
import { projects, retiredProjects, siteProjects } from '../src/data/projects';
import {
  commandPalettePages,
  discoverableStaticPages,
  footerSections,
  mobileSecondaryNavItems,
  navItems,
} from '../src/data/navigation';

const secondaryPaths = ['/works', '/thesis', '/design-resources', '/blogroll', '/bookshelf'];
const profilePaths = ['/about', '/now', '/cv', '/career-odyssey'];

/** Reachable from Projects instead of their own nav/footer entries. */
const hubbedPaths = ['/prototypes', '/daily-themes'];

describe('primary navigation', () => {
  it('keeps the primary destinations in reading order', () => {
    expect(navItems).toEqual([
      { path: '/about', label: 'About' },
      { path: '/projects', label: 'Projects' },
      { path: '/writing', label: 'Writing' },
      { path: '/featured', label: 'Featured' },
      { path: '/newsletter', label: 'Subscribe' },
    ]);
  });
});

describe('secondary page discovery', () => {
  it('exposes Projects in the primary nav and command palette', () => {
    expect(navItems).toContainEqual({ path: '/projects', label: 'Projects' });
    expect(commandPalettePages.some((page) => page.path === '/projects')).toBe(true);
  });

  it('groups the footer by what visitors want to explore', () => {
    expect(footerSections.map((section) => section.title)).toEqual([
      'Work', 'Writing', 'Resources', 'Elsewhere',
    ]);
    const groupsFor = (href: string) => footerSections
      .filter((section) => section.links.some((link) => link.href === href))
      .map((section) => section.title);

    expect(groupsFor('/projects')).toEqual(['Work']);
    expect(groupsFor('/notes')).toEqual(['Writing']);
    expect(groupsFor('/blogroll')).toEqual(['Resources']);
  });

  it.each(profilePaths)('keeps %s in the menu and search, outside the footer', (path) => {
    const menu = [...navItems, ...mobileSecondaryNavItems];
    expect(menu.some((page) => page.path === path)).toBe(true);
    expect(commandPalettePages.some((page) => page.path === path)).toBe(true);
    expect(footerSections.some((section) => section.links.some((link) => link.href === path))).toBe(false);
  });

  it.each(secondaryPaths)('exposes %s in every human discovery surface', (path) => {
    expect(commandPalettePages.some((page) => page.path === path)).toBe(true);
    expect(mobileSecondaryNavItems.some((page) => page.path === path)).toBe(true);
    expect(footerSections.some((section) => section.links.some((link) => link.href === path))).toBe(
      true,
    );
  });

  it.each([...secondaryPaths, ...profilePaths])('keeps %s in the machine-readable index', (path) => {
    expect(discoverableStaticPages.some((page) => page.path === path)).toBe(true);
  });

  it.each(hubbedPaths)('reaches %s through Projects and ⌘K', (path) => {
    expect(siteProjects.some((project) => project.href === path)).toBe(true);
    expect(commandPalettePages.some((page) => page.path === path)).toBe(true);
  });

  it('gives every project a unique, linkable anchor', () => {
    const ids = [...projects, ...siteProjects, ...retiredProjects].map((project) => project.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });
});
