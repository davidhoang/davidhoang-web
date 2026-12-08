import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../src/pages/api/newsletter-subscribe';
import { subscribeEmailToProofOfConcept } from '../src/utils/newsletterSubscribe';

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

    const response = await POST({
      request: new Request('https://www.davidhoang.com/api/newsletter-subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bad@example.invalid' }),
      }),
    } as Parameters<typeof POST>[0]);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, errors: ['Please enter a valid email'] });
  });
});