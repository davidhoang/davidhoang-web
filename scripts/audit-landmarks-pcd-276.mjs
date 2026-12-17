/**
 * Landmark spot-check for PCD-276 (contentinfo, banner, main focus CSS).
 * Usage: UI_TEST_URL=http://127.0.0.1:4321 node scripts/audit-landmarks-pcd-276.mjs
 */
import { chromium } from 'playwright';

const baseUrl = process.env.UI_TEST_URL || 'http://127.0.0.1:4321';
const routes = ['/cv', '/career-odyssey', '/404'];

async function collectLandmarks(page) {
  return page.evaluate(() => {
    const byRole = (role) => [...document.querySelectorAll(`[role="${role}"]`)].length;
    const banners = document.querySelectorAll('header[role="banner"], [role="banner"]').length;
    const contentinfo = document.querySelectorAll('footer[role="contentinfo"], [role="contentinfo"]').length;
    const main = document.querySelectorAll('main').length;
    return {
      banner: banners || byRole('banner'),
      contentinfo: contentinfo || byRole('contentinfo'),
      main,
      navigation: document.querySelectorAll('nav').length,
    };
  });
}

async function mainFocusOutlineAfterSkip(page) {
  await page.keyboard.press('Tab');
  const skipFocused = await page.evaluate(() => {
    const el = document.activeElement;
    return el?.classList?.contains('skip-link') ?? false;
  });
  if (!skipFocused) {
    await page.focus('.skip-link');
  }
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  return page.evaluate(() => {
    const main = document.getElementById('main-content');
    if (!main) return { hasMain: false };
    const styles = getComputedStyle(main);
    return {
      hasMain: true,
      activeIsMain: document.activeElement === main,
      outlineWidth: styles.outlineWidth,
      outlineStyle: styles.outlineStyle,
    };
  });
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
let failed = false;

for (const path of routes) {
  const page = await context.newPage();
  await page.goto(`${baseUrl}${path}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  const landmarks = await collectLandmarks(page);
  const focus = await mainFocusOutlineAfterSkip(page);
  console.log(`\n${path}`);
  console.log('  landmarks:', JSON.stringify(landmarks));
  console.log('  skip→main focus:', JSON.stringify(focus));

  if (landmarks.contentinfo < 1 || landmarks.banner < 1 || landmarks.main !== 1) {
    failed = true;
    console.log('  FAIL: expected banner, contentinfo, and exactly one main');
  }
  if (!focus.hasMain || !focus.activeIsMain) {
    failed = true;
    console.log('  FAIL: skip link did not move focus to main');
  }
  const hasVisibleRing =
    focus.outlineStyle &&
    focus.outlineStyle !== 'none' &&
    focus.outlineWidth &&
    focus.outlineWidth !== '0px';
  if (!hasVisibleRing) {
    failed = true;
    console.log('  FAIL: main should show focus ring after keyboard skip link');
  }
  await page.close();
}

await browser.close();
if (failed) process.exit(1);
console.log('\nOK all routes');