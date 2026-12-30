import { readFileSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

// Cold mobile visits. Serve the production output directly to Chromium so
// third-party uptime and a dev server's unbundled modules cannot skew CI.
const root = resolve('dist/client');
const origin = 'https://www.davidhoang.com';
const routes = [
  { path: '/', ready: '.card-stack-hero--layout-ready', maxKiB: 850 },
  { path: '/notes/', ready: '#notes-grid[data-initialized=true]', maxKiB: 550 },
  { path: '/writing/crafting-a-leadership-portfolio/', ready: 'article', maxKiB: 550 },
];
const maxLcpMs = 2500;
const maxTapMs = 200;

function transferSize(file) {
  return /\.(html|js|css|svg|json|xml|txt)$/.test(file)
    ? gzipSync(readFileSync(file)).length
    : statSync(file).size;
}

async function visit(browser, { path, ready }) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3,
    serviceWorkers: 'block',
  });
  const files = new Set();
  const missing = new Set();
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/_vercel/')) return route.abort();
    let file = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + sep) && file !== root) return route.abort();
    if (statSync(file, { throwIfNoEntry: false })?.isDirectory()) file = resolve(file, 'index.html');
    if (!statSync(file, { throwIfNoEntry: false })?.isFile()) {
      missing.add(url.pathname);
      return route.fulfill({ status: 404 });
    }
    files.add(file);
    return route.fulfill({ path: file });
  });
  await page.addInitScript(() => {
    new PerformanceObserver(list => {
      window.lastPaint = list.getEntries().at(-1).startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  await page.goto(origin + path);
  await page.locator(ready).first().waitFor({ timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => window.lastPaint > 0, null, { timeout: 10000 });
  // Include lazy initial artwork and allow late LCP candidates before the tap.
  await page.waitForTimeout(750);
  const initialFiles = [...files];
  await page.evaluate(() => {
    // Measure an actual touch from pointer down to the first painted open
    // menu frame. This is a lab interaction, not a field INP measurement.
    document.querySelector('#menuButton').addEventListener('pointerdown', event => {
      function checkMenu() {
        if (!document.querySelector('#mobileMenu.is-open')) return requestAnimationFrame(checkMenu);
        requestAnimationFrame(() => { window.menuMs = performance.now() - event.timeStamp; });
      }
      requestAnimationFrame(checkMenu);
    }, { once: true });
  });
  await page.locator('#menuButton').tap();
  await page.waitForFunction(() => window.menuMs > 0, null, { timeout: 5000 });
  const timings = await page.evaluate(() => ({ lcp: window.lastPaint, tap: window.menuMs }));
  await page.close();
  if (missing.size) throw new Error(`${path} missing build assets: ${[...missing].join(', ')}`);
  const bytes = initialFiles.reduce((sum, file) => sum + transferSize(file), 0);
  return { ...timings, kib: bytes / 1024 };
}

const browser = await chromium.launch();
try {
  for (const route of routes) {
    const runs = [];
    for (let sample = 0; sample < 3; sample++) runs.push(await visit(browser, route));
    const median = key => runs.map(run => run[key]).sort((a, b) => a - b)[1];
    const kib = Math.max(...runs.map(run => run.kib));
    const lcp = median('lcp');
    const tap = median('tap');
    console.log(`${route.path}  ${kib.toFixed(1)}/${route.maxKiB} KiB  LCP ${lcp.toFixed(0)}/${maxLcpMs} ms  menu ${tap.toFixed(0)}/${maxTapMs} ms`);
    if (kib > route.maxKiB || lcp > maxLcpMs || tap > maxTapMs) {
      console.error(`Mobile performance budget exceeded on ${route.path}`, runs);
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close();
}
