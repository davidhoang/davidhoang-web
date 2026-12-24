import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { buildGraph } from '../utils/writingGraph';

export const prerender = true;

/** Align with vercel.json Cache-Control for non-Vercel previews. */
const CACHE_CONTROL = 'public, max-age=3600, stale-while-revalidate=86400';

const isPublished = ({ data }: { data: { draft?: boolean } }) => !data.draft;

export const GET: APIRoute = async () => {
  const allPosts = await getCollection('writing', isPublished);
  const graph = buildGraph(
    allPosts.map((post) => ({ id: post.id, data: post.data, body: post.body })),
  );

  return new Response(JSON.stringify(graph), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': CACHE_CONTROL,
    },
  });
};