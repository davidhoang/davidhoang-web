import { Suspense, lazy, useEffect, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { loadCareerCanvas } from './careerOdysseyLazy';
import type { CareerOdysseyData } from './career-odyssey/types';

const CareerCanvas = lazy(loadCareerCanvas);

function Loading() {
  return (
    <div className="co-load-screen" aria-busy="true" role="status">
      <span className="co-load-screen__mark" aria-hidden="true" />
      <p>Charting the archipelago…</p>
    </div>
  );
}

function Fallback() {
  return (
    <div className="co-load-screen">
      <h1>Career Odyssey</h1>
      <p>The interactive voyage could not load. The same chapters are available on the <a href="/work">Work page</a>.</p>
    </div>
  );
}

export default function CareerOdysseyWrapper({ careerData }: { careerData: CareerOdysseyData }) {
  // The URL is only available after hydration on this statically generated route.
  const [prototype, setPrototype] = useState<boolean | null>(null);
  useEffect(() => {
    setPrototype(new URLSearchParams(window.location.search).get('sea') === 'godot');
  }, []);
  return (
    <ErrorBoundary fallback={<Fallback />}>
      <Suspense fallback={<Loading />}>
        <CareerCanvas careerData={careerData} prototype={prototype === true} ready={prototype !== null} />
      </Suspense>
    </ErrorBoundary>
  );
}
