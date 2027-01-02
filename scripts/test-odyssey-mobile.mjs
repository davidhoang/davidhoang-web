// Run against a site with the Godot export installed. Chromium's touch
// protocol lets the two fingers have different lifetimes.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = process.env.ODYSSEY_ORIGIN || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
const page = await browser.newPage({
  viewport: { width: 375, height: 645 },
  hasTouch: true, isMobile: true, deviceScaleFactor: 3,
});
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const session = await page.context().newCDPSession(page);
const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
const button = (name) => page.getByRole('button', { name, exact: true });
const chart = page.locator('.co-icon-button');

async function checkTargets() {
  const failures = await page.evaluate(() => {
    const problems = [];
    if (document.documentElement.scrollWidth > innerWidth) problems.push('horizontal overflow');
    for (const el of document.querySelectorAll('.co-passage button')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const center = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (r.width < 44 || r.height < 44 || !el.contains(center)) {
        problems.push(el.getAttribute('aria-label') || el.textContent);
      }
    }
    return problems;
  });
  assert.deepEqual(failures, [], JSON.stringify({ size: page.viewportSize(), failures }));
}

async function rotate(width, height) {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(() => {
    const surface = document.querySelector('#odyssey-sea');
    return surface && Math.abs(surface.width / surface.height - innerWidth / innerHeight) < 0.01;
  });
  await checkTargets();
}

async function finger(locator, id) {
  const rect = await locator.boundingBox();
  return { id, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

async function inputs(throttle, steer) {
  await page.waitForFunction(([speed, turn]) =>
    window.careerSea.throttle === speed && window.careerSea.steer === turn,
    [throttle, steer], { timeout: 2000 });
}

async function arrived(name) {
  await page.getByRole('heading', { name, exact: true }).waitFor({ timeout: 20000 });
  await checkTargets();
}

try {
  await page.goto(new URL('/career-odyssey?sea=godot', origin).href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#odyssey-sea') && !document.querySelector('.co-load-screen'));
  assert.equal(await page.evaluate(() => window.careerSea.chart), true);
  assert.equal(await page.locator('.co-pilot').isVisible(), false);
  await checkTargets();
  // Exercise the native click after touch hover on an inactive map marker.
  await page.getByRole('button', { name: /^Sail to Xhatch/ }).tap();
  await page.waitForFunction(() => window.careerSea.target === 'xhatch', undefined, { timeout: 2000 });
  assert.equal(await page.evaluate(() => window.careerSea.chart), false);
  assert.equal(await page.locator('.co-pilot').isVisible(), true);
  await rotate(320, 568);
  const throttle = await finger(button('Steer forward'), 1);
  const turn = await finger(button('Steer left'), 2);
  await touch('touchStart', throttle);
  await inputs(1, 0);
  assert.equal(await page.evaluate(() => window.careerSea.target), '');
  await touch('touchStart', throttle, turn);
  await inputs(1, -1);
  await touch('touchEnd', turn);
  await inputs(1, 0);
  // Pick a port while the other finger is still holding the throttle.
  const marker = await finger(page.locator('.co-map__island').first(), 3);
  await touch('touchStart', throttle, marker);
  await touch('touchEnd', marker);
  await inputs(0, 0);
  await touch('touchEnd');
  await arrived('ExactTarget');
  for (const size of [[568, 320], [667, 375], [844, 390]]) await rotate(...size);
  await page.locator('.co-story__links button').tap();
  await rotate(390, 680);
  await arrived('Xhatch');
  await button('Close island story').tap();
  await touch('touchStart', await finger(button('Steer backward'), 1));
  await inputs(-1, 0);
  await touch('touchCancel');
  await inputs(0, 0);
  await chart.tap();
  await rotate(844, 390);
  await chart.tap();
  await rotate(320, 480);
  await rotate(412, 915);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.co-map__island').first().tap();
  await arrived('ExactTarget');
  assert.deepEqual(errors, []);
  console.log('Mobile voyage passed with two fingers, rotation, docking, cancellation and reduced motion.');
} finally {
  await browser.close();
}
