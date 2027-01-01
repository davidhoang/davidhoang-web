/**
 * Keyboard reachability check for /subscribe PoC issue links (WCAG 2.1.1).
 * Usage: UI_TEST_URL=http://127.0.0.1:4321 node scripts/audit-subscribe-poc-keyboard.mjs
 */
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const baseUrl = process.env.UI_TEST_URL || 'http://127.0.0.1:4321';
const outDir = process.env.OUT_DIR || join(dirname(fileURLToPath(import.meta.url)), '..', '.poteto-a11y');
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const url = `${baseUrl}/newsletter`;

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90_000 });
await page.waitForTimeout(1200);

const axe = await new AxeBuilder({ page })
  .include('.subscribe-poc-canvas')
  .analyze();

const negTab = await page.evaluate(() => {
  const links = [...document.querySelectorAll('.poc-canvas-issue-links a')];
  return {
    count: links.length,
    negativeTabIndex: links.filter((a) => a.tabIndex === -1).length,
    detailsPresent: !!document.querySelector('.poc-canvas-issue-details'),
    summaryTabbable: (() => {
      const s = document.querySelector('.poc-canvas-issue-details summary');
      return s instanceof HTMLElement && s.tabIndex !== -1;
    })(),
  };
});

let reachedIssueLink = false;
let reachedSummary = false;
for (let i = 0; i < 120; i++) {
  await page.keyboard.press('Tab');
  const hit = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return { issue: false, summary: false };
    const issue = el.closest('.poc-canvas-issue-links') !== null;
    const summary = el.closest('.poc-canvas-issue-details summary') !== null;
    return { issue, summary };
  });
  if (hit.summary) reachedSummary = true;
  if (hit.issue) {
    reachedIssueLink = true;
    break;
  }
}

await browser.close();

const report = {
  url,
  axeViolationIds: axe.violations.map((v) => v.id),
  axeIncompleteIds: axe.incomplete.map((i) => i.id),
  linkMetrics: negTab,
  keyboard: {
    reachedSummary,
    reachedIssueLink,
  },
  pass: negTab.count > 0 && negTab.negativeTabIndex === 0 && reachedSummary,
};

writeFileSync(join(outDir, 'subscribe-poc-keyboard.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

if (!report.pass) {
  console.error('FAIL: keyboard users cannot reach PoC issue links via the accessible fallback');
  process.exit(1);
}
console.log('OK subscribe PoC keyboard fallback');