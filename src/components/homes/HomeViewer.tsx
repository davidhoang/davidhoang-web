import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { homeDescription, homeInstructions, homePeekLabel } from './homeCopy';
import type { HomeKind, HomeView } from './types';
import './homes.css';

const HomeScene = lazy(() => import('./HomeScene'));
type Props = { kind: HomeKind; modelUrl: string; posterUrl: string; name: string };
class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export default function HomeViewer({ kind, modelUrl, posterUrl, name }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  // On phones and with Save-Data on, the scene (three.js plus the model) loads
  // only when asked for; the poster stands in until then.
  const [requested, setRequested] = useState(true);
  /** Posters are large; don't hit the network until the stage is on-screen (or the user opts into 3D). */
  const [posterSrc, setPosterSrc] = useState<string | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(true);
  const [revision, setRevision] = useState(0);
  const [view, setView] = useState<HomeView>('home');
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    setRequested(!saveData && !window.matchMedia('(max-width: 767px)').matches);
    setMounted(true);
  }, []);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let onscreen = true;
    const update = () => setActive(onscreen && document.visibilityState === 'visible');
    const io = new IntersectionObserver(([entry]) => {
      onscreen = entry.isIntersecting;
      if (entry.isIntersecting) {
        setPosterSrc((current) => current ?? posterUrl);
      }
      update();
    }, { threshold: 0.05 });
    io.observe(stage);
    document.addEventListener('visibilitychange', update);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [posterUrl]);
  const onReady = useCallback(() => setReady(true), []);
  const requestScene = useCallback(() => {
    setRequested(true);
    setPosterSrc((current) => current ?? posterUrl);
  }, [posterUrl]);
  const description = homeDescription(kind);
  const peekLabel = homePeekLabel(kind, view, name);
  const fallback = posterSrc ? (
    <div className="home-viewer__fallback">
      <img src={posterSrc} alt={description} decoding="async" />
      <p className="text-caption">The 3D view is unavailable. Here’s the rendered miniature.</p>
    </div>
  ) : (
    <div className="home-viewer__fallback" role="status" aria-live="polite" />
  );
  return <figure className="home-viewer" aria-labelledby={`${kind}-title`}>
    <div className="home-viewer__stage" ref={stageRef}>
      <SceneBoundary fallback={fallback}>
        {!ready && posterSrc ? (
          <img
            className="home-viewer__poster loaded"
            src={posterSrc}
            alt={description}
            decoding="async"
          />
        ) : null}
        {mounted && !requested && <div className="home-viewer__start">
          <button type="button" className="btn btn-secondary btn-sm" onClick={requestScene}>
            Explore {name} in 3D
          </button>
        </div>}
        {mounted && requested && <Suspense fallback={null}>
          <HomeScene
            kind={kind}
            modelUrl={modelUrl}
            view={view}
            revision={revision}
            active={active}
            onReady={onReady}
            onToggleView={() => setView(current => current === 'home' ? 'detail' : 'home')}
            label={`${name}: interactive clay miniature`}
            descriptionId={`${kind}-instructions`}
          />
        </Suspense>}
      </SceneBoundary>
      {ready && <div className="home-viewer__controls">
        <button type="button" className="btn btn-ghost home-viewer__control" onClick={() => setView(current => current === 'home' ? 'detail' : 'home')} aria-pressed={view === 'detail'} aria-label={peekLabel} title={peekLabel}>
          {view === 'detail'
            ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m20 20-3.5-3.5" /><path d="M8 11h6" /></svg>
            : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m20 20-3.5-3.5" /><path d="M11 8v6M8 11h6" /></svg>}
        </button>
        <button type="button" className="btn btn-ghost home-viewer__control" onClick={() => { setView('home'); setRevision(n => n + 1); }} aria-label={`Reset ${name} view`} title={`Reset ${name} view`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 11a8 8 0 0 0-14.6-4.6L3 9m0-6v6h6M4 13a8 8 0 0 0 14.6 4.6L21 15m0 6v-6h-6" />
          </svg>
        </button>
      </div>}
    </div>
    <p id={`${kind}-instructions`} className="sr-only">{homeInstructions()}</p>
    <figcaption className="home-viewer__caption home-viewer__caption--overlay"><h3 id={`${kind}-title`}>{name}</h3></figcaption>
  </figure>;
}
