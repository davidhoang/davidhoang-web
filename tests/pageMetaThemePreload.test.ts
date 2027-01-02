import { describe, expect, it } from 'vitest';
import { shouldSkipThemeFontPreloads } from '../src/utils/pageMeta';

describe('shouldSkipThemeFontPreloads', () => {
  it('skips on homepage and explicit image-led posts', () => {
    expect(shouldSkipThemeFontPreloads('/')).toBe(true);
    expect(shouldSkipThemeFontPreloads('/writing/optimizing-for-agents', true)).toBe(true);
  });

  it('keeps preloads on text-led hubs', () => {
    expect(shouldSkipThemeFontPreloads('/writing')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/uses')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/writing/tag/design')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/writing/optimizing-for-agents')).toBe(false);
  });

  it.each([
    '/about', '/featured', '/newsletter', '/notes', '/notes/ai-interface-systems',
    '/projects', '/work', '/works', '/works/webflow-head-of-design',
  ])('keeps font preloads for the illustrated hero on %s', (path) => {
    expect(shouldSkipThemeFontPreloads(path)).toBe(false);
  });

  it('skips preloads on full-viewport interactive routes', () => {
    expect(shouldSkipThemeFontPreloads('/career-odyssey')).toBe(true);
    expect(shouldSkipThemeFontPreloads('/career-odyssey/')).toBe(true);
  });

  it('keeps preloads on other text-led routes', () => {
    expect(shouldSkipThemeFontPreloads('/404')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/experiments/greco-diorama')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/notes/mvc-is-decoupling')).toBe(false);
  });
});
