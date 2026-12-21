import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../src/pages/api/newsletter-subscribe';
import { subscribeEmailToProofOfConcept } from '../src/utils/newsletterSubscribe';

const API_URL = 'https://www.davidhoang.com/api/newsletter-subscribe';
const INVALID_BODY = { ok: false, errors: ['Send JSON or form data with an email field.'] };

type PostContext = Parameters<typeof POST>[0];

function postRequest(init: RequestInit) {
  return POST({ request: new Request(API_URL, { method: 'POST', ...init }) } as PostContext);
}

describe('subscribeEmailToProofOfConcept', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns validation message for empty email', async () => {
    const result = await subscribeEmailToProofOfConcept('   ');
    expect(result).toEqual({ ok: false, errors: ['Enter your email address.'] });
  });

  it('surfaces Substack error messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            errors: [{ msg: 'Please enter a valid email' }, { msg: 'We were unable to validate your email domain' }],
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const result = await subscribeEmailToProofOfConcept('bad@example.invalid');
    expect(result).toEqual({
      ok: false,
      errors: ['Please enter a valid email', 'We were unable to validate your email domain'],
    });
  });

  it('treats upstream success as ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));

    const result = await subscribeEmailToProofOfConcept('reader@example.com');
    expect(result).toEqual({ ok: true });
  });

  it('returns structured failure when upstream fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    const result = await subscribeEmailToProofOfConcept('reader@example.com');
    expect(result).toEqual({
      ok: false,
      errors: ['Something went wrong. Try again in a moment.'],
      code: 'UPSTREAM_UNAVAILABLE',
    });
  });
});

describe('POST /api/newsletter-subscribe', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns JSON error payloads without redirecting', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ errors: [{ msg: 'Please enter a valid email' }] }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const response = await postRequest({
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bad@example.invalid' }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, errors: ['Please enter a valid email'] });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('accepts valid form-urlencoded bodies', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));

    const response = await postRequest({
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'email=reader%40example.com',
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('returns 400 for malformed JSON', async () => {
    const response = await postRequest({
      headers: { 'Content-Type': 'application/json' },
      body: '{not-json',
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(INVALID_BODY);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns 400 for null JSON', async () => {
    const response = await postRequest({
      headers: { 'Content-Type': 'application/json' },
      body: 'null',
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(INVALID_BODY);
  });

  it('returns 400 for unsupported content-type', async () => {
    const response = await postRequest({
      headers: { 'Content-Type': 'text/plain' },
      body: 'reader@example.com',
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(INVALID_BODY);
  });

  it('returns 400 when content-type is missing', async () => {
    const response = await postRequest({ body: 'email=reader%40example.com' });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(INVALID_BODY);
  });

  it('returns 503 when upstream fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

    const response = await postRequest({
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'reader@example.com' }),
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      ok: false,
      errors: ['Something went wrong. Try again in a moment.'],
      code: 'UPSTREAM_UNAVAILABLE',
    });
  });
});