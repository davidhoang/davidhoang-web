import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useSharedInView } from '../../hooks/useSharedInView';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import { useMediaActivity } from '../../hooks/useMediaActivity';
import { type Card, cardHasHeroLayout } from './types';
import { CardCopy, HeroCardFace } from './CardFace';
import { HeroCardShaderDeferred } from './HeroCardShaderDeferred';

interface CardBaseProps {
  card: Card;
  isSelected: boolean;
  isGlass: boolean;
  onLinkClick: (e: React.MouseEvent) => void;
  /** Hero image / video: play drift or video when hovered (fan) or in expanded detail. */
  isHeroMediaActive?: boolean;
  covered?: boolean;
}

function LinkChevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function videoMimeType(src: string): string | undefined {
  const lower = src.toLowerCase();
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  return undefined;
}

function CardHeroMedia({
  card,
  isHeroMediaActive: requested,
}: {
  card: Card & { heroImage: string };
  isHeroMediaActive: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const prefersReducedMotion = useReducedMotionPreference();
  const { ref, isInView } = useSharedInView<HTMLDivElement>();
  const isHeroMediaActive = useMediaActivity() && requested && isInView && !prefersReducedMotion;
  // Defer heavy animated WebPs / video until first activate so idle cards only pay for the still.
  // Keep the active layer mounted after that — remounting on every hover restart causes flicker
  // (especially on iPad + Magic Keyboard trackpad where hover can thrash).
  const [loadActiveMedia, setLoadActiveMedia] = useState(false);

  useEffect(() => {
    if (isHeroMediaActive) setLoadActiveMedia(true);
  }, [isHeroMediaActive]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !card.heroVideo || !loadActiveMedia) return;
    if (isHeroMediaActive) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [isHeroMediaActive, card.heroVideo, loadActiveMedia]);

  const useVideo = Boolean(card.heroVideo);
  const idleImgSrc = card.heroImageStill ?? card.heroImage;
  const hasStillSwap = Boolean(card.heroImageStill);
  const showDrift = !useVideo && !prefersReducedMotion;

  return (
    <div
      ref={ref}
      className={[
        'card-hero-image-wrap',
        isHeroMediaActive ? 'card-hero-image-wrap--active' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {useVideo ? (
        <>
          <img
            className="card-hero-image card-hero-image--layer"
            src={idleImgSrc}
            alt=""
            width={600}
            height={338}
            decoding="async"
            aria-hidden
            data-visible={!isHeroMediaActive}
          />
          {loadActiveMedia && (
            <video
              ref={videoRef}
              className="card-hero-video card-hero-video--layer"
              poster={idleImgSrc}
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden
              data-visible={isHeroMediaActive}
            >
              <source src={card.heroVideo} type={videoMimeType(card.heroVideo || '') || 'video/mp4'} />
            </video>
          )}
        </>
      ) : hasStillSwap ? (
        <>
          <img
            className="card-hero-image card-hero-image--layer"
            src={idleImgSrc}
            alt=""
            width={600}
            height={338}
            decoding="async"
            aria-hidden
            data-visible={!isHeroMediaActive}
          />
          {loadActiveMedia && (
            <img
              className={[
                'card-hero-image card-hero-image--layer',
                showDrift ? 'card-hero-image--drift' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              src={card.heroImage}
              style={{ animationPlayState: isHeroMediaActive ? 'running' : 'paused' }}
              alt=""
              width={600}
              height={338}
              decoding="async"
              aria-hidden
              data-visible={isHeroMediaActive}
            />
          )}
        </>
      ) : (
        <img
          className="card-hero-image"
          src={card.heroImage}
          alt=""
          width={600}
          height={338}
          decoding="async"
          aria-hidden
        />
      )}
    </div>
  );
}

/** Renders the inner content of a card: pattern/image, title, and expanded details. */
export function CardBaseContent({
  card,
  isSelected,
  isGlass,
  onLinkClick,
  isHeroMediaActive = false,
  covered = false,
}: CardBaseProps) {
  if (cardHasHeroLayout(card)) {
    return (
      <HeroCardFace
        card={card}
        media={
          <>
            {isGlass && (
              <div className="card-glass-overlay" style={{ backgroundColor: card.color }} />
            )}
            <CardHeroMedia card={card} isHeroMediaActive={isHeroMediaActive} />
          </>
        }
      >
        <AnimatePresence>
          {isSelected && (
            <motion.div
              className="card-unified-details"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            >
              <p className="card-description">{card.description}</p>
              {card.link && (
                <div className="card-links">
                  <a
                    href={card.link}
                    className="card-link card-link--primary"
                    target={card.link.startsWith('http') ? '_blank' : undefined}
                    rel={card.link.startsWith('http') ? 'noopener noreferrer' : undefined}
                    onClick={onLinkClick}
                  >
                    {card.linkText || 'Learn more'}
                    <LinkChevron />
                    {card.link.startsWith('http') ? (
                      <span className="sr-only"> (opens in a new tab)</span>
                    ) : null}
                  </a>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </HeroCardFace>
    );
  }

  return (
    <>
      {isGlass && (
        <div className="card-glass-overlay" style={{ backgroundColor: card.color }} />
      )}

      {card.image ? (
        <div className="card-image" style={{ backgroundImage: `url(${card.image})` }} />
      ) : card.thumbnail ? (
        <div className="card-thumbnail-area">
          <div className="card-thumbnail" style={{ backgroundImage: `url(${card.thumbnail})` }} />
        </div>
      ) : (
        <div className="card-pattern" style={{ backgroundColor: card.color }}>
          {!covered && <HeroCardShaderDeferred cardId={card.id} pattern={card.pattern} color={card.color} />}
        </div>
      )}

      <div className={`card-content card-presentation--${card.variant}`}>
        <CardCopy card={card} />
      </div>

      <AnimatePresence>
        {isSelected && (
          <motion.div
            className="card-expanded-content"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ delay: 0.1, duration: 0.2 }}
          >
            <p className="card-description">{card.description}</p>
            <div className="card-links">
              {card.link && (
                <a
                  href={card.link}
                  className="card-link"
                  target={card.link.startsWith('http') ? '_blank' : undefined}
                  rel={card.link.startsWith('http') ? 'noopener noreferrer' : undefined}
                  onClick={onLinkClick}
                >
                  {card.linkText || 'Learn more'}
                  <LinkChevron />
                  {card.link.startsWith('http') ? (
                    <span className="sr-only"> (opens in a new tab)</span>
                  ) : null}
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
