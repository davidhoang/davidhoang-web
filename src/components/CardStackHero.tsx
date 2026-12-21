import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import { MotionConfig } from 'motion/react';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import { useSharedInView } from '../hooks/useSharedInView';
import { cards as fallbackCards, resolveLayout } from './hero/types';
import type { Card, HeroLayout, LayoutProps } from './hero/types';
import { createStableCardHoverSetter } from './hero/cardHover';
import { readHeroViewportTier } from './hero/heroViewport';
import { MQ_PHONE_MAX } from '../utils/breakpoints';
import { deriveHeroCardPalette } from './hero/themeCardColors';
import { HeroTitle } from './hero/HeroTitle';
import { HeroDialProvider } from './hero/HeroDialProvider';
// Default + mobile-forced layout stays eager; other layouts lazy-split.
import StackedFanLayout from './hero/layouts/StackedFanLayout';

const EditorialLayout = lazy(() => import('./hero/layouts/EditorialLayout'));
const ScatteredLayout = lazy(() => import('./hero/layouts/ScatteredLayout'));
const RolodexLayout = lazy(() => import('./hero/layouts/RolodexLayout'));
const CinematicLayout = lazy(() => import('./hero/layouts/CinematicLayout'));

const layoutComponents: Record<HeroLayout, React.ComponentType<LayoutProps>> = {
  'stacked-fan': StackedFanLayout,
  'editorial': EditorialLayout,
  'scattered': ScatteredLayout,
  'rolodex': RolodexLayout,
  'cinematic': CinematicLayout,
};

interface CardStackHeroProps {
  aboutThumbnailSrc?: string;
  cards?: Card[];
  preview?: React.ReactNode;
}

function readHeroLayout(): HeroLayout {
  if (typeof window === 'undefined' || window.matchMedia(MQ_PHONE_MAX).matches) return 'stacked-fan';
  return resolveLayout(document.documentElement.getAttribute('data-hero-layout'));
}

function openCardLink(link?: string) {
  if (!link) return;
  const external = /^(https?:)?\/\//i.test(link);
  if (external) {
    window.open(link, '_blank', 'noopener,noreferrer');
    return;
  }
  window.location.href = link;
}

