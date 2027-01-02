import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shelves } from '../src/data/bookshelf';

const books = shelves.flatMap(shelf => shelf.books);

describe('bookshelf catalog', () => {
  it('gives every book a unique deep link, Goodreads edition and local cover', () => {
    const editions = books.map(book => {
      expect(book.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      const cover = new URL(`../src/assets/images/books/${book.slug}.webp`, import.meta.url);
      expect(existsSync(cover), book.slug).toBe(true);
      const id = book.goodreads.match(/^https:\/\/www\.goodreads\.com\/book\/show\/(\d+)/)?.[1];
      expect(id, book.slug).toBeDefined();
      return id;
    });
    expect(new Set(books.map(book => book.slug)).size).toBe(books.length);
    expect(new Set(editions).size).toBe(books.length);
  });

  it('reserves physical measurements for sourced print editions', () => {
    for (const book of books) {
      if (book.sizeMm) {
        expect(book.sizeSource, book.slug).toMatch(/^https?:\/\//);
        expect(book.format ?? '', book.slug).not.toMatch(/kindle|ebook|audiobook/i);
        for (const dimension of Object.values(book.sizeMm)) expect(dimension).toBeGreaterThan(0);
      } else {
        expect(book.format, book.slug).toBeTruthy();
      }
    }
  });
});
