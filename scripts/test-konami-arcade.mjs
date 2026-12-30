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
  await page.goto(`${base}/about`, { waitUntil: 'networkidle' });
  const dialog = page.locator('[data-konami-arcade]');
  await dialog.waitFor({ state: 'attached' });
  assert.equal(await dialog.evaluate((element) => element.open), false);

  const focusLink = page.locator('.site-nav a[href="/writing"]');
  await focusLink.focus();
  const openerHref = await focusLink.evaluate((el) => el.getAttribute('href'));

  await enterCode();
  assert.equal(await dialog.evaluate((element) => element.open), true);
  assert.equal(await dialog.locator('h2').textContent(), 'Super C');
  await page.waitForFunction(() => document.querySelector('[data-arcade-frame]')?.getAttribute('src') === '/games/super-c');

  const frame = page.frameLocator('[data-arcade-frame]');
  await frame.locator('#game canvas').first().waitFor({ state: 'visible', timeout: 30000 });
  const emulator = await frame.locator('body').evaluate(() => ({
    started: window.EJS_emulator?.started,
    jump: window.EJS_emulator?.defaultControllers?.[0]?.[8]?.value,
    fire: window.EJS_emulator?.defaultControllers?.[0]?.[0]?.value,
  }));
  assert.deepEqual(emulator, { started: true, jump: 'z', fire: 'x' });
  await page.waitForTimeout(2000);
  if (process.env.ARCADE_SCREENSHOT) await dialog.screenshot({ path: process.env.ARCADE_SCREENSHOT });

  await dialog.locator('[data-arcade-close]').click();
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
  await enterCode();
  assert.equal(await page.locator('[data-konami-arcade]').evaluate((element) => element.open), true);
  await page.setViewportSize({ width: 390, height: 844 });
  const bounds = await page.locator('[data-konami-arcade]').boundingBox();
  assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 390, 'the modal fits a phone viewport');
  if (process.env.MOBILE_ARCADE_SCREENSHOT) {
    await page.locator('[data-konami-arcade]').screenshot({ path: process.env.MOBILE_ARCADE_SCREENSHOT });
  }
  assert.deepEqual(assetErrors, [], 'the NES embed loads all of its local assets');
  assert.deepEqual(pageErrors, [], 'the NES embed has no runtime errors');

  console.log('PASS Konami code, Super C NES embed, close, reopen, client navigation, phone width');
} finally {
  await browser.close();
}
