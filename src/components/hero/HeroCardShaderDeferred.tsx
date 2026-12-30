import { useEffect, useState, type ComponentType } from 'react';
import { useMediaActivity } from '../../hooks/useMediaActivity';
import { useSharedInView } from '../../hooks/useSharedInView';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import { afterLcpOrTimeout, scheduleIdleWork } from '../../utils/deferUntilAfterLcp';
import { shouldLoadHeroCardShaders } from '../../utils/viewport-capabilities';
import type { Card } from './types';

type HeroCardShaderPatternProps = {
  cardId: string;
  pattern: Card['pattern'];
  color: string;
};

/**
 * Defers HeroCardShaderPattern + paper-shaders until the card surface is near
 * the viewport and the main thread is idle. `.card-pattern` keeps `card.color`
 * visible until the shader mounts (no CLS).
 */
export function HeroCardShaderDeferred({ cardId, pattern, color }: HeroCardShaderPatternProps) {
  // Keep observing via the shared IntersectionObserver pool after first paint.
  const { ref: hostRef, isInView } = useSharedInView<HTMLDivElement>();
  const [Pattern, setPattern] = useState<ComponentType<HeroCardShaderPatternProps> | null>(null);
  const [eInk, setEInk] = useState(false);
  const reducedMotion = useReducedMotionPreference();
  const active = useMediaActivity() && isInView && !eInk && !reducedMotion && pattern !== 'none';

  useEffect(() => {
    const sync = () => setEInk(document.documentElement.getAttribute('data-e-ink') === 'true');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-e-ink'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!active || Pattern || !shouldLoadHeroCardShaders()) return;
    let cancelled = false;
    let cancelIdle: (() => void) | undefined;
    const cancelWait = afterLcpOrTimeout(() => {
      cancelIdle = scheduleIdleWork(() => {
        if (cancelled || !shouldLoadHeroCardShaders()) return;
        void import('./HeroCardShaderPattern').then((mod) => {
          if (!cancelled) setPattern(() => mod.HeroCardShaderPattern);
        });
      });
    });
    return () => {
      cancelled = true;
      cancelWait();
      cancelIdle?.();
    };
  }, [active, Pattern]);

  if (pattern === 'none') return null;

  return (
    <div
      ref={hostRef}
      className="hero-card-shader-deferred-host"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      aria-hidden
    >
      {active && Pattern ? <Pattern cardId={cardId} pattern={pattern} color={color} /> : null}
    </div>
  );
}
