import { lazy, Suspense, useContext, useState, type ReactNode } from 'react';
import { heroDialDefaults, type HeroDialValues } from './heroDialDefaults';
import { HeroDialContext } from './heroDialContext';

export function useHeroDial(): HeroDialValues {
  return useContext(HeroDialContext);
}

interface HeroDialProviderProps {
  children: ReactNode;
  onReplayEntrance?: () => void;
}

const HeroDialControls = import.meta.env.DEV ? lazy(() => import('./HeroDialProvider.dev')) : null;

export function HeroDialProvider({ children, onReplayEntrance }: HeroDialProviderProps) {
  const [values, setValues] = useState(heroDialDefaults);

  // Loading the dev controls alongside the deck keeps the provider stable.
  // Replacing it mid-deal would remount every card and restart its animation.
  return (
    <HeroDialContext.Provider value={values}>
      {children}
      {HeroDialControls && (
        <Suspense fallback={null}>
          <HeroDialControls onChange={setValues} onReplayEntrance={onReplayEntrance} />
        </Suspense>
      )}
    </HeroDialContext.Provider>
  );
}