export default function CardStackHero({
  aboutThumbnailSrc,
  cards: initialCards = fallbackCards,
  preview,
}: CardStackHeroProps) {
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const [hasAnimatedIn, setHasAnimatedIn] = useState(false);
  const [cardStyle, setCardStyle] = useState<string | null>(null);
  const [heroLayout, setHeroLayout] = useState(readHeroLayout);
  const [cardPaletteRev, setCardPaletteRev] = useState(0);
  const [isLayoutReady, setIsLayoutReady] = useState(false);
  const [entranceKey, setEntranceKey] = useState(0);
  const prefersReducedMotion = useReducedMotionPreference();
  const { ref: containerRef, isInView } = useSharedInView<HTMLDivElement>({
    threshold: 0.1,
    rootMargin: '50px',
    once: true,
    enabled: !prefersReducedMotion,
    fallbackInView: true,
  });
  const isLoaded = isLayoutReady && (isInView || prefersReducedMotion);
  const stableHoverRef = useRef(createStableCardHoverSetter(setHoveredCard));
  const onCardHover = useCallback((cardId: string | null) => {
    stableHoverRef.current.onCardHover(cardId);
  }, []);

  useEffect(() => {
    const { cancelPendingClear } = stableHoverRef.current;
    return () => cancelPendingClear();
  }, []);

  const replayEntrance = useCallback(() => {
    setHasAnimatedIn(false);
    setEntranceKey((key) => key + 1);
  }, []);

  // Apply viewport tier + layout before paint so mobile scale/height are correct
  // when cards become visible (avoids desktop-sized flash on phones).
  useLayoutEffect(() => {
    const syncHeroViewport = () => {
      document.documentElement.setAttribute('data-hero-viewport', readHeroViewportTier());
    };
    syncHeroViewport();
    window.addEventListener('resize', syncHeroViewport);
    setIsLayoutReady(true);
    return () => window.removeEventListener('resize', syncHeroViewport);
  }, []);

  // Daily theme: recolor hero cards from --color-link family; default theme keeps types.ts colors
  useEffect(() => {
    const bump = () => setCardPaletteRev((n) => n + 1);
    const obs = new MutationObserver(bump);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-daily-theme', 'data-theme', 'data-e-ink'],
    });
    window.addEventListener('theme-changed', bump);
    return () => {
      obs.disconnect();
      window.removeEventListener('theme-changed', bump);
    };
  }, []);

  const displayCards: Card[] = useMemo(() => {
    // This component mounts on the client after the static preview.
    const themed = deriveHeroCardPalette(initialCards.length);
    return initialCards.map((c, i) => {
      const color = themed?.[i] ?? c.color;
      const thumbnail = c.id === 'about' && aboutThumbnailSrc ? aboutThumbnailSrc : c.thumbnail;
      return { ...c, color, thumbnail };
    });
  }, [cardPaletteRev, aboutThumbnailSrc, initialCards]);

  // Observe data-card-style and data-hero-layout on <html>.
  // On mobile (≤767px), force stacked-fan regardless of theme — editorial,
  // scattered, and rolodex assume desktop dimensions and overflow on phones.
  // Also listen for theme-changed (dispatched on document) so layout sync isn't
  // solely dependent on MutationObserver delivery under a busy main thread.
  useLayoutEffect(() => {
    const mql = window.matchMedia(MQ_PHONE_MAX);

    const update = () => {
      const root = document.documentElement;
      // Glass card style is banned (cards must never be transparent — see design.md).
      // Normalize any legacy themes still emitting "glass" to "elevated".
      const rawCardStyle = root.getAttribute('data-card-style');
      setCardStyle(rawCardStyle === 'glass' ? 'elevated' : rawCardStyle);
      setHeroLayout(readHeroLayout());
    };

    update();

    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-card-style', 'data-hero-layout'],
    });
    mql.addEventListener('change', update);
    document.addEventListener('theme-changed', update);

    return () => {
      observer.disconnect();
      mql.removeEventListener('change', update);
      document.removeEventListener('theme-changed', update);
    };
  }, []);

  // The fan tracks its native animations directly. The other layouts use
  // Motion's per-card spring targets and a shared interaction window.
  useEffect(() => {
    if (heroLayout === 'stacked-fan' || !isLoaded || prefersReducedMotion) return;
    const timer = window.setTimeout(() => setHasAnimatedIn(true), initialCards.length * 80 + 500);
    return () => window.clearTimeout(timer);
  }, [heroLayout, isLoaded, prefersReducedMotion, initialCards.length, entranceKey]);

  const handleCardClick = (_cardId: string, link?: string) => {
    stableHoverRef.current.cancelPendingClear();
    setHoveredCard(null);
    openCardLink(link);
  };

  const LayoutComponent = layoutComponents[heroLayout];

  // Keep the full first-paint frame in place while a themed layout loads.
  return (
    <Suspense fallback={preview}>
      <HeroDialProvider onReplayEntrance={replayEntrance}>
        <MotionConfig reducedMotion="user">
          <div
            className={`card-stack-hero card-stack-hero--${heroLayout}${isLayoutReady ? ' card-stack-hero--layout-ready' : ''}`}
            ref={containerRef}
          >
            <div className="card-stack-container">
              <header className="card-stack-hero__intro">
                <HeroTitle />
              </header>
              <LayoutComponent
                key={entranceKey}
                cards={displayCards}
                selectedCard={null}
                hoveredCard={hoveredCard}
                isLoaded={isLoaded}
                hasAnimatedIn={prefersReducedMotion || hasAnimatedIn}
                cardStyle={cardStyle}
                onCardClick={handleCardClick}
                onCardDismiss={() => {}}
                onCardHover={onCardHover}
              />
            </div>
          </div>
        </MotionConfig>
      </HeroDialProvider>
    </Suspense>
  );
}
