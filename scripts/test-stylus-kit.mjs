import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.UI_TEST_URL || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1024, height: 900 } });
const page = await context.newPage();

async function dispatchStroke(pointerType, pointerId) {
  await page.locator('#main-content p').first().scrollIntoViewIfNeeded();
  return page.evaluate(({ pointerType, pointerId }) => {
    const target = document.querySelector('#main-content p');
    if (!target) throw new Error('Missing paragraph');
    const rect = target.getBoundingClientRect();
    const x = rect.left + Math.min(36, rect.width / 3);
    const y = rect.top + Math.min(18, rect.height / 2);
    const dispatch = (type, offset) => target.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerType,
      pointerId,
      pressure: 0.6,
      clientX: x + offset,
      clientY: y,
    }));
    dispatch('pointerdown', 0);
    dispatch('pointermove', 30);
    dispatch('pointerup', 60);
    return { x, y };
  }, { pointerType, pointerId });
}

try {
  await page.goto(`${base}/about`, { waitUntil: 'domcontentloaded' });
  const kit = page.locator('[data-stylus-kit]');
  await kit.waitFor({ state: 'attached' });
  assert.equal(await kit.isVisible(), false);

  await page.locator('#main-content').dispatchEvent('pointerover', { pointerType: 'touch', pointerId: 4 });
  assert.equal(await kit.isVisible(), false, 'finger input must not reveal the kit');
  await page.locator('#main-content').dispatchEvent('pointerover', { pointerType: 'pen', pointerId: 5 });
  assert.equal(await kit.isVisible(), true, 'stylus input reveals the kit');
  assert.match((await context.cookies()).find((cookie) => cookie.name === 'dh_stylus_seen')?.value || '', /^1$/);
  await page.setViewportSize({ width: 320, height: 700 });
  const compactChrome = await page.evaluate(() => {
    const kit = document.querySelector('[data-stylus-kit]').getBoundingClientRect();
    const theme = document.querySelector('#daily-theme-toggle').getBoundingClientRect();
    const kitStyle = getComputedStyle(document.querySelector('[data-stylus-kit]'));
    return { kit: { left: kit.left, right: kit.right, top: kit.top, bottom: kit.bottom },
      theme: { left: theme.left, right: theme.right, top: theme.top, bottom: theme.bottom },
      computedBottom: kitStyle.bottom, narrowQuery: matchMedia('(max-width: 420px)').matches,
      fabOffset: getComputedStyle(document.documentElement).getPropertyValue('--daily-theme-fab-offset-bottom'),
      fabSize: getComputedStyle(document.documentElement).getPropertyValue('--daily-theme-fab-size') };
  });
  assert.ok(
    compactChrome.kit.right <= compactChrome.theme.left ||
      compactChrome.theme.right <= compactChrome.kit.left ||
      compactChrome.kit.bottom <= compactChrome.theme.top ||
      compactChrome.theme.bottom <= compactChrome.kit.top,
    `the kit must not cover the theme control at narrow widths: ${JSON.stringify(compactChrome)}`,
  );
  await page.setViewportSize({ width: 1024, height: 900 });

  await kit.locator('[data-stylus-tool="highlight"]').click();
  assert.equal(await kit.locator('[data-stylus-tool="highlight"]').getAttribute('aria-pressed'), 'true');
  const touchDefaults = await page.evaluate(() => {
    const paragraph = document.querySelector('#main-content p');
    const send = (touchType) => {
      const event = new Event('touchstart', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'changedTouches', { value: [{ touchType }] });
      paragraph.dispatchEvent(event);
      return event.defaultPrevented;
    };
    return { finger: send('direct'), stylus: send('stylus') };
  });
  assert.deepEqual(touchDefaults, { finger: false, stylus: true });
  await dispatchStroke('touch', 6);
  assert.equal(await page.evaluate(() => localStorage.getItem('dh-stylus-marks:v1:%2Fabout')), null);

  const point = await dispatchStroke('pen', 7);
  await page.waitForFunction(() => Boolean(localStorage.getItem('dh-stylus-marks:v1:%2Fabout')));
  const marks = await page.evaluate(() => JSON.parse(localStorage.getItem('dh-stylus-marks:v1:%2Fabout') || '[]'));
  assert.equal(marks.length, 1);
  assert.equal(marks[0].tool, 'highlight');
  assert.ok(marks[0].points.length > 1);
  await page.waitForTimeout(50);
  const alpha = await page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('.stylus-ink-layer');
    const ratio = canvas.width / window.innerWidth;
    return canvas.getContext('2d').getImageData(Math.round(x * ratio), Math.round(y * ratio), 1, 1).data[3];
  }, point);
  assert.ok(alpha > 0, 'the page displays the highlighter stroke');
  if (process.env.STYLUS_SCREENSHOT) await page.screenshot({ path: process.env.STYLUS_SCREENSHOT });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-stylus-kit]:visible').waitFor();
  await page.locator('#main-content p').first().scrollIntoViewIfNeeded();
  assert.equal(await page.locator('[data-stylus-clear]').isEnabled(), true);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('dh-stylus-marks:v1:%2Fabout') || '[]').length), 1);
  await page.waitForTimeout(50);
  const restoredAlpha = await page.evaluate(() => {
    const canvas = document.querySelector('.stylus-ink-layer');
    const stroke = JSON.parse(localStorage.getItem('dh-stylus-marks:v1:%2Fabout'))[0];
    const ratio = canvas.width / window.innerWidth;
    const x = Math.round((stroke.points[0].x - scrollX) * ratio);
    const y = Math.round((stroke.points[0].y - scrollY) * ratio);
    return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3];
  });
  assert.ok(restoredAlpha > 0, 'the highlighter stroke is painted after reload');
  await page.evaluate(() => {
    document.querySelector('#main-content p').style.transform = 'translateY(48px)';
    window.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(50);
  const shiftedAlpha = await page.evaluate(() => {
    const canvas = document.querySelector('.stylus-ink-layer');
    const stroke = JSON.parse(localStorage.getItem('dh-stylus-marks:v1:%2Fabout'))[0];
    let anchor = document.getElementById('main-content');
    for (const index of stroke.anchor.path) anchor = anchor.children.item(index);
    const rect = anchor.getBoundingClientRect();
    const ratio = canvas.width / window.innerWidth;
    const x = Math.round((stroke.points[0].x + rect.left + scrollX - stroke.anchor.x - scrollX) * ratio);
    const y = Math.round((stroke.points[0].y + rect.top + scrollY - stroke.anchor.y - scrollY) * ratio);
    return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3];
  });
  assert.ok(shiftedAlpha > 0, 'the mark follows its content block when layout moves');

  await page.locator('.site-nav a[href="/featured"]').click();
  await page.waitForURL(/\/featured\/?$/);
  await page.locator('[data-stylus-kit]:visible').waitFor();
  assert.equal(await page.locator('[data-stylus-clear]').isEnabled(), false, 'marks are scoped to their page');

  await page.locator('.site-nav a[href="/about"]').click();
  await page.waitForURL(/\/about\/?$/);
  await page.locator('[data-stylus-clear]:enabled').waitFor();
  await page.locator('[data-stylus-clear]').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('dh-stylus-marks:v1:%2Fabout')), null);
  console.log('PASS stylus detection, finger isolation, drawing, cookie, reload, client navigation, page scoping, and clear');
} finally {
  await browser.close();
}
