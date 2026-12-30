import type { ReactNode } from 'react';
import type { Card } from './types';

export function CardCopy({ card }: { card: Card }) {
  // Keep the masthead in the same place when the daily selection changes.
  if (card.id === 'poc') {
    return (
      <>
        <p className="card-subtitle">{card.subtitle}</p>
        <h2 className="card-title">{card.title}</h2>
        {card.variant !== 'brief' && (
          <p className="card-editorial-summary">
            {card.variant === 'feature' ? card.kicker : card.summary}
          </p>
        )}
      </>
    );
  }

  switch (card.variant) {
    case 'spotlight':
      return (
        <>
          <p className="card-editorial-label">{card.eyebrow}</p>
          <h2 className="card-title">{card.title}</h2>
          {card.subtitle && <p className="card-subtitle">{card.subtitle}</p>}
          <p className="card-editorial-summary">{card.summary}</p>
        </>
      );
    case 'feature':
      return (
        <>
          <p className="card-editorial-label">{card.kicker}</p>
          <h2 className="card-title">{card.title}</h2>
          {card.subtitle && <p className="card-subtitle">{card.subtitle}</p>}
        </>
      );
    case 'brief':
      return (
        <>
          <p className="card-editorial-label">{card.label}</p>
          <h2 className="card-title">{card.title}</h2>
        </>
      );
  }
}

/** Static card geometry shared by the server preview and live media. */
export function HeroCardFace({
  card, media, children,
}: {
  card: Card;
  media: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={`card-hero-body card-hero-body--${card.variant}`} data-card-id={card.id}>
      {media}
      <div className={`card-unified-panel card-presentation--${card.variant}`}>
        <CardCopy card={card} />
        {children}
      </div>
    </div>
  );
}
