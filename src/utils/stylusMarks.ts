export type StylusTool = 'sketch' | 'highlight';

export interface StylusPoint {
  x: number;
  y: number;
  pressure: number;
}

export interface StylusStroke {
  tool: StylusTool;
  points: StylusPoint[];
  /** Structural path from #main-content, with its document position when drawn. */
  anchor?: { path: number[]; x: number; y: number };
}

export const MAX_STROKES = 100;
export const MAX_POINTS_PER_STROKE = 1200;
const STORAGE_PREFIX = 'dh-stylus-marks:v1:';

export function marksStorageKey(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  return `${STORAGE_PREFIX}${encodeURIComponent(path)}`;
}

export function readStylusMarks(storage: Pick<Storage, 'getItem'>, pathname: string): StylusStroke[] {
  try {
    const raw = storage.getItem(marksStorageKey(pathname));
    if (!raw || raw.length > 5_000_000) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.slice(-MAX_STROKES).flatMap((value): StylusStroke[] => {
      if (!value || typeof value !== 'object') return [];
      const stroke = value as Record<string, unknown>;
      if ((stroke.tool !== 'sketch' && stroke.tool !== 'highlight') || !Array.isArray(stroke.points)) return [];
      const points = stroke.points.slice(0, MAX_POINTS_PER_STROKE).flatMap((point): StylusPoint[] => {
        if (!point || typeof point !== 'object') return [];
        const p = point as Record<string, unknown>;
        if (typeof p.x !== 'number' || typeof p.y !== 'number' ||
            !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
            Math.abs(p.x) > 100_000 || Math.abs(p.y) > 100_000) return [];
        return [{
          x: p.x,
          y: p.y,
          pressure: typeof p.pressure === 'number' && Number.isFinite(p.pressure)
            ? Math.max(0, Math.min(1, p.pressure))
            : 0.5,
        }];
      });
      const candidate = stroke.anchor as Record<string, unknown> | undefined;
      const anchor = candidate && Array.isArray(candidate.path) && candidate.path.length <= 24 &&
        candidate.path.every((index) => Number.isInteger(index) && index >= 0 && index < 10_000) &&
        typeof candidate.x === 'number' && Number.isFinite(candidate.x) &&
        typeof candidate.y === 'number' && Number.isFinite(candidate.y)
        ? { path: candidate.path as number[], x: candidate.x, y: candidate.y }
        : undefined;
      return points.length ? [{ tool: stroke.tool, points, ...(anchor ? { anchor } : {}) }] : [];
    });
  } catch {
    return [];
  }
}

export function saveStylusMarks(
  storage: Pick<Storage, 'setItem' | 'removeItem'>,
  pathname: string,
  strokes: StylusStroke[],
): boolean {
  try {
    const key = marksStorageKey(pathname);
    if (strokes.length) storage.setItem(key, JSON.stringify(strokes.slice(-MAX_STROKES)));
    else storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
