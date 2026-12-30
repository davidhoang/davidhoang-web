import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.UI_TEST_URL || 'http://127.0.0.1:4321';
const articlePath = '/writing/the-formlessness-of-ai-agents';
const articleKey = 'dh-stylus-marks:v1:%2Fwriting%2Fthe-formlessness-of-ai-agents';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1024, height: 900 } });
const page = await context.newPage();

async function dispatchStroke(pointerType, pointerId, selector = '#main-content p') {
  await page.locator(selector).first().evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  return page.evaluate(({ pointerType, pointerId, selector }) => {
    const target = document.querySelector(selector);
    const rect = target.getBoundingClientRect();
    const x = rect.left + Math.min(36, rect.width / 3);
    const y = rect.top + Math.min(18, rect.height / 2);
    for (const [type, offset] of [['pointerdown', 0], ['pointermove', 30], ['pointerup', 60]]) {
      target.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerType, pointerId, pressure: 0.6,
        clientX: x + offset, clientY: y,
      }));
    }
    return { x, y };
  }, { pointerType, pointerId, selector });
}

async function selectArticlePassage() {
  await page.locator('.writing-post__prose p').first().evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction(() => {
    const rect = document.querySelector('.writing-post__prose p').getBoundingClientRect();
    return rect.top > 100 && rect.bottom < innerHeight - 100;
  });
  return page.evaluate(() => {
    const paragraph = document.querySelector('.writing-post__prose p');
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode()) && !node.textContent.includes('underneath')) {}
    if (!node) throw new Error('Missing article passage');
    const start = node.textContent.indexOf('underneath');
    const end = node.textContent.indexOf('brain patterns') + 'brain patterns'.length;
    const point = (offset, right) => {
      const range = document.createRange();
      range.setStart(node, offset);
      range.setEnd(node, offset + 1);
      const rect = range.getBoundingClientRect();
      return { x: right ? rect.right - 1 : rect.left + 1, y: rect.top + rect.height / 2 };
    };
    const first = point(start, false);
    const last = point(end - 1, true);
    for (const [type, position] of [['pointerdown', first], ['pointermove', last], ['pointerup', last]]) {
      paragraph.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerType: 'pen', pointerId: 10,
        pressure: 0.6, clientX: position.x, clientY: position.y,
      }));
    }
  });
}

async function selectWord(selector, word, pointerId) {
  await page.locator(selector).first().evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  return page.evaluate(({ selector, word, pointerId }) => {
    const target = document.querySelector(selector);
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode()) && !node.textContent.includes(word)) {}
    if (!node) throw new Error('Missing test word: ' + word);
    const offset = node.textContent.indexOf(word);
    const range = document.createRange();
    range.setStart(node, offset);
    range.setEnd(node, offset + 1);
    const rect = range.getBoundingClientRect();
    const x = rect.left + 1;
    const y = rect.top + rect.height / 2;
    for (const type of ['pointerdown', 'pointerup']) {
      target.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerType: 'pen', pointerId, clientX: x, clientY: y,
      }));
    }
  }, { selector, word, pointerId });
}

async function highlightState() {
  return page.evaluate(() => {
    const range = [...(CSS.highlights.get('stylus-text-marks') || [])][0];
    return {
      text: range?.toString() || '',
      rects: range ? [...range.getClientRects()].map((rect) => ({ top: rect.top, width: rect.width })) : [],
      canvas: Boolean(document.querySelector('.stylus-ink-layer')),
    };
  });
}

