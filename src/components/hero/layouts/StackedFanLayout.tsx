import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useId, type CSSProperties } from 'react';
import { motion, spring } from 'motion/react';
import { useReducedMotionPreference as useReducedMotion } from '../../../hooks/useReducedMotionPreference';
import { type Card, type LayoutProps, cardHasHeroLayout, cardHasShaderSurface } from '../types';
import { CardBaseContent } from '../CardBase';
import {
  applyHeroCardPhaseMotion,
  heroCardInteractionTransition,
  useHeroCardInteraction,
} from '../heroCardInteraction';
import { isMobileHeroViewport } from '../heroViewport';
import {
  mobileStackOffsetFromActive,
  mobileStackZIndex,
  readMobileHeroCardDimensions,
  type MobileHeroCardDimensions,
} from '../mobileHeroStack';
import { useHeroDial } from '../HeroDialProvider';
import { cardDimensionStyle, useHeroCardTilt, useScaledFanPosition } from '../heroDialUtils';
import { usePointerHoverMotionEnabled } from '../usePointerHoverMotion';
import { fanCardMotion } from '../fanCardMotion';

const cardPositions = [
  { x: -400, y: 28, rotation: -9 },
  { x: -240, y: 14, rotation: -5.5 },
  { x: -80, y: 5, rotation: -2 },
  { x: 80, y: 5, rotation: 2 },
  { x: 240, y: 14, rotation: 5.5 },
  { x: 400, y: 28, rotation: 9 },
];

import { resolveDeckAxis, deckSwipeDirection, deckIndexForKey, type GestureAxis } from '../mobileDeckGesture';

