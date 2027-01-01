import { describe, expect, it } from 'vitest';
import { noteMatchesIndexSearch } from '../src/utils/notesIndexSearch';

describe('noteMatchesIndexSearch', () => {
  const fields = {
    title: 'interface patterns',
    description: 'notes on layout',
    stageLabel: 'sketching',
  };

  it('matches empty query', () => {
    expect(noteMatchesIndexSearch('', fields)).toBe(true);
    expect(noteMatchesIndexSearch('   ', fields)).toBe(true);
  });

  it('matches title and description', () => {
    expect(noteMatchesIndexSearch('interface', fields)).toBe(true);
    expect(noteMatchesIndexSearch('layout', fields)).toBe(true);
  });

  it('matches stage label (e.g. Sketching)', () => {
    expect(noteMatchesIndexSearch('sketching', fields)).toBe(true);
    expect(noteMatchesIndexSearch('SKETCHING', fields)).toBe(true);
    expect(noteMatchesIndexSearch('evergreen', { ...fields, stageLabel: 'evergreen' })).toBe(
      true,
    );
  });

  it('rejects unrelated queries', () => {
    expect(noteMatchesIndexSearch('published', fields)).toBe(false);
  });
});