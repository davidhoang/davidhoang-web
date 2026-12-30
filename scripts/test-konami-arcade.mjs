import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.env.UI_TEST_URL || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1024, height: 900 } });
const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const arcadePolicy = config.headers.find((entry) => entry.source === '/games/super-c');
const arcadeHeaders = Object.fromEntries(arcadePolicy.headers.map(({ key, value }) => [key.toLowerCase(), value]));
const assetErrors = [];
const pageErrors = [];
const downloads = [];

page.on('request', (request) => {
  const { pathname } = new URL(request.url());
  if (request.method() === 'GET' && /^\/(games|vendor\/emulatorjs)\//.test(pathname)) downloads.push(pathname);
});
page.on('pageerror', (error) => {
  // The pinned emulator checks its CDN for updates only on localhost; production does not make this request.
  if (!error.stack?.includes('checkForUpdates')) pageErrors.push(error.message);
});
page.on('response', (response) => {
  if (response.status() >= 400 && /\/(games|vendor\/emulatorjs)\//.test(response.url())) {
    assetErrors.push(`${response.status()} ${response.url()}`);
  }
});
await page.route('**/games/super-c', async (route) => {
  const response = await route.fetch();
  await route.fulfill({ response, headers: { ...response.headers(), ...arcadeHeaders } });
});

async function enterCode() {
  for (const key of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']) {
    await page.keyboard.press(key);
  }
}

try {
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const dialog = page.locator('[data-konami-arcade]');
  await dialog.waitFor({ state: 'attached' });
  assert.equal(await dialog.evaluate((element) => element.open), false);
  assert.deepEqual(downloads, [], 'ordinary visits do not load the arcade');

  await page.evaluate(() => { document.documentElement.dataset.shader = 'neuro'; });
  const shader = page.locator('.shader-background-shell canvas').first();
  await shader.waitFor({ state: 'attached' });

  const focusLink = page.locator('.site-nav a[href="/writing"]');
  await focusLink.focus();
  const openerHref = await focusLink.evaluate((el) => el.getAttribute('href'));

  // Hold the core while checking the rest of the loading sequence.
  const core = Promise.withResolvers();
  await page.route('**/cores/*-wasm.data', async (route) => {
    await core.promise;
    await route.continue();
  }, { times: 1 });
  await enterCode();
  assert.equal(await dialog.evaluate((element) => element.open), true);
  assert.equal(await dialog.locator('h2').textContent(), 'Super C');
  await page.waitForFunction(() => document.querySelector('[data-arcade-frame]')?.getAttribute('src') === '/games/super-c');

  const frame = page.frameLocator('[data-arcade-frame]');
  await frame.locator('.ejs_loading_text').waitFor();
  await shader.waitFor({ state: 'detached' });
  assert.equal(await dialog.locator('[data-arcade-status]').textContent(), 'Loading game…');
  assert.ok(downloads.includes('/games/super-c.nes'), 'game downloads before the core finishes');
  assert.ok(downloads.includes('/vendor/emulatorjs/compression/extract7z.js'));
  core.resolve();
  await frame.locator('#game canvas').first().waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-arcade-status]').textContent === '');
  assert.equal(downloads.filter(path => path.endsWith('.nes')).length, 1);
  assert.equal(downloads.filter(path => path.endsWith('-wasm.data')).length, 1);
  const emulator = await frame.locator('body').evaluate(() => ({
    started: window.EJS_emulator?.started,
    jump: window.EJS_emulator?.defaultControllers?.[0]?.[8]?.value,
    fire: window.EJS_emulator?.defaultControllers?.[0]?.[0]?.value,
  }));
  assert.deepEqual(emulator, { started: true, jump: 'z', fire: 'x' });
  await page.waitForFunction(() => {
    const game = document.querySelector('[data-arcade-frame]').contentWindow.EJS_emulator;
    return game.gameManager.getFrameNum() > 60;
  });
  const volume = dialog.getByRole('slider', { name: 'Game volume' });
  await volume.press('Home');
  await page.waitForFunction(() => document.querySelector('[data-arcade-frame]').contentWindow.EJS_emulator.muted);
  await volume.click({ position: { x: 35, y: 25 } });
  await page.waitForFunction(() => {
    const game = document.querySelector('[data-arcade-frame]').contentWindow;
    return !game.EJS_emulator.muted && game.document.activeElement.id === 'game';
  });
  await frame.locator('body').evaluate(() => window.EJS_emulator.setVolume(0.33));
  await page.waitForFunction(() => document.querySelector('[data-arcade-volume]').value === '33');
  if (process.env.ARCADE_SCREENSHOT) await dialog.screenshot({ path: process.env.ARCADE_SCREENSHOT });

  await dialog.locator('[data-arcade-close]').click();
  await shader.waitFor({ state: 'attached' });
  assert.equal(await dialog.evaluate((element) => element.open), false);
  await page.waitForFunction(
    (href) => document.activeElement?.getAttribute?.('href') === href,
    openerHref,
  );
  await page.waitForFunction(() => {
    const frame = document.querySelector('[data-arcade-frame]');
    return frame && !frame.hasAttribute('src') && frame.contentWindow?.location.href === 'about:blank';
  });

  await enterCode();
  await frame.locator('#game canvas').first().waitFor({ state: 'visible', timeout: 30000 });
  await focusLink.focus();
  const escapeOpenerHref = await focusLink.evaluate((el) => el.getAttribute('href'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[data-konami-arcade]')?.open);
  await page.waitForFunction(
    (href) => document.activeElement?.getAttribute?.('href') === href,
    escapeOpenerHref,
  );

  await page.locator('.site-nav a[href="/writing"]').click();
  await page.waitForURL(/\/writing\/?$/);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.activeElement.blur());
  await enterCode();
  assert.equal(await page.locator('[data-konami-arcade]').evaluate((element) => element.open), true);
  await frame.locator('#game canvas').first().waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => {
    const frame = document.querySelector('[data-arcade-frame]');
    return frame.contentWindow.location.href === 'about:blank' && document.activeElement !== frame;
  });
  await enterCode();
  await frame.locator('#game canvas').first().waitFor({ state: 'visible' });
  await page.setViewportSize({ width: 390, height: 844 });
  const bounds = await page.locator('[data-konami-arcade]').boundingBox();
  assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 390, 'the modal fits a phone viewport');
  if (process.env.MOBILE_ARCADE_SCREENSHOT) {
    await page.locator('[data-konami-arcade]').screenshot({ path: process.env.MOBILE_ARCADE_SCREENSHOT });
  }
  for (const [width, height] of [[320, 568], [568, 320], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    const screen = await dialog.locator('[data-arcade-frame]').boundingBox();
    assert.ok(Math.abs(screen.width / screen.height - 4 / 3) < 0.01);
    const controls = await dialog.locator('#konami-arcade-controls').boundingBox();
    assert.ok(controls.y + controls.height <= height, `TV fits ${width}×${height}`);
  }
  assert.deepEqual(assetErrors, [], 'the NES embed loads all of its local assets');
  assert.deepEqual(pageErrors, [], 'the NES embed has no runtime errors');

  console.log('PASS parallel game loading, shader pause, playback, TV controls, focus, navigation and sizing');
} finally {
  await browser.close();
}