function cardClassName(card: LayoutProps['cards'][number], isGlass: boolean) {
  return [
    'hero-card',
    card.image ? 'card-with-image' : '',
    cardHasHeroLayout(card) ? 'card-has-hero-layout' : '',
    cardHasShaderSurface(card) ? 'card-has-shader' : '',
    isGlass ? 'card-glass-mode' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function mobileCardDimensionStyle(dims: MobileHeroCardDimensions, borderRadius: number): CSSProperties {
  return {
    width: dims.width,
    height: dims.height,
    borderRadius,
    marginLeft: -dims.width / 2,
    marginTop: -dims.height / 2,
    ['--card-radius' as string]: `${borderRadius}px`,
    ['--card-hero-inner-radius' as string]: `calc(${borderRadius}px - var(--card-hero-frame))`,
    ['--card-panel-inner-radius' as string]: `max(0px, calc(${borderRadius}px - var(--card-panel-inset)))`,
  };
}

function readDeckDimensions() {
  if (!isMobileHeroViewport()) return null;
  return readMobileHeroCardDimensions(window.innerWidth, window.matchMedia('(max-height: 740px)').matches);
}

interface FanCardProps {
  card: Card;
  index: number;
  position: (typeof cardPositions)[number];
  cardCount: number;
  isGlass: boolean;
  hoveredCard: string | null;
  focusedIndex: number | null;
  isLoaded: boolean;
  hasAnimatedIn: boolean;
  prefersReducedMotion: boolean;
  pointerHoverMotion: boolean;
  isMobileStack: boolean;
  activeIndex: number;
  mobileDims: MobileHeroCardDimensions | null;
  onCardClick: LayoutProps['onCardClick'];
  onCardHover: LayoutProps['onCardHover'];
  onActivate: (index: number) => void;
  onCardFocus: (index: number | null) => void;
}

function FanCard({
  card,
  index,
  position,
  cardCount,
  isGlass,
  hoveredCard,
  focusedIndex,
  isLoaded,
  hasAnimatedIn,
  prefersReducedMotion,
  pointerHoverMotion,
  isMobileStack,
  activeIndex,
  mobileDims,
  onCardClick,
  onCardHover,
  onActivate,
  onCardFocus,
}: FanCardProps) {
  const dial = useHeroDial();
  const fan = dial.stackedFan;
  const scaledPosition = useScaledFanPosition(position, dial);
  const mobileStack = useMemo(
    () => mobileStackOffsetFromActive(index, activeIndex, cardCount),
    [index, activeIndex, cardCount]
  );
  const stackScale = isMobileStack ? mobileStack.position.scale : 1;
  const isFront = isMobileStack ? mobileStack.offset === 0 : true;
  // Pointer/tilt gated for hybrid; keyboard focus lift stays enabled (see pointerHoverDisabled).
  const hoverDisabled = prefersReducedMotion || isMobileStack;
  const pointerHoverDisabled = !pointerHoverMotion;
  const tilt = useHeroCardTilt(dial, isMobileStack || pointerHoverDisabled || !hasAnimatedIn);

  const { phase, isFocused, clearPress, pointerHandlers } = useHeroCardInteraction({
    cardId: card.id,
    selectedCard: null,
    hoveredCard,
    isLoaded,
    hoverDisabled,
    pointerHoverDisabled,
    onCardHover,
    onTiltReset: tilt.reset,
  });

  const dimensionStyle = useMemo(() => {
    if (isMobileStack && mobileDims) {
      return mobileCardDimensionStyle(mobileDims, dial.card.borderRadius);
    }
    return cardDimensionStyle(dial);
  }, [isMobileStack, mobileDims, dial]);

  const fanPose = fanCardMotion({
    index,
    focusedIndex: hoverDisabled || !hasAnimatedIn ? null : focusedIndex,
    position: scaledPosition,
    hover: fan.hover,
  });
  const restPose = {
    x: isMobileStack ? mobileStack.position.x : fanPose.x,
    y: isMobileStack ? mobileStack.position.y : fanPose.y,
    rotate: isMobileStack ? mobileStack.position.rotation : fanPose.rotate,
    scale: stackScale,
    opacity: 1,
  };

  const animatePose = applyHeroCardPhaseMotion(phase, restPose, {
    // Omit focus lift when hover is disabled so press-on-touch only scales from rest.
    focused: hoverDisabled || !hasAnimatedIn
      ? undefined
      : {
          ...fanPose,
        },
    pressed: {
      scale: isMobileStack ? stackScale * 0.99 : fan.hover.tapScale,
    },
    dimmed: {
      opacity: fan.dimmedOpacity,
    },
  });

  // Keep physical stack order throughout hover and return. Space opens through
  // neighboring transforms, so no discrete z-index change can reveal an edge.
  const baseZ = isMobileStack
    ? mobileStackZIndex(mobileStack.offset, cardCount, false)
    : cardCount - index;

  const interactionTransition = heroCardInteractionTransition({
    // CSS owns the initial deal. A press or swipe never inherits its stagger.
    hasAnimatedIn: true,
    phase,
    index,
    isLoaded,
    entrance: fan.entrance,
    interactionSpring: isMobileStack ? undefined : {
      stiffness: fan.entrance.settleStiffness,
      damping: fan.entrance.settleDamping,
      mass: 1.1,
    },
  });

  return (
    <motion.div
      className={cardClassName(card, isGlass)}
      role="link"
      tabIndex={isMobileStack && !isFront ? -1 : 0}
      aria-hidden={isMobileStack && !isFront ? true : undefined}
      style={{
        ...dimensionStyle,
        ['--deal-delay' as string]: `${index * fan.entrance.staggerDelay}s`,
        backgroundColor: isGlass ? 'transparent' : card.color,
        rotateX: tilt.rotateX,
        rotateY: tilt.rotateY,
        transformPerspective: 900,
      }}
      initial={false}
      animate={{ ...animatePose, zIndex: baseZ }}
      transition={{
        ...(prefersReducedMotion ? { duration: 0 } : interactionTransition),
        // Only mobile deck navigation changes this value; desktop hover never does.
        zIndex: { type: 'tween', duration: 0 },
      }}
      onMouseMove={tilt.onMouseMove}
      {...pointerHandlers}
      onFocus={(event) => {
        // Folding must leave the focused link on top, including with reduced motion.
        if (!isMobileStack) onActivate(index);
        // Mouse/touch clicks should not pin the fan open after the pointer leaves.
        if (hoverDisabled || !event.currentTarget.matches(':focus-visible')) return;
        pointerHandlers.onFocus();
        onCardFocus(index);
      }}
      onBlur={(event) => {
        pointerHandlers.onBlur(event);
        onCardFocus(null);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        if (isMobileStack && !isFront) {
          onActivate(index);
          return;
        }
        onCardClick(card.id, card.link);
      }}
      onClick={() => {
        tilt.reset();
        clearPress();
        if (isMobileStack && !isFront) {
          onActivate(index);
          return;
        }
        onCardClick(card.id, card.link);
      }}
    >
      <CardBaseContent
        card={card}
        isSelected={false}
        isGlass={isGlass}
        covered={isMobileStack && !isFront}
        isHeroMediaActive={hasAnimatedIn && (isMobileStack ? isFront : isFocused)}
        onLinkClick={(e) => e.stopPropagation()}
      />
    </motion.div>
  );
}

export default function StackedFanLayout({
  cards,
  hoveredCard,
  isLoaded,
  cardStyle,
  onCardClick,
  onCardHover,
}: LayoutProps) {
  const dial = useHeroDial();
  const fan = dial.stackedFan;
  const isGlass = cardStyle === 'glass';
  const [mobileDims, setMobileDims] = useState(readDeckDimensions);
  const isMobileStack = mobileDims !== null;
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, cards.findIndex(card => card.id === 'atlassian')));
  const [keyboardFocusedIndex, setKeyboardFocusedIndex] = useState<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const pointerHoverMotion = usePointerHoverMotionEnabled();
  const focusedCard = keyboardFocusedIndex === null ? hoveredCard : cards[keyboardFocusedIndex]?.id;
  const pointerFocusedIndex = pointerHoverMotion
    ? cards.findIndex((card) => card.id === focusedCard)
    : -1;
  const focusedIndex = prefersReducedMotion || isMobileStack
    ? null
    : keyboardFocusedIndex ?? (pointerFocusedIndex >= 0 ? pointerFocusedIndex : null);
  const touchStartRef = useRef<{ x: number; y: number; axis: GestureAxis } | null>(null);

  const suppressClickUntil = useRef(0);
  const deckRef = useRef<HTMLDivElement>(null);
  const deckId = useId();

  // Motion holds the settled transforms. One sampled spring per deck lets
  // the browser interpolate the deal without rewriting six styles per frame.
  const { stiffness, damping, initialScale } = fan.entrance;
  const dealSpring = useMemo(() => spring({
    keyframes: [0, 1], stiffness, damping, restDelta: 0.001,
  }).toString(), [stiffness, damping]);
  const [hasAnimatedIn, setHasAnimatedIn] = useState(prefersReducedMotion);

  useEffect(() => {
    if (!isLoaded || hasAnimatedIn) return;
    const animations = deckRef.current?.getAnimations?.({ subtree: true }).filter(
      (animation) => 'animationName' in animation && animation.animationName === 'hero-card-deal'
    ) ?? [];
    // Also settles when animations are disabled or cancelled mid-deal.
    let cancelled = false;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!cancelled) setHasAnimatedIn(true);
    });
    return () => { cancelled = true; };
  }, [isLoaded, hasAnimatedIn]);

  const syncMobileStack = useCallback(() => {
    const next = readDeckDimensions();
    if (!next) touchStartRef.current = null;
    setMobileDims((prev) =>
      prev?.wrapperHeight === next?.wrapperHeight && prev?.width === next?.width ? prev : next
    );
  }, []);

  useLayoutEffect(() => {
    syncMobileStack();
    window.addEventListener('resize', syncMobileStack);
    return () => window.removeEventListener('resize', syncMobileStack);
  }, [syncMobileStack]);

  useEffect(() => {
    if (!isMobileStack) return;
    document.documentElement.setAttribute('data-hero-mobile-stack', 'true');
    return () => document.documentElement.removeAttribute('data-hero-mobile-stack');
  }, [isMobileStack]);

  const wrapperStyle = useMemo<CSSProperties>(() => {
    if (isMobileStack && mobileDims) {
      return {
        width: mobileDims.wrapperWidth,
        height: mobileDims.wrapperHeight,
        marginTop: 0,
      };
    }
    return {
      width: fan.wrapper.width,
      height: fan.wrapper.height,
      '--fan-height': `${fan.wrapper.height}px`,
      marginTop: fan.wrapper.marginTop,
    };
  }, [isMobileStack, mobileDims, fan.wrapper.width, fan.wrapper.height, fan.wrapper.marginTop]);

  const cycleActive = useCallback(
    (direction: 1 | -1) => {
      setActiveIndex((prev) => (prev + direction + cards.length) % cards.length);
      onCardHover(null);
    },
    [cards.length, onCardHover]
  );

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!isMobileStack || e.touches.length !== 1) {
        touchStartRef.current = null;
        return;
      }
      suppressClickUntil.current = 0;
      const touch = e.touches[0];
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, axis: null };
    },
    [isMobileStack]
  );

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    if (!start) return;
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    start.axis = resolveDeckAxis(start.axis, touch.clientX - start.x, touch.clientY - start.y);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!isMobileStack || !start || !e.changedTouches.length) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const axis = resolveDeckAxis(start.axis, dx, touch.clientY - start.y);
    // Suppress the synthetic click even for an incomplete horizontal drag.
    if (axis === 'x') suppressClickUntil.current = performance.now() + 500;
    const direction = deckSwipeDirection(axis, dx);
    if (direction) cycleActive(direction);
  };

  return (
    <>
      <div
        ref={deckRef}
        id={deckId}
        role={isMobileStack ? 'group' : undefined}
        aria-roledescription={isMobileStack ? 'carousel' : undefined}
        aria-label={isMobileStack ? 'Current work and ideas' : undefined}
        onKeyDown={(event) => {
          if (!isMobileStack || event.altKey || event.ctrlKey || event.metaKey) return;
          const next = deckIndexForKey(event.key, activeIndex, cards.length);
          if (next === null) return;
          event.preventDefault();
          setActiveIndex(next);
          onCardHover(null);
          requestAnimationFrame(() => {
            deckRef.current?.querySelector<HTMLElement>('.hero-card[tabindex="0"]')?.focus({ preventScroll: true });
          });
        }}
        className={`cards-wrapper${isMobileStack ? ' cards-wrapper--mobile-stack' : ''}`}
        data-deal={hasAnimatedIn ? undefined : isLoaded ? 'running' : 'paused'}
        style={{
          ...wrapperStyle,
          ['--deal-spring' as string]: dealSpring,
          ['--deal-scale' as string]: initialScale,
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => { touchStartRef.current = null; }}
        onClickCapture={(event) => {
          if (event.detail > 0 && performance.now() < suppressClickUntil.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        {isMobileStack && cards.length > 1 && (
          <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {cards[activeIndex]?.title}, card {activeIndex + 1} of {cards.length}. Swipe horizontally, use arrow keys, or choose a card below.
          </span>
        )}
        {cards.map((card, index) => (
          <FanCard
            key={card.id}
            card={card}
            index={index}
            position={cardPositions[index]}
            cardCount={cards.length}
            isGlass={isGlass}
            hoveredCard={focusedCard ?? null}
            focusedIndex={focusedIndex}
            isLoaded={isLoaded}
            hasAnimatedIn={hasAnimatedIn}
            pointerHoverMotion={pointerHoverMotion}
            prefersReducedMotion={prefersReducedMotion}
            isMobileStack={isMobileStack}
            activeIndex={activeIndex}
            mobileDims={mobileDims}
            onCardClick={onCardClick}
            onCardHover={onCardHover}
            onActivate={setActiveIndex}
            onCardFocus={setKeyboardFocusedIndex}
          />
        ))}
      </div>
      {isMobileStack && cards.length > 1 && (
        <div className="mobile-deck-dots" role="group" aria-label="Choose a card">
          {cards.map((card, index) => (
            <button
              key={`deck-dot-${card.id}`}
              type="button"
              className={`mobile-deck-dot${index === activeIndex ? ' is-active' : ''}`}
              aria-label={`${card.title}, card ${index + 1} of ${cards.length}`}
              aria-current={index === activeIndex ? 'true' : undefined}
              aria-controls={deckId}
              onClick={() => {
                setActiveIndex(index);
                onCardHover(null);
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
