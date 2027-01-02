/**
 * Paid Substack subscribe URL with optional coupon query param.
 *
 * TODO(newsletter-funnel): David — set `NEWSLETTER_PAID_COUPON_CODE` to the live Substack
 * coupon slug (appears as `?coupon=` on the paid subscribe URL). Until then production builds
 * omit the paid-offer block; local dev still shows the placeholder copy on `/newsletter`.
 */
export const NEWSLETTER_PAID_SUBSCRIBE_BASE = 'https://www.proofofconcept.pub/subscribe';

/** Substack coupon code, or null while the discount link is not configured. */
export const NEWSLETTER_PAID_COUPON_CODE: string | null = null;

export function getNewsletterPaidSubscribeHref(): string {
  if (!NEWSLETTER_PAID_COUPON_CODE) {
    return NEWSLETTER_PAID_SUBSCRIBE_BASE;
  }
  const url = new URL(NEWSLETTER_PAID_SUBSCRIBE_BASE);
  url.searchParams.set('coupon', NEWSLETTER_PAID_COUPON_CODE);
  return url.href;
}

export const NEWSLETTER_PAID_OFFER_CONFIGURED = NEWSLETTER_PAID_COUPON_CODE !== null;