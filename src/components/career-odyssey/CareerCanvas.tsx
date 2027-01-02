import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBoundary } from '../ErrorBoundary';
import { ISLAND_POSITIONS } from './archipelagoWorld';
import type { CareerOdysseyData } from './types';

const CareerArchipelagoScene = lazy(() => import('./CareerArchipelagoScene'));
const GodotSea = lazy(() => import('./GodotSea'));
const harbors: typeof ISLAND_POSITIONS = {
  exacttarget: { x: -22, z: 0 },
  xhatch: { x: 22, z: 0 },
};

type Direction = 'forward' | 'backward' | 'left' | 'right';
type Controls = Record<Direction, boolean>;
const idleControls: Controls = { forward: false, backward: false, left: false, right: false };

function WorldFallback() {
  return (
    <div className="co-world-fallback" role="status">
      <span className="co-world-fallback__sun" aria-hidden="true" />
      <span className="co-world-fallback__island co-world-fallback__island--one" aria-hidden="true" />
      <span className="co-world-fallback__island co-world-fallback__island--two" aria-hidden="true" />
      <p>The sea view is unavailable. Choose an island to read its story.</p>
    </div>
  );
}

function ArrowIcon({ direction }: { direction: Direction }) {
  const rotation = { forward: 0, right: 90, backward: 180, left: 270 }[direction];
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" style={{ transform: 'rotate(' + rotation + 'deg)' }}>
      <path d="m12 4-6 7m6-7 6 7M12 4v16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MapIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function CompassIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" />
      <path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4 5.4-2.2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export default function CareerCanvas({ careerData, prototype = false, ready = true }: {
  careerData: CareerOdysseyData;
  prototype?: boolean;
  ready?: boolean;
}) {
  const Scene = prototype ? GodotSea : CareerArchipelagoScene;
  const positions = prototype ? harbors : ISLAND_POSITIONS;
  const chapters = useMemo(() => prototype
    ? careerData.nodes.filter((chapter) => Object.hasOwn(harbors, chapter.id))
    : careerData.nodes, [careerData, prototype]);
  const firstId = chapters[0]?.id ?? null;
  const [activeId, setActiveId] = useState<string | null>(firstId);
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const destinationRef = useRef<string | null>(null);
  destinationRef.current = destinationId;
  const [dockedId, setDockedId] = useState<string | null>(null);
  const [showStory, setShowStory] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(firstId);
  const [viewMode, setViewMode] = useState<'follow' | 'map'>('follow');
  const [controls, setControls] = useState<Controls>(idleControls);
  const touches = useRef(new Map<number, Direction>());
  const stopControls = useCallback(() => {
    touches.current.clear();
    setControls(idleControls);
  }, []);
  const [boatPosition, setBoatPosition] = useState(() => {
    if (prototype) return { x: -14, z: 21 };
    const first = firstId ? positions[firstId] : undefined;
    return { x: (first?.x ?? 0) - 8, z: (first?.z ?? 0) + 5 };
  });
  const positionUpdate = useRef(0);
  const chapterById = useMemo(() => new Map(chapters.map((chapter) => [chapter.id, chapter])), [chapters]);
  const activeChapter = activeId ? chapterById.get(activeId) : undefined;
  const previewChapter = previewId ? chapterById.get(previewId) : activeChapter;
  const activeIndex = chapters.findIndex((chapter) => chapter.id === activeId);
  const visited = useRef(new Set<string>());
  const [visitedCount, setVisitedCount] = useState(visited.current.size);
  const statusText = destinationId && chapterById.has(destinationId)
    ? 'Sailing to ' + chapterById.get(destinationId)?.label
    : dockedId && chapterById.has(dockedId)
      ? 'Near ' + chapterById.get(dockedId)?.label
      : '';

  const chooseIsland = useCallback((id: string) => {
    stopControls();
    setActiveId(id);
    setPreviewId(id);
    const readHere = sceneFailed || dockedId === id;
    setShowStory(readHere);
    setDestinationId(readHere ? null : id);
    setViewMode('follow');
  }, [dockedId, sceneFailed, stopControls]);

  const onSceneError = useCallback(() => {
    setSceneFailed(true);
    setViewMode('follow');
    if (destinationRef.current) setShowStory(true);
    setDestinationId(null);
    setDockedId(null);
  }, []);

  const onArrive = useCallback((id: string) => {
    if (destinationRef.current && destinationRef.current !== id) return;
    stopControls();
    setDockedId(id);
    setActiveId(id);
    setPreviewId(id);
    setDestinationId((current) => current === id ? null : current);
    setShowStory(true);
    if (!visited.current.has(id)) {
      visited.current.add(id);
      setVisitedCount(visited.current.size);
    }
  }, [stopControls]);

  const onPosition = useCallback((x: number, z: number) => {
    const now = Date.now();
    if (now - positionUpdate.current < 120) return;
    positionUpdate.current = now;
    setBoatPosition({ x, z });
    setDockedId((current) => {
      const island = current ? positions[current] : undefined;
      if (!island) return current;
      const distance = Math.hypot(x - island.x, z - island.z - (prototype ? 11.65 : 0));
      return distance > (prototype ? 3.7 : 13) ? null : current;
    });
  }, [positions, prototype]);
  const onManual = useCallback(() => {
    setDestinationId(null);
    if (prototype) setShowStory(false);
  }, [prototype]);

  // A second finger can turn while the first one holds the throttle.
  const releaseControl = useCallback(({ pointerId }: React.PointerEvent<HTMLButtonElement>) => {
    const held = touches.current;
    const direction = held.get(pointerId);
    if (!direction) return;
    held.delete(pointerId);
    if (![...held.values()].includes(direction)) {
      setControls((current) => ({ ...current, [direction]: false }));
    }
  }, []);

  useEffect(() => {
    const orientation = window.matchMedia('(orientation: portrait)');
    window.addEventListener('blur', stopControls);
    window.addEventListener('pagehide', stopControls);
    orientation.addEventListener('change', stopControls);
    document.addEventListener('visibilitychange', stopControls);
    return () => {
      window.removeEventListener('blur', stopControls);
      window.removeEventListener('pagehide', stopControls);
      orientation.removeEventListener('change', stopControls);
      document.removeEventListener('visibilitychange', stopControls);
    };
  }, [stopControls]);

  const mapExtent = useMemo(() => {
    const coordinates = chapters.map((chapter) => positions[chapter.id]).filter((value): value is { x: number; z: number } => Boolean(value));
    const xs = coordinates.map((position) => position.x);
    const zs = coordinates.map((position) => position.z);
    return {
      minX: Math.min(...xs, boatPosition.x) - 16,
      maxX: Math.max(...xs, boatPosition.x) + 16,
      minZ: Math.min(...zs, boatPosition.z) - 16,
      maxZ: Math.max(...zs, boatPosition.z) + 16,
    };
  }, [chapters, positions, boatPosition.x, boatPosition.z]);
  const mapPoint = useCallback((x: number, z: number) => ({
    left: (((x - mapExtent.minX) / (mapExtent.maxX - mapExtent.minX)) * 100) + '%',
    top: (((z - mapExtent.minZ) / (mapExtent.maxZ - mapExtent.minZ)) * 100) + '%',
  }), [mapExtent]);

  return (
    <div className={'career-odyssey-wrapper' + (viewMode === 'map' ? ' is-map-view' : '') + (showStory ? ' is-story-open' : '') + (prototype ? ' co-passage' : '')}>
      <div className="co-world" role="region" tabIndex={0} aria-labelledby="co-world-heading" aria-describedby="co-world-instructions">
        <span id="co-world-heading" className="sr-only">Career archipelago</span>
        <p id="co-world-instructions" className="sr-only">Steer the boat with W, A, S, D or the arrow keys while the sea is focused. Select an island to sail there and read its story.</p>
        <ErrorBoundary fallback={<WorldFallback />} onError={onSceneError}>
          <Suspense fallback={<div className="co-load-screen" role="status">Charting the archipelago…</div>}>
            {ready && <Scene
              reading={showStory}
              destinationId={destinationId}
              activeId={activeId}
              viewMode={viewMode}
              controls={controls}
              onSelect={chooseIsland}
              onArrive={onArrive}
              onManual={onManual}
              onPosition={onPosition}
            />}
          </Suspense>
        </ErrorBoundary>
      </div>

      <header className="co-header">
        <div className="co-header__copy">
          <h1>Career Odyssey</h1>
          {prototype ? <p><a href="/career-odyssey" data-astro-reload>Explore all seven islands →</a></p>
            : <p>Seven islands. One winding passage through design, teams, and the work of making things.</p>}
        </div>
        {!sceneFailed && <div className="co-header__actions">
          <button className="co-icon-button" type="button" onClick={() => {
            stopControls();
            setViewMode((current) => current === 'map' ? 'follow' : 'map');
          }} aria-pressed={viewMode === 'map'} aria-label={viewMode === 'map' ? 'Return to boat view' : 'View the whole archipelago'} title={viewMode === 'map' ? 'Boat view' : 'Map view'}>
            {viewMode === 'map' ? <CompassIcon /> : <MapIcon />}
            <span>{viewMode === 'map' ? 'Boat view' : 'Map view'}</span>
          </button>
        </div>}
      </header>

      <div className={'co-voyage-status' + (statusText ? '' : ' is-empty')} role="status" aria-live="polite">
        {statusText && <span className="co-voyage-status__mark" aria-hidden="true" />}
        {statusText}
      </div>

      <nav className="co-map" aria-label="Choose a career island">
        <div className="co-map__top"><span>{prototype ? 'First passage' : 'Chart the voyage'}</span>{!sceneFailed && <span>{visitedCount} / {chapters.length} visited</span>}</div>
        <div className="co-map__field" onMouseLeave={() => setPreviewId(activeId)}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={chapters.map((chapter) => {
              const position = positions[chapter.id];
              if (!position) return '';
              const mapped = mapPoint(position.x, position.z);
              return parseFloat(mapped.left) + ',' + parseFloat(mapped.top);
            }).join(' ')} />
          </svg>
          {chapters.map((chapter, index) => {
            const position = positions[chapter.id];
            if (!position) return null;
            return <button
              key={chapter.id}
              type="button"
              className={'co-map__island' + (activeId === chapter.id ? ' is-active' : '')}
              style={mapPoint(position.x, position.z)}
              onClick={() => chooseIsland(chapter.id)}
              onPointerUp={(event) => {
                // A second finger doesn't generate a click while the first is steering.
                if (event.pointerType !== 'touch' || event.isPrimary || !touches.current.size) return;
                const hit = document.elementFromPoint(event.clientX, event.clientY);
                if (event.currentTarget.contains(hit)) chooseIsland(chapter.id);
              }}
              onMouseEnter={() => setPreviewId(chapter.id)}
              onFocus={() => setPreviewId(chapter.id)}
              onBlur={() => setPreviewId(activeId)}
              aria-current={activeId === chapter.id ? 'location' : undefined}
              aria-label={(sceneFailed ? 'Read about ' : 'Sail to ') + chapter.label + ', ' + chapter.dateRange}
              title={chapter.label}
            >{String(index + 1).padStart(2, '0')}{prototype && <span>{chapter.label}</span>}</button>;
          })}
          {!sceneFailed && <span className="co-map__boat" style={mapPoint(boatPosition.x, boatPosition.z)} aria-hidden="true" />}
        </div>
        <div className="co-map__preview" aria-live="polite">
          <span>{previewChapter?.label ?? 'Choose an island'}</span>
          <span>{previewChapter?.dateRange ?? '2008–today'}</span>
        </div>
      </nav>

      {!sceneFailed && <div className="co-pilot" aria-label="Boat controls">
        <p className={prototype ? 'co-keys' : 'sr-only'}>Steer with WASD or arrows</p>
        <div className="co-pilot__buttons">
          {(['left', 'forward', 'backward', 'right'] as Direction[]).map((direction) => (
            <button
              key={direction}
              type="button"
              className={'co-pilot__button co-pilot__button--' + direction}
              aria-label={'Steer ' + direction}
              data-held={controls[direction] || undefined}
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                touches.current.set(event.pointerId, direction);
                setControls((current) => ({ ...current, [direction]: true }));
                onManual();
              }}
              onPointerUp={releaseControl}
              onPointerCancel={releaseControl}
              onLostPointerCapture={releaseControl}
              onBlur={stopControls}
            >
              <ArrowIcon direction={direction} />
            </button>
          ))}
        </div>
      </div>}

      {showStory && activeChapter ? (
        <aside className="co-story" aria-labelledby="co-story-title" aria-live={prototype ? 'polite' : undefined}>
          <div className="co-story__topline">
            <span>Island {String(activeIndex + 1).padStart(2, '0')} / {String(chapters.length).padStart(2, '0')}</span>
            <button type="button" className="co-story__close" onClick={() => setShowStory(false)} aria-label="Close island story">×</button>
          </div>
          {activeChapter.image && (
            <img className="co-story__image" src={activeChapter.image} alt="" loading="lazy" decoding="async" />
          )}
          <div className="co-story__body">
            <div className="co-story__title-row"><h2 id="co-story-title">{activeChapter.label}</h2><span>{activeChapter.dateRange}</span></div>
            {activeChapter.role && <p className="co-story__role">{activeChapter.role}</p>}
            <p className="co-story__text">{activeChapter.story ?? activeChapter.description}</p>
            {activeChapter.workedWith?.map(person => (
              <p key={person.name} className="co-story__text">
                Worked with {person.url ? <a href={person.url}>{person.name}</a> : person.name}
              </p>
            ))}
            {activeChapter.motif && <p className="co-story__motif">{activeChapter.motif}</p>}
            <div className="co-story__links">
              {activeChapter.caseStudy && <a href={activeChapter.caseStudy}>Read the full story <span aria-hidden="true">↗</span></a>}
              {activeChapter.link && <a href={activeChapter.link}>{activeChapter.sourceLabel ?? 'Learn more'} <span aria-hidden="true">↗</span></a>}
              {activeIndex < chapters.length - 1 && <button type="button" onClick={() => chooseIsland(chapters[activeIndex + 1].id)}>Next island <span aria-hidden="true">→</span></button>}
            </div>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
