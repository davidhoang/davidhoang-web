const SUBSTACK_FREE_SUBSCRIBE_URL = 'https://www.proofofconcept.pub/api/v1/free';

export type NewsletterSubscribeResult =
  | { ok: true }
  | { ok: false; errors: string[]; code?: 'UPSTREAM_UNAVAILABLE' };

function parseSubstackErrors(body: string): string[] {
  try {
    const parsed = JSON.parse(body) as { errors?: Array<{ msg?: string }> };
    const messages = parsed.errors?.map((entry) => entry.msg?.trim()).filter(Boolean) as string[] | undefined;
    if (messages?.length) {
      return [...new Set(messages)];
    }
  } catch {
    // Substack occasionally returns non-JSON bodies on failure.
  }
  return ['Something went wrong. Try again in a moment.'];
}

export async function subscribeEmailToProofOfConcept(email: string): Promise<NewsletterSubscribeResult> {
  const normalized = email.trim();
  if (!normalized) {
    return { ok: false, errors: ['Enter your email address.'] };
  }

  let response: Response;
  try {
    response = await fetch(SUBSTACK_FREE_SUBSCRIBE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json, text/plain, */*',
      },
      body: new URLSearchParams({ email: normalized }),
    });
  } catch {
    return {
      ok: false,
      errors: ['Something went wrong. Try again in a moment.'],
      code: 'UPSTREAM_UNAVAILABLE',
    };
  }

  if (response.ok) {
    return { ok: true };
  }

  const body = await response.text();
  return { ok: false, errors: parseSubstackErrors(body) };
}