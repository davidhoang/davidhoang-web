import type { APIRoute } from 'astro';
import { subscribeEmailToProofOfConcept } from '../../utils/newsletterSubscribe';

export const prerender = false;

async function readEmail(request: Request): Promise<string | null> {
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const payload = (await request.json()) as { email?: unknown };
    return typeof payload.email === 'string' ? payload.email : null;
  }

  const form = await request.formData();
  const value = form.get('email');
  return typeof value === 'string' ? value : null;
}

export const POST: APIRoute = async ({ request }) => {
  const email = await readEmail(request);
  const result = await subscribeEmailToProofOfConcept(email ?? '');

  const status = result.ok ? 200 : 400;
  return new Response(JSON.stringify(result), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
};