try {
  await page.goto(base + '/about', { waitUntil: 'domcontentloaded' });
  const kit = page.locator('[data-stylus-kit]');
  await kit.waitFor({ state: 'attached' });
  assert.equal(await kit.isVisible(), false);

  await page.locator('#main-content').dispatchEvent('pointerover', { pointerType: 'touch', pointerId: 4 });
  assert.equal(await kit.isVisible(), false, 'finger input must not reveal the kit');
  await page.locator('#main-content').dispatchEvent('pointerover', { pointerType: 'pen', pointerId: 5 });
  assert.equal(await kit.isVisible(), true, 'stylus input reveals the kit');
  assert.equal((await context.cookies()).find((cookie) => cookie.name === 'dh_stylus_seen')?.value, '1');

  await page.setViewportSize({ width: 320, height: 700 });
  const compact = await page.evaluate(() => {
    const kit = document.querySelector('[data-stylus-kit]').getBoundingClientRect();
    const theme = document.querySelector('#daily-theme-toggle').getBoundingClientRect();
    return { kit: { left: kit.left, right: kit.right, top: kit.top, bottom: kit.bottom },
      theme: { left: theme.left, right: theme.right, top: theme.top, bottom: theme.bottom } };
  });
  assert.ok(
    compact.kit.right <= compact.theme.left || compact.theme.right <= compact.kit.left ||
    compact.kit.bottom <= compact.theme.top || compact.theme.bottom <= compact.kit.top,
    'the kit must not cover the theme control at narrow widths',
  );
  await page.setViewportSize({ width: 1024, height: 900 });

  await kit.locator('[data-stylus-tool="highlight"]').click();
  assert.equal(await kit.locator('[data-stylus-tool="highlight"]').getAttribute('aria-pressed'), 'true');
  await page.evaluate(() => document.dispatchEvent(new Event('astro:page-load')));
  assert.equal(await kit.locator('[data-stylus-tool="highlight"]').getAttribute('aria-pressed'), 'true',
    'a late page-load event must not reset the selected tool');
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
  await page.evaluate(() => {
    const passage = document.createElement('p');
    passage.dataset.stylusTest = 'about';
    passage.textContent = 'An ordinary page passage.';
    document.getElementById('main-content').append(passage);
  });
  await selectWord('[data-stylus-test="about"]', 'ordinary', 7);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('dh-stylus-marks:v1:%2Fabout'))[0].text.quote), 'ordinary');
  await page.locator('[data-stylus-clear]').click();

  await page.goto(base + articlePath, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-stylus-kit]:visible').waitFor();
  await page.locator('[data-stylus-tool="highlight"]').click();
  await selectArticlePassage();
  await page.waitForFunction((key) => Boolean(localStorage.getItem(key)), articleKey);
  const marks = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), articleKey);
  assert.equal(marks.length, 1);
  assert.equal(marks[0].tool, 'highlight');
  assert.match(marks[0].text.quote, /^underneath: a robot/);
  assert.match(marks[0].text.quote, /brain patterns$/);
  const painted = await highlightState();
  assert.equal(painted.text, marks[0].text.quote);
  assert.ok(painted.rects.length > 1, 'the passage wraps across article lines');
  assert.equal(painted.canvas, false, 'text highlights use text ranges rather than ink');
  if (process.env.STYLUS_SCREENSHOT) await page.screenshot({ path: process.env.STYLUS_SCREENSHOT });

  await page.evaluate(() => {
    document.querySelector('.writing-post__prose p').style.transform = 'translateY(48px)';
  });
  const shifted = await highlightState();
  assert.ok(shifted.rects[0].top >= painted.rects[0].top + 47, 'the highlight follows its paragraph');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => CSS.highlights.get('stylus-text-marks')?.size === 1);
  assert.equal((await highlightState()).text, marks[0].text.quote);
  assert.equal(await page.locator('[data-stylus-clear]').isEnabled(), true);

  await page.locator('.site-nav a[href="/featured"]').click();
  await page.waitForURL(/\/featured\/?$/);
  await page.locator('[data-stylus-kit]:visible').waitFor();
  assert.equal(await page.locator('[data-stylus-clear]').isEnabled(), false, 'marks stay on their page');
  await page.goto(base + articlePath, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => CSS.highlights.get('stylus-text-marks')?.size === 1);

  await page.locator('[data-stylus-tool="sketch"]').click();
  const point = await dispatchStroke('pen', 11, '.writing-post__prose p');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key) || '[]').length === 2, articleKey);
  await page.waitForTimeout(50);
  const alpha = await page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('.stylus-ink-layer');
    const ratio = canvas.width / window.innerWidth;
    return canvas.getContext('2d').getImageData(Math.round(x * ratio), Math.round(y * ratio), 1, 1).data[3];
  }, point);
  assert.ok(alpha > 0, 'sketch ink still paints over the page');

  await page.locator('[data-stylus-undo]').click();
  assert.equal(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).length, articleKey), 1);
  assert.equal((await highlightState()).text, marks[0].text.quote);
  await page.locator('[data-stylus-clear]').click();
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), articleKey), null);
  assert.equal((await highlightState()).text, '');

  await page.locator('[data-stylus-tool="highlight"]').click();
  const articleLink = page.locator('.writing-post__prose p a').first();
  await articleLink.evaluate((link) => link.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const linkPoint = await articleLink.evaluate((link) => {
    link.href = '#stylus-test-link';
    const range = document.createRange();
    range.setStart(link.firstChild, 1);
    range.setEnd(link.firstChild, 2);
    const rect = range.getBoundingClientRect();
    return { x: rect.left + 1, y: rect.top + rect.height / 2 };
  });
  const pen = await context.newCDPSession(page);
  const penEvent = { ...linkPoint, button: 'left', clickCount: 1, pointerType: 'pen' };
  await pen.send('Input.dispatchMouseEvent', { ...penEvent, type: 'mousePressed', buttons: 1 });
  await page.waitForTimeout(600);
  await pen.send('Input.dispatchMouseEvent', { ...penEvent, type: 'mouseReleased', buttons: 0 });
  await pen.detach();
  const linkQuote = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]')[0]?.text.quote, articleKey);
  assert.match(linkQuote, /The/);
  assert.equal(new URL(page.url()).hash, '', 'holding the pencil on link text must not open the link');
  await articleLink.press('Enter');
  await page.waitForURL(/#stylus-test-link$/);
  await page.evaluate(() => history.replaceState(history.state, '', location.pathname));
  await page.locator('[data-stylus-clear]').click();

  await page.evaluate(() => {
    const prose = document.querySelector('.writing-post__prose');
    const callout = document.createElement('div');
    callout.dataset.writingTest = 'callout';
    callout.textContent = 'A callout passage inside writing.';
    const table = document.createElement('table');
    table.innerHTML = '<tbody><tr><td data-writing-test="table">A tabular passage.</td></tr></tbody>';
    const code = document.createElement('pre');
    code.dataset.writingTest = 'code';
    code.textContent = 'const readableCode = true;';
    prose.append(callout, table, code);
  });
  for (const [selector, word, pointerId] of [
    ['[data-writing-test="callout"]', 'callout', 13],
    ['[data-writing-test="table"]', 'tabular', 14],
    ['[data-writing-test="code"]', 'readableCode', 15],
  ]) {
    await selectWord(selector, word, pointerId);
    const latest = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]').at(-1)?.text.quote, articleKey);
    assert.equal(latest, word, selector + ' should be highlightable');
  }
  await page.locator('.writing-post__prose img').first().evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.evaluate(() => {
    const image = document.querySelector('.writing-post__prose img');
    const rect = image.getBoundingClientRect();
    for (const type of ['pointerdown', 'pointerup']) {
      image.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerType: 'pen', pointerId: 16,
        clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2,
      }));
    }
  });
  assert.equal(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).length, articleKey), 3,
    'tapping media must not select nearby text');
  await page.locator('[data-stylus-clear]').click();

  await page.goto(base + '/writing/career-reboot', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-stylus-kit]:visible').waitFor();
  await page.locator('[data-stylus-tool="highlight"]').click();
  await selectWord('.writing-post__prose blockquote p', 'edge', 17);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('dh-stylus-marks:v1:%2Fwriting%2Fcareer-reboot'))[0].text.quote), 'edge');
  await page.locator('[data-stylus-clear]').click();
  console.log('PASS Pencil highlights across writing articles, paragraphs, callouts, tables, code, and quotes; media and touch stay isolated');
} finally {
  await browser.close();
}
