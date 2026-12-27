import { describe, expect, it } from 'vitest';
import {
  buildDiscussEmbedUrl,
  buildDiscussLoveApiPath,
  discussPostIdFromPathname,
  joinUrlPath,
} from '../src/utils/commentsEmbed';

describe('comments embed path helpers (PCD-325)', () => {
  const sample = '/writing/optimizing-for-agents';

  it('strips leading slash from pathname for discuss postId', () => {
    expect(discussPostIdFromPathname(sample)).toBe('writing/optimizing-for-agents');
    expect(discussPostIdFromPathname('writing/optimizing-for-agents')).toBe('writing/optimizing-for-agents');
    expect(discussPostIdFromPathname('/writing/optimizing-for-agents/')).toBe('writing/optimizing-for-agents');
  });

  it('joins API path segments with exactly one slash', () => {
    expect(joinUrlPath('/api/posts', 'writing', 'slug', 'love')).toBe('/api/posts/writing/slug/love');
    expect(joinUrlPath('/api/posts', '/writing/slug/', 'love')).toBe('/api/posts/writing/slug/love');
    expect(buildDiscussLoveApiPath(sample)).toBe('/api/posts/writing/optimizing-for-agents/love');
    expect(buildDiscussLoveApiPath(sample)).not.toMatch(/\/\//);
  });

  it('builds embed URL with normalized postId query', () => {
    const url = buildDiscussEmbedUrl('https://astro-discuss--dh-design.replit.app', sample);
    expect(url).toBe(
      'https://astro-discuss--dh-design.replit.app/embed?postId=writing%2Foptimizing-for-agents',
    );
  });
});