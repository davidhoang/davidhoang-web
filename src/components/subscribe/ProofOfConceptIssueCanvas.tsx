import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from 'react';
import '@/styles/uselayouts-tailwind.css';
import type { GridItem, LiquidGlassInfiniteGridProps } from '@/components/infinite-grid';
import { afterLcpOrTimeout, scheduleIdleWork } from '@/utils/deferUntilAfterLcp';
import {
  POC_CANVAS_ISSUES_URL,
  type ProofOfConceptCanvasIssue,
} from '@/utils/proofOfConceptIssues';

type InfiniteGridComponent = ComponentType<LiquidGlassInfiniteGridProps>;

type Props = {
  issues: ProofOfConceptCanvasIssue[];
};

function isCanvasIssue(value: unknown): value is ProofOfConceptCanvasIssue {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === 'number' &&
    typeof row.title === 'string' &&
    (row.subtitle === null || typeof row.subtitle === 'string') &&
    typeof row.coverImage === 'string' &&
    typeof row.url === 'string'
  );
}

function subscribeReducedMotion(onStoreChange: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', onStoreChange);
  return () => mq.removeEventListener('change', onStoreChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function CanvasPlaceholder() {
  return (
    <div
      className="poc-infinite-grid poc-canvas-ssr-placeholder h-full w-full bg-[var(--color-bg)]"
      aria-hidden="true"
    />
  );
}

export function ProofOfConceptIssueLinkList({ issues }: { issues: ProofOfConceptCanvasIssue[] }) {
  return (
    <details className="poc-canvas-issue-details">
      <summary className="poc-canvas-issue-details__summary">
        Browse issues by title (keyboard)
      </summary>
      <ul className="poc-canvas-issue-links">
        {issues.map((issue) => (
          <li key={issue.id}>
            <a href={issue.url} target="_blank" rel="noopener noreferrer">
              {issue.title}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

function ProofOfConceptIssueCanvasStage({ issues }: Props) {
  const [LiquidGlassInfiniteGrid, setLiquidGlassInfiniteGrid] =
    useState<InfiniteGridComponent | null>(null);

  useEffect(() => {
    let cancelled = false;
    let cancelLcpWait: (() => void) | undefined;
    let cancelIdle: (() => void) | undefined;

    const loadGrid = () => {
      if (cancelled) return;
      void import('@/components/infinite-grid').then((mod) => {
        if (!cancelled) setLiquidGlassInfiniteGrid(() => mod.LiquidGlassInfiniteGrid);
      });
    };

    const uiRegression =
      typeof window !== 'undefined' && localStorage.getItem('dh-ui-regression') === '1';

    if (uiRegression) {
      loadGrid();
      return () => {
        cancelled = true;
      };
    }

    cancelLcpWait = afterLcpOrTimeout(
      () => {
        if (cancelled) return;
        cancelIdle = scheduleIdleWork(loadGrid);
      },
      0,
      6000,
    );

    return () => {
      cancelled = true;
      cancelLcpWait?.();
      cancelIdle?.();
    };
  }, []);

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const items = useMemo<GridItem[]>(
    () =>
      issues.map((issue) => ({
        id: issue.id,
        title: issue.title,
        subtitle: issue.subtitle ?? undefined,
        imageUrl: issue.coverImage,
        category: 'proof-of-concept',
      })),
    [issues],
  );

  const onItemClick = useCallback(
    (item: GridItem) => {
      const issue = issues.find((entry) => entry.id === item.id);
      if (!issue) return;
      window.open(issue.url, '_blank', 'noopener,noreferrer');
    },
    [issues],
  );

  if (items.length === 0) {
    return (
      <p className="poc-canvas-empty">
        Cover art from recent issues will appear here after the next archive sync.
      </p>
    );
  }

  // Infinite grid repeats issues in a 3×3 matrix; defer chunk + DOM until after LCP/idle.
  return (
    <div className="poc-canvas-shell relative h-full w-full">
      {!LiquidGlassInfiniteGrid ? (
        <CanvasPlaceholder />
      ) : (
        <LiquidGlassInfiniteGrid
          items={items}
          columns={3}
          gapVw={2}
          cardWidthVw={22}
          enableLiquidBlobs={!reducedMotion}
          lazyLoadCoverImages
          coverIntrinsicWidth={600}
          coverIntrinsicHeight={600}
          onItemClick={onItemClick}
          className="poc-infinite-grid !min-h-0 !h-full !bg-[var(--color-bg)]"
          cardClassName="poc-infinite-grid__card"
          aria-label="Proof of Concept issues with cover art — drag or scroll to explore"
        />
      )}
    </div>
  );
}

/** One island for stage + keyboard link list. Issue data loads from public JSON so HTML stays small. */
export default function ProofOfConceptSubscribeCanvas() {
  const [issues, setIssues] = useState<ProofOfConceptCanvasIssue[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetch(POC_CANVAS_ISSUES_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`PoC canvas data ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((data) => {
        if (cancelled) return;
        if (!Array.isArray(data) || !data.every(isCanvasIssue)) {
          throw new Error('PoC canvas data invalid');
        }
        setIssues(data);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loadFailed) {
    return (
      <p className="poc-canvas-empty">
        Cover art from recent issues will appear here after the next archive sync.
      </p>
    );
  }

  if (!issues) {
    return (
      <div className="subscribe-poc-canvas__stage">
        <CanvasPlaceholder />
      </div>
    );
  }

  return (
    <>
      <div className="subscribe-poc-canvas__stage">
        <ProofOfConceptIssueCanvasStage issues={issues} />
      </div>
      <ProofOfConceptIssueLinkList issues={issues} />
    </>
  );
}
