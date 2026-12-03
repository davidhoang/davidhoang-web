/** Shared lazy-cover URLs for tiled infinite-grid copies (same src, many DOM nodes). */
export type CoverLoadRegistry = {
  isLoaded: (url: string) => boolean;
  markLoaded: (url: string) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createCoverLoadRegistry(): CoverLoadRegistry {
  const loaded = new Set<string>();
  const listeners = new Set<() => void>();

  return {
    isLoaded: (url) => loaded.has(url),
    markLoaded: (url) => {
      if (loaded.has(url)) return;
      loaded.add(url);
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}