import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const distRoot = join(process.cwd(), 'dist/client');
const subscribeHtml = join(distRoot, 'newsletter', 'index.html');

describe('infinite grid item click', () => {
  it('defers pointer capture until drag exceeds the click threshold', () => {
    const source = readFileSync(join(process.cwd(), 'src/components/infinite-grid.tsx'), 'utf8');
    expect(source).toMatch(/pointerCaptured\.current/);
    expect(source).toMatch(/pointerDownItemId/);
    expect(source).toMatch(/data-grid-item-id/);
    const pointerDownBlock =
      source.match(/const handlePointerDown[\s\S]*?(?=const handlePointerMove)/)?.[0] ?? '';
    expect(pointerDownBlock).not.toMatch(/setPointerCapture/);
    expect(source).toMatch(/handlePointerMove[\s\S]*setPointerCapture\(e\.pointerId\)/);
  });

  it('opens the cover at the viewport center on Enter or Space', () => {
    const source = readFileSync(join(process.cwd(), 'src/components/infinite-grid.tsx'), 'utf8');
    expect(source).toMatch(/resolveItemAtViewportCenter/);
    expect(source).toMatch(/onKeyDown=\{handleKeyDown\}/);
    expect(source).toMatch(/elementFromPoint/);
    const keyBlock = source.match(/const handleKeyDown[\s\S]*?(?=const assignContainerRef)/)?.[0] ?? '';
    expect(keyBlock).toMatch(/e\.key !== 'Enter' && e\.key !== ' '/);
    expect(keyBlock).toMatch(/onItemClick\(item\)/);
  });

  it('opens an issue from a plain click on the subscribe PoC grid', async () => {
    if (!existsSync(subscribeHtml)) {
      return;
    }

    const { chromium } = await import('playwright');

    const mime: Record<string, string> = {
      '.html': 'text/html',
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.webp': 'image/webp',
      '.woff2': 'font/woff2',
      '.json': 'application/json',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
    };

    const server = createServer((req, res) => {
      let pathname = req.url?.split('?')[0] || '/';
      if (pathname.endsWith('/')) pathname += 'index.html';

      let relative = pathname === '/' ? 'index.html' : pathname.slice(1);
      if (!extname(relative)) {
        const asHtml = `${relative}.html`;
        const asIndex = join(relative, 'index.html');
        if (existsSync(join(distRoot, asHtml))) {
          relative = asHtml;
        } else if (existsSync(join(distRoot, asIndex))) {
          relative = asIndex;
        }
      }

      const file = join(distRoot, relative);
      if (!existsSync(file)) {
        res.writeHead(404);
        res.end('404');
        return;
      }
      res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as { port: number }).port;
    const base = `http://127.0.0.1:${port}`;

    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } });
    await context.addInitScript(() => {
      localStorage.setItem('dh-ui-regression', '1');
    });
    const page = await context.newPage();

    await page.goto(`${base}/newsletter`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.locator('.subscribe-poc-canvas__stage').scrollIntoViewIfNeeded();
    await page.locator('.poc-infinite-grid section').waitFor({ timeout: 30_000 });
    await page.waitForFunction(
      () => document.querySelectorAll('.poc-infinite-grid [data-grid-item-id]').length >= 9,
      undefined,
      { timeout: 30_000 },
    );

    await page.evaluate(() => {
      (window as unknown as { __gridOpenUrl?: string | null }).__gridOpenUrl = null;
      window.open = (url?: string | URL) => {
        (window as unknown as { __gridOpenUrl?: string }).__gridOpenUrl = String(url ?? '');
        return null;
      };
    });

    const touchResult = await page.locator('.poc-infinite-grid section').evaluate(async (grid) => {
      const card = grid.querySelector<HTMLElement>('[data-grid-item-id]')!;
      const touch = (type: string, x: number, y: number, id = 1) =>
        card.dispatchEvent(new PointerEvent(type, {
          bubbles: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1,
          clientX: x, clientY: y,
        }));
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      await frame();
      const before = card.getBoundingClientRect();
      touch('pointerdown', 100, 100);
      touch('pointermove', 101, 128);
      await frame();
      const duringScroll = card.getBoundingClientRect();
      touch('pointercancel', 101, 128);
      touch('pointerdown', 100, 100);
      touch('pointerdown', 120, 100, 2);
      touch('pointerup', 120, 100, 2);
      touch('pointerup', 100, 100);
      return {
        dx: duringScroll.x - before.x, dy: duringScroll.y - before.y,
        opened: (window as unknown as { __gridOpenUrl: string | null }).__gridOpenUrl,
      };
    });
    expect(touchResult).toEqual({ dx: 0, dy: 0, opened: null });

    const clickPoint = await page.evaluate(() => {
      const stage = document.querySelector('.subscribe-poc-canvas__stage');
      if (!stage) return null;
      const rect = stage.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      const card = hit?.closest('[data-grid-item-id]');
      if (!card) return null;
      const cardRect = card.getBoundingClientRect();
      return {
        x: cardRect.left + cardRect.width / 2,
        y: cardRect.top + Math.min(cardRect.height * 0.35, cardRect.height - 8),
        id: card.getAttribute('data-grid-item-id'),
      };
    });
    expect(clickPoint, 'visible grid card at stage center').toBeTruthy();
    if (clickPoint) {
      await page.mouse.click(clickPoint.x, clickPoint.y);
    }

    await page.waitForFunction(
      () => Boolean((window as unknown as { __gridOpenUrl?: string }).__gridOpenUrl),
      undefined,
      { timeout: 10_000 },
    );
    const openedUrl = await page.evaluate(
      () => (window as unknown as { __gridOpenUrl?: string }).__gridOpenUrl ?? null,
    );

    const dragStart = await page.evaluate(() => {
      const stage = document.querySelector('.subscribe-poc-canvas__stage');
      if (!stage) return null;
      const rect = stage.getBoundingClientRect();
      return { x: rect.left + rect.width * 0.3, y: rect.top + rect.height * 0.5 };
    });
    expect(dragStart).toBeTruthy();
    if (dragStart) {
      await page.mouse.move(dragStart.x, dragStart.y);
      await page.mouse.down();
      await page.mouse.move(dragStart.x + 140, dragStart.y + 90);
      await page.mouse.up();
    }

    const openedAfterDrag = await page.evaluate(
      () => (window as unknown as { __gridOpenUrl?: string }).__gridOpenUrl ?? null,
    );

    const stage = page.locator('.subscribe-poc-canvas__stage');
    await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await stage.hover();
    await page.mouse.wheel(0, 240);
    await page.waitForFunction(y => window.scrollY > y, scrollBefore, { timeout: 3000 });
    expect(await stage.locator('section').evaluate(el => getComputedStyle(el).touchAction)).toContain('pan-y');

    await browser.close();
    server.close();

    expect(openedUrl, 'plain click should open an issue URL').toMatch(/^https:\/\//);
    expect(openedAfterDrag, 'drag should not trigger item open').toBe(openedUrl);
  }, 120_000);
});
