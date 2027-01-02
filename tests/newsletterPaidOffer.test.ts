import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEWSLETTER_PAID_OFFER_CONFIGURED } from '../src/data/newsletterPaidOffer';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('/newsletter paid offer (PCD-386)', () => {
  it('gates the paid-offer section on configure or dev', () => {
    const page = readFileSync(join(process.cwd(), 'src/pages/newsletter.astro'), 'utf8');
    expect(page).toMatch(/showNewsletterPaidOfferSection/);
    expect(page).toMatch(/import\.meta\.env\.DEV/);
  });

  it('omits unconfigured paid-offer placeholder from production HTML', () => {
    if (NEWSLETTER_PAID_OFFER_CONFIGURED) {
      return;
    }
    const htmlPath = join(process.cwd(), 'dist/client/newsletter/index.html');
    if (!existsSync(htmlPath)) {
      if (assertBuild) {
        throw new Error(`Expected ${htmlPath}. Run npm run build first.`);
      }
      return;
    }
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).not.toMatch(/Paid offer placeholder/i);
    expect(html).not.toContain('newsletter-paid-offer__placeholder');
    expect(html).not.toContain('id="paid-offer-heading"');
  });
});