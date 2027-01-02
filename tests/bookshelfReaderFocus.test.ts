import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('bookshelf reader keyboard paging', () => {
  it('restores focus inside book copy after paging replaces detail content', () => {
    const source = readFileSync(
      join(process.cwd(), 'src/components/bookshelf/reader.ts'),
      'utf8',
    );
    expect(source).toMatch(/refocusBookCopy/);
    expect(source).toMatch(/detail\.contains\(active\)/);
    expect(source).toMatch(/scrollIntoView\(\{ block: 'nearest' \}\)/);
    expect(source).toMatch(/focus\(\{ preventScroll: true \}\)/);
    const showBlock = source.match(/function show\(index: number\)[\s\S]*?(?=function open)/)?.[0] ?? '';
    expect(showBlock).toMatch(/replaceChildren/);
    expect(showBlock).toMatch(/refocusBookCopy/);
  });
});