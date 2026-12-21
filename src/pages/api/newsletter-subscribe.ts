import type { APIRoute } from 'astro';
import { subscribeEmailToProofOfConcept, type NewsletterSubscribeResult } from '../../utils/newsletterSubscribe';

export const prerender = false;

const json = (body: NewsletterSubscribeResult, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });

type ReadEmailResult = { ok: true; email: string | null } | { ok: false; errors: string[] };

const invalidBodyMessage = 'Send JSON or form data with an email field.';

async function readEmail(request: Request): Promise<ReadEmailResult> {
  const contentType = request.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return { ok: false, errors: [invalidBodyMessage] };
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, errors: [invalidBodyMessage] };
    }

    const email = (payload as { email?: unknown }).email;
    return { ok: true, email: typeof email === 'string' ? email : null };
  }

  if (
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data')
  ) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return { ok: false, errors: [invalidBodyMessage] };
    }

    const value = form.get('email');
    return { ok: true, email: typeof value === 'string' ? value : null };
  }

  if (!contentType.trim()) {
    return { ok: false, errors: [invalidBodyMessage] };
  }

  return { ok: false, errors: [invalidBodyMessage] };
}

function statusForResult(result: NewsletterSubscribeResult): number {
  if (result.ok) {
    return 200;
  }
  if (result.code === 'UPSTREAM_UNAVAILABLE') {
    return 503;
  }
  return 400;
}

export const POST: APIRoute = async ({ request }) => {
  const parsed = await readEmail(request);
  if (!parsed.ok) {
    return json({ ok: false, errors: parsed.errors }, 400);
  }

  const result = await subscribeEmailToProofOfConcept(parsed.email ?? '');
  return json(result, statusForResult(result));
};