import { describe, expect, it } from 'vitest';
import { marksStorageKey, readStylusMarks, saveStylusMarks } from '../src/utils/stylusMarks';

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
});
