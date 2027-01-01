/**
 * Mount HeroImageShader only when a daily theme applies hero overlay shaders.
 * Avoids hydrating the island on PageHeader pages that only need the SSR image.
 */
import { afterLcpOrTimeout } from './deferUntilAfterLcp';
import { heroShaderTypeNeedsOverlay } from './heroShaderOverlay';
import { isLowDataMode, subscribeLowDataMode } from './lowData';
import { isPageActive, subscribePageActivity } from './pageActivity';

const MOUNTED_ATTR = 'data-hero-shader-root';

export function shouldMountHeroImageShader(): boolean {
  if (typeof document === 'undefined' || isLowDataMode()) return false;
  const root = document.documentElement;
  if (root.getAttribute('data-e-ink') === 'true') return false;
  if (document.querySelector('[data-hero-shader-mount][data-hero-image-effect="halftone-dots"]')) return true;
  return localStorage.getItem('daily-theme-mode') === 'true'
    && heroShaderTypeNeedsOverlay(root.getAttribute('data-shader'));
}

function hostHasMount(host: Element): boolean {
  return Boolean(host.querySelector(`[${MOUNTED_ATTR}]`));
}

let mountScheduled = false;
let mountInFlight: Promise<void> | null = null;

async function mountHeroShadersForPage(): Promise<void> {
  if (!shouldMountHeroImageShader()) return;

  const hosts = document.querySelectorAll<HTMLElement>('[data-hero-shader-mount]');
  const dailyThemeOverlay = localStorage.getItem('daily-theme-mode') === 'true'
    && heroShaderTypeNeedsOverlay(document.documentElement.getAttribute('data-shader'));
  const pending = [...hosts].filter((host) =>
    !hostHasMount(host)
    && (host.getAttribute('data-hero-image-effect') === 'halftone-dots' || dailyThemeOverlay),
  );
  if (pending.length === 0) return;

  const [{ default: React }, { createRoot }, { default: HeroImageShader }] = await Promise.all([
    import('react'),
    import('react-dom/client'),
    import('../components/HeroImageShader'),
  ]);

  if (!shouldMountHeroImageShader()) return;

  for (const host of pending) {
    if (!host.isConnected || hostHasMount(host)) continue;
    if (!shouldMountHeroImageShader()) break;

    const src = host.getAttribute('data-hero-src');
    if (!src) continue;
    const alt = host.getAttribute('data-hero-alt') ?? '';
    const priority = host.hasAttribute('data-hero-priority');
    const effect = host.getAttribute('data-hero-image-effect');

    const mountEl = document.createElement('div');
    mountEl.setAttribute(MOUNTED_ATTR, '');
    host.appendChild(mountEl);
    const root = createRoot(mountEl);
    const overlay = React.createElement(HeroImageShader, {
      src,
      alt,
      priority,
      withStaticHeroImage: true,
      effect: effect === 'halftone-dots' ? effect : undefined,
    });
    let visible = false;
    const sync = () => root.render(visible && isPageActive() && !isLowDataMode() ? overlay : null);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(host);
    const unsubscribe = subscribeLowDataMode(sync);
    const unsubscribeActivity = subscribePageActivity(sync);
    document.addEventListener('astro:before-swap', () => {
      observer.disconnect();
      unsubscribe();
      unsubscribeActivity();
      root.unmount();
    }, { once: true });
  }
}

export async function mountHeroImageShaders(): Promise<void> {
  if (!shouldMountHeroImageShader()) return;
  if (mountInFlight) {
    await mountInFlight;
    return;
  }

  mountInFlight = mountHeroShadersForPage();
  try {
    await mountInFlight;
  } finally {
    mountInFlight = null;
  }
}

export function scheduleHeroImageShaderMount(): void {
  if (!shouldMountHeroImageShader()) return;
  if (mountScheduled || mountInFlight) return;
  mountScheduled = true;

  afterLcpOrTimeout(() => {
    void mountHeroImageShaders().finally(() => {
      mountScheduled = false;
    });
  });
}

export function initHeroImageShaderMounting(): void {
  scheduleHeroImageShaderMount();
  subscribeLowDataMode(scheduleHeroImageShaderMount);

  document.addEventListener('theme-selected', () => {
    scheduleHeroImageShaderMount();
  });
  document.addEventListener('astro:page-load', () => {
    if (!mountInFlight) mountScheduled = false;
    scheduleHeroImageShaderMount();
  });

  const obs = new MutationObserver(() => scheduleHeroImageShaderMount());
  obs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-shader', 'data-e-ink', 'data-daily-theme'],
  });

  window.addEventListener('storage', () => scheduleHeroImageShaderMount());
}
