import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import bioContent from '../content/bio.md?raw';
import { parseBioMarkdown } from '../utils/aboutBioMarkdown';
import { resolveBioPreviews } from '../utils/aboutLinkPreviews';

export const prerender = true;

// Only the destinations in the published Markdown get a preview.
export const GET: APIRoute = async () => {
  const { links } = parseBioMarkdown(bioContent);
  const posts = await getCollection('writing', post => !post.data.draft);
  const writing = new Map(posts.map(post => [`/writing/${post.id}`, post.data]));
  return Response.json(await resolveBioPreviews(links, writing));
};
