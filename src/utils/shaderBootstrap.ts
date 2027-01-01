/** Same predicate as `heroShaderOverlay.ts` — inlined so shader-bootstrap stays import-free. */
function heroShaderTypeNeedsOverlay(shaderType: string | null | undefined): boolean {
  return shaderType === 'waves' || shaderType === 'paper' || shaderType === 'grain';
}

function shaderTypeNeedsBackground(shaderType: string | null | undefined): boolean {
  return Boolean(shaderType && shaderType !== 'none');
}

function shouldLoadShaderMountBundle(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  if (root.getAttribute('data-e-ink') === 'true') return false;
  if (document.querySelector('[data-hero-shader-mount][data-hero-image-effect="halftone-dots"]')) return true;
  if (shaderTypeNeedsBackground(root.getAttribute('data-shader'))) return true;
  if (localStorage.getItem('daily-theme-mode') !== 'true') return false;
  if (!heroShaderTypeNeedsOverlay(root.getAttribute('data-shader'))) return false;
  return Boolean(document.querySelector('[data-hero-shader-mount]'));
}

let listenBound = false;
let shaderMountInit: Promise<void> | null = null;

async function loadShaderMountModules(): Promise<void> {
  if (shaderMountInit) return shaderMountInit;

  shaderMountInit = (async () => {
    // These React roots are mounted outside Astro islands, so Vite needs its
    // Fast Refresh preamble before importing the React components in dev.
    if (import.meta.env.DEV) await import('@vitejs/plugin-react/preamble');
    const {
      initShaderBackgroundMounting,
      initHeroImageShaderMounting,
    } = await import('./shader-mount-entry');
    initShaderBackgroundMounting();
    initHeroImageShaderMounting();
  })();

  return shaderMountInit;
}

export function initShaderMountsWhenNeeded(): void {
  const run = () => {
    if (!shouldLoadShaderMountBundle()) return;
    void loadShaderMountModules();
  };

  run();

  if (listenBound) return;
  listenBound = true;

  document.addEventListener('theme-selected', run);
  document.addEventListener('astro:page-load', run);
  document.addEventListener('storage', run);

  new MutationObserver(run).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-shader', 'data-e-ink', 'data-daily-theme'],
  });
}
