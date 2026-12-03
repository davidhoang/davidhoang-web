import { describe, expect, it, vi } from 'vitest';
import { createCoverLoadRegistry } from '../src/utils/coverLoadRegistry';

describe('createCoverLoadRegistry', () => {
  it('marks a URL loaded once and shares that state with every consumer', () => {
    const registry = createCoverLoadRegistry();
    const cover = 'https://substackcdn.com/image/fetch/w_600/example.jpeg';

    expect(registry.isLoaded(cover)).toBe(false);
    registry.markLoaded(cover);
    expect(registry.isLoaded(cover)).toBe(true);

    const lateCopyWouldShow = registry.isLoaded(cover);
    expect(lateCopyWouldShow).toBe(true);
  });

  it('notifies subscribers when a new URL is marked loaded', () => {
    const registry = createCoverLoadRegistry();
    const listener = vi.fn();
    const coverA = 'https://example.test/a.webp';
    const coverB = 'https://example.test/b.webp';

    const unsubscribe = registry.subscribe(listener);

    registry.markLoaded(coverA);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(registry.isLoaded(coverA)).toBe(true);

    registry.markLoaded(coverA);
    expect(listener).toHaveBeenCalledTimes(1);

    registry.markLoaded(coverB);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    registry.markLoaded('https://example.test/c.webp');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});