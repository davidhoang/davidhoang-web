import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';

const url = new URL(process.env.UI_TEST_URL || 'http://127.0.0.1:4323');
assert.ok(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname),
  'UI_TEST_URL must point to an HTTP loopback server');

const signup = 'form[data-substack-signup]';
const article = '/writing/optimizing-for-agents/';
const lead = '.writing-post__prose > p:first-of-type';
let browser;

before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openPage(t, path, { colorScheme = 'light', width = 1440, touch = false } = {}) {
  const context = await browser.newContext({
    colorScheme,
    viewport: { width, height: 900 },
    hasTouch: touch,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  t.after(() => context.close());
  // These checks are read-only and must never submit to a provider or use third-party assets.
  await context.route('**/*', (route) => {
    const request = route.request();
    return new URL(request.url()).origin === url.origin && ['GET', 'HEAD'].includes(request.method())
      ? route.continue()
      : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  const response = await page.goto(new URL(path, url.origin).href, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, `${path} must render from the local build`);
  assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return page;
}

async function audit(t, page, selector, rules, state = 'resting') {
  const { violations, incomplete, passes } = await new AxeBuilder({ page }).include(selector).withRules(rules).analyze();
  const describe = (results) => results.flatMap(({ id, nodes }) =>
    nodes.map(({ target, failureSummary }) => `${id} on ${target.join(' > ')}: ${failureSummary}`),
  ).join('\n');
  if (incomplete.length) t.diagnostic(`Manual review needed (${state}, ${selector}):\n${describe(incomplete)}`);
  assert.equal(violations.length, 0, `${state}: ${describe(violations)}`);
  if (rules.includes('color-contrast')) {
    assert.ok([...passes, ...incomplete].some(({ id }) => id === 'color-contrast'),
      `axe did not evaluate color contrast on ${selector} (${state})`);
  }
}

for (const [colorScheme, width] of [['light', 1440], ['dark', 390]]) {
  test(`Subscribe labels, contrast and keyboard focus (${colorScheme}, ${width}px)`, { timeout: 30_000 }, async (t) => {
    const page = await openPage(t, '/newsletter/', { colorScheme, width, touch: width < 768 });
    const form = page.locator(signup);
    await form.waitFor();
    await audit(t, page, signup, ['button-name', 'label']);

    const email = form.getByRole('textbox', { name: /email/i });
    const button = form.getByRole('button', { name: 'Subscribe', exact: true });
    assert.equal(await button.innerText(), 'Subscribe', 'The visible label must agree with the accessible name');
    await button.scrollIntoViewIfNeeded();
    await audit(t, page, `${signup} button`, ['color-contrast']);

    if (width >= 768) {
      await button.hover();
      await audit(t, page, `${signup} button`, ['color-contrast'], 'hovered');
      await page.mouse.move(0, 0);
    }

    await email.focus();
    await page.keyboard.press('Tab');
    assert.equal(await button.evaluate((el) => {
      const { outlineStyle, outlineWidth } = getComputedStyle(el);
      return document.activeElement === el && el.matches(':focus-visible') &&
        outlineStyle !== 'none' && parseFloat(outlineWidth) > 0;
    }), true, 'Tab from the email field must show focus on Subscribe');

    await audit(t, page, `${signup} button`, ['color-contrast'], 'keyboard focused');
  });
}

test('Article lead loads its reading font and reflows with custom spacing (320px)', { timeout: 30_000 }, async (t) => {
  const page = await openPage(t, article, { width: 320 });
  const paragraph = page.locator(lead);
  await paragraph.waitFor();
  const { family, loaded, size } = await paragraph.evaluate(async (el) => {
    const { fontFamily, fontSize, fontWeight } = getComputedStyle(el);
    const family = fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
    const faces = await document.fonts.load(`${fontWeight} ${fontSize} ${JSON.stringify(family)}`, el.textContent);
    return { family, loaded: faces.some((face) => face.status === 'loaded'), size: parseFloat(fontSize) };
  });
  assert.equal(family, 'ABC Diatype', 'The default article lead should use the site reading font');
  assert.equal(loaded, true, `${family} must load, not fall back`);
  await paragraph.scrollIntoViewIfNeeded();
  await audit(t, page, lead, ['color-contrast']);

  const assertLeadFits = async (state) => {
    assert.equal(await paragraph.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()];
      const box = el.getBoundingClientRect();
      const bounds = {
        left: Math.max(box.left, 0),
        right: Math.min(box.right, document.documentElement.clientWidth),
        top: box.top,
        bottom: box.bottom,
      };
      for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(parent);
        const parentBox = parent.getBoundingClientRect();
        if (overflowX === 'hidden' || overflowX === 'clip') {
          bounds.left = Math.max(bounds.left, parentBox.left + parent.clientLeft);
          bounds.right = Math.min(bounds.right, parentBox.left + parent.clientLeft + parent.clientWidth);
        }
        if (overflowY === 'hidden' || overflowY === 'clip') {
          bounds.top = Math.max(bounds.top, parentBox.top + parent.clientTop);
          bounds.bottom = Math.min(bounds.bottom, parentBox.top + parent.clientTop + parent.clientHeight);
        }
      }
      return rects.length > 0 && rects.every((rect) =>
        rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 &&
        rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1);
    }), true, `Article lead must not clip or spill outside the reading column (${state})`);
  };

  const override = await page.addStyleTag({ content: `
    ${lead} {
      line-height: 1.5 !important;
      letter-spacing: .12em !important;
      word-spacing: .16em !important;
      margin-block-end: 2em !important;
    }
  ` });
  await assertLeadFits('WCAG text spacing');
  await override.evaluate((el) => el.remove());
  await page.addStyleTag({ content: `${lead} { font-size: ${size * 2}px !important; }` });
  assert.equal(await paragraph.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), size * 2);
  await assertLeadFits('200% lead text size');
});
