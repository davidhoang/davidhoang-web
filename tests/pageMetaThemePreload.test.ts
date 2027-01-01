import { describe, expect, it } from 'vitest';
import { shouldSkipThemeFontPreloads } from '../src/utils/pageMeta';

describe('shouldSkipThemeFontPreloads', () => {
  it('skips on homepage and explicit image-led posts', () => {
    expect(shouldSkipThemeFontPreloads('/')).toBe(true);
    expect(shouldSkipThemeFontPreloads('/about', true)).toBe(true);
  });

  it('keeps preloads on text-led hubs', () => {
    expect(shouldSkipThemeFontPreloads('/writing')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/uses')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/writing/tag/design')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/writing/optimizing-for-agents')).toBe(false);
  });

  it('skips on image PageHeader hub routes', () => {
    expect(shouldSkipThemeFontPreloads('/notes')).toBe(true);
    expect(shouldSkipThemeFontPreloads('/newsletter')).toBe(true);
    expect(shouldSkipThemeFontPreloads('/featured')).toBe(true);
    expect(shouldSkipThemeFontPreloads('/works/odyssey')).toBe(true);
  });

  it('skips preloads on full-viewport interactive routes', () => {
    expect(shouldSkipThemeFontPreloads('/career-odyssey')).toBe(true);
  });

  it('keeps preloads on text-led routes outside the image hub allowlist', () => {
    expect(shouldSkipThemeFontPreloads('/404')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/experiments/greco-diorama')).toBe(false);
    expect(shouldSkipThemeFontPreloads('/notes/mvc-is-decoupling')).toBe(false);
  });
});