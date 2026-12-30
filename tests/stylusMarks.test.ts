import { describe, expect, it } from 'vitest';
import { findTextQuote, marksStorageKey, readStylusMarks, saveStylusMarks, type StylusTextHighlight } from '../src/utils/stylusMarks';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
}

describe('stylus marks', () => {
  it('keeps marks on their page across reads and removes them when cleared', () => {
    const storage = memoryStorage();
    const marks = [{
      tool: 'highlight' as const,
      points: [{ x: 24, y: 60, pressure: 0.5 }],
      anchor: { path: [0, 2, 1], x: 10, y: 42 },
    }];
    expect(saveStylusMarks(storage, '/writing/example/', marks)).toBe(true);
    expect(readStylusMarks(storage, '/writing/example')).toEqual(marks);
    expect(readStylusMarks(storage, '/writing/another')).toEqual([]);
    expect(saveStylusMarks(storage, '/writing/example', [])).toBe(true);
    expect(readStylusMarks(storage, '/writing/example')).toEqual([]);
  });

  it('ignores malformed cached points and storage errors', () => {
    const storage = memoryStorage();
    storage.setItem(marksStorageKey('/'), JSON.stringify([
      { tool: 'highlight', points: [{ x: 1, y: 2, pressure: 4 }, { x: 'bad', y: 3 }],
        anchor: { path: [-1], x: 0, y: 0 } },
      { tool: 'unknown', points: [{ x: 1, y: 2 }] },
    ]));
    expect(readStylusMarks(storage, '/')).toEqual([
      { tool: 'highlight', points: [{ x: 1, y: 2, pressure: 1 }] },
    ]);
    const blocked = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    expect(readStylusMarks(blocked, '/')).toEqual([]);
    expect(saveStylusMarks(blocked, '/', [])).toBe(false);
  });

  it('stores text highlights alongside older ink marks and ignores malformed selections', () => {
    const storage = memoryStorage();
    const text: StylusTextHighlight = {
      tool: 'highlight',
      text: { path: [1, 2], start: 8, end: 21, quote: 'selected text', prefix: 'before ', suffix: ' after', note: 'Remember this.' },
    };
    const ink = { tool: 'highlight' as const, points: [{ x: 10, y: 20, pressure: 0.5 }] };
    expect(saveStylusMarks(storage, '/writing/example', [ink, text])).toBe(true);
    expect(readStylusMarks(storage, '/writing/example')).toEqual([ink, text]);
    storage.setItem(marksStorageKey('/writing/example'), JSON.stringify([
      text,
      { tool: 'highlight', text: { ...text.text, start: -1 } },
      { tool: 'highlight', text: { ...text.text, path: [1, -1] } },
    ]));
    expect(readStylusMarks(storage, '/writing/example')).toEqual([text]);
  });

  it('reattaches a selected quote after earlier article text changes', () => {
    const anchor: StylusTextHighlight['text'] = {
      path: [], start: 14, end: 28, quote: 'important text', prefix: 'Before this: ', suffix: ' continues.',
    };
    expect(findTextQuote('Before this: important text continues.', anchor)).toEqual({ start: 13, end: 27 });
    const changed = 'Another important text appears. Before this: important text continues.';
    expect(findTextQuote(changed, anchor)).toEqual({ start: 45, end: 59 });
    const movedFar = 'Another important text appears. ' + 'filler '.repeat(2000) +
      'Before this: important text continues.';
    const movedStart = movedFar.lastIndexOf('important text');
    expect(findTextQuote(movedFar, anchor)).toEqual({ start: movedStart, end: movedStart + 14 });
    expect(findTextQuote('The passage was removed.', anchor)).toBeNull();
  });
});
