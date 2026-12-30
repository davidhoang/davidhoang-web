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

export interface StylusTextHighlight {
  tool: 'highlight';
  text: {
    /** Structural path from #main-content to the prose container. */
    path: number[];
    start: number;
    end: number;
    quote: string;
    prefix: string;
    suffix: string;
    note?: string;
  };
}

export type StylusMark = StylusStroke | StylusTextHighlight;

export function isTextHighlight(mark: StylusMark): mark is StylusTextHighlight {
  return 'text' in mark;
}

export const MAX_MARKS = 100;
export const MAX_POINTS_PER_STROKE = 1200;
export const MAX_HIGHLIGHT_LENGTH = 3000;
export const MAX_HIGHLIGHT_NOTE_LENGTH = 2000;
const STORAGE_PREFIX = 'dh-stylus-marks:v1:';

export function marksStorageKey(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  return `${STORAGE_PREFIX}${encodeURIComponent(path)}`;
}

export function findTextQuote(
  content: string,
  anchor: StylusTextHighlight['text'],
): { start: number; end: number } | null {
  const { start, end, quote, prefix, suffix } = anchor;
  if (!quote) return null;
  if (content.slice(start, end) === quote) return { start, end };
  let best: { start: number; end: number; context: number; distance: number } | null = null;
  for (let at = content.indexOf(quote); at !== -1; at = content.indexOf(quote, at + 1)) {
    const before = content.slice(Math.max(0, at - prefix.length), at);
    const after = content.slice(at + quote.length, at + quote.length + suffix.length);
    let prefixMatch = 0;
    while (prefixMatch < prefix.length && prefix[prefix.length - 1 - prefixMatch] === before[before.length - 1 - prefixMatch]) prefixMatch += 1;
    let suffixMatch = 0;
    while (suffixMatch < suffix.length && suffix[suffixMatch] === after[suffixMatch]) suffixMatch += 1;
    const context = prefixMatch + suffixMatch;
    const distance = Math.abs(at - start);
    if (!best || context > best.context || (context === best.context && distance < best.distance)) {
      best = { start: at, end: at + quote.length, context, distance };
    }
  }
  return best && { start: best.start, end: best.end };
}

export function readStylusMarks(storage: Pick<Storage, 'getItem'>, pathname: string): StylusMark[] {
  try {
    const raw = storage.getItem(marksStorageKey(pathname));
    if (!raw || raw.length > 5_000_000) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.slice(-MAX_MARKS).flatMap((value): StylusMark[] => {
      if (!value || typeof value !== 'object') return [];
      const stroke = value as Record<string, unknown>;
      if (stroke.tool === 'highlight' && stroke.text && typeof stroke.text === 'object') {
        const text = stroke.text as Record<string, unknown>;
        if (!Array.isArray(text.path) || text.path.length > 24 ||
            !text.path.every((index) => Number.isInteger(index) && index >= 0 && index < 10_000) ||
            !Number.isSafeInteger(text.start) || !Number.isSafeInteger(text.end) ||
            (text.start as number) < 0 || (text.end as number) <= (text.start as number) ||
            (text.end as number) > 2_000_000 ||
            typeof text.quote !== 'string' || !text.quote.length || text.quote.length > MAX_HIGHLIGHT_LENGTH ||
            typeof text.prefix !== 'string' || text.prefix.length > 64 ||
            typeof text.suffix !== 'string' || text.suffix.length > 64) return [];
        return [{ tool: 'highlight', text: {
          path: text.path as number[], start: text.start as number, end: text.end as number,
          quote: text.quote, prefix: text.prefix, suffix: text.suffix,
          ...(typeof text.note === 'string' && text.note.length <= MAX_HIGHLIGHT_NOTE_LENGTH
            ? { note: text.note } : {}),
        } }];
      }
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
  strokes: StylusMark[],
): boolean {
  try {
    const key = marksStorageKey(pathname);
    if (strokes.length) storage.setItem(key, JSON.stringify(strokes.slice(-MAX_MARKS)));
    else storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
