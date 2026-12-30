import { useEffect, useState, type ComponentProps } from 'react';
import { afterLcpOrTimeout, scheduleIdleWork } from '../utils/deferUntilAfterLcp';
import type { Card } from './hero/types';
import { HeroCardFace } from './hero/CardFace';
import { HeroTitle } from './hero/HeroTitle';

// Render the same face, crop and starting pose as the first card in the deal.
// Keep motion, shaders and the rest of the deck out of the preview bundle.
function CardStackHeroPreview({ card }: { card?: Card }) {
  const external = card?.link?.startsWith('http');
  return (
    <div className="card-stack-hero card-stack-hero--stacked-fan card-stack-hero-skeleton">
      <div className="card-stack-container">
        <header className="card-stack-hero__intro">
          <HeroTitle />
        </header>
        <div className="cards-wrapper card-stack-hero-skeleton__cards">
          {card?.heroImage && (
            <a
              href={card.link}
              target={external ? '_blank' : undefined}
              rel={external ? 'noopener noreferrer' : undefined}
              className="hero-card card-has-hero-layout card-stack-hero-skeleton__card"
              style={{ backgroundColor: card.color }}
            >
              <HeroCardFace
                card={card}
                media={
                  <div className="card-hero-image-wrap">
                    <img
                      className="card-hero-image"
                      src={card.heroImageStill ?? card.heroImage}
                      alt=""
                      width={600}
                      height={338}
                      fetchPriority="high"
                      decoding="async"
                    />
                  </div>
                }
              />
              {external && <span className="sr-only"> (opens in a new tab)</span>}
            </a>
          )}
        </div>
        <div className="card-stack-hero-skeleton__deck-space" aria-hidden="true" />
      </div>
    </div>
  );
}

type HeroComponent = typeof import('./CardStackHero').default;
type CardStackHeroLazyProps = Omit<ComponentProps<HeroComponent>, 'preview'>;

export default function CardStackHeroLazy({ aboutThumbnailSrc, cards }: CardStackHeroLazyProps) {
  const [CardStackHero, setCardStackHero] = useState<HeroComponent | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadHero = () => {
      void import('./CardStackHero').then((mod) => {
        if (!cancelled) setCardStackHero(() => mod.default);
      });
    };

    // afterLcpOrTimeout already schedules idle work. Browsers without LCP
    // observations can proceed at the first idle opportunity after visibility.
    let cancel: (() => void) | undefined;
    if (localStorage.getItem('dh-ui-regression') === '1') {
      loadHero();
    } else if (window.PerformanceObserver?.supportedEntryTypes?.includes('largest-contentful-paint')) {
      cancel = afterLcpOrTimeout(loadHero, 0);
    } else {
      cancel = scheduleIdleWork(loadHero);
    }

    return () => {
      cancelled = true;
      cancel?.();
    };
  }, []);

  const preview = <CardStackHeroPreview card={cards?.[0]} />;
  if (!CardStackHero) return preview;

  return <CardStackHero aboutThumbnailSrc={aboutThumbnailSrc} cards={cards} preview={preview} />;
}
