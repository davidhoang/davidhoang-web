import assert from 'node:assert/strict';

// Run with touch enabled at 390 × 844, before testing a live fold.
export async function testMobileJourneys(page, base, check) {
  const tap = selector => page.locator(selector).tap();
  const contentInert = () => page.locator('.content-filter-wrapper').evaluate(el => el.inert);
  await page.goto(`${base}/notes`);
  const notesReady = page.locator('#notes-grid[data-initialized=true]');
  await notesReady.waitFor();
  const search = page.locator('#notes-search');
  const filters = page.locator('#notes-filter-toggle');
  await search.waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await filters.getAttribute('aria-expanded'), 'false');
  assert.ok((await search.boundingBox()).y < 700, 'Notes search is within the first screen');
  assert.ok((await page.locator('#notes-grid .index-card').first().boundingBox()).y < 844);
  await filters.tap();
  const targets = await page.locator('#notes-filter-options .filter-pill').evaluateAll(els =>
    els.map(el => el.getBoundingClientRect().height));
  assert.ok(targets.length && targets.every(height => height >= 44));
  await tap('#topic-chips [data-tag=ai]');
  await tap('#stage-chips [data-stage=thoughts]');
  await filters.tap();
  await search.fill('interface');
  const note = page.locator('#notes-grid .index-card:visible');
  assert.equal(await note.count(), 1);
  await note.tap();
  await page.waitForURL(/\/notes\/ai-interface-systems\/?$/);
  await page.goBack();
  await notesReady.waitFor();
  assert.equal(await search.inputValue(), 'interface');
  assert.equal(await note.count(), 1);
  for (const [key, value] of Object.entries({ topic: 'ai', stage: 'thoughts', q: 'interface' })) {
    assert.equal(new URL(page.url()).searchParams.get(key), value);
  }
  check('Notes search and results on first screen, touch filters and Back restoration');

  const menu = page.locator('#mobileMenu');
  const menuButton = page.locator('#menuButton');
  await menuButton.tap();
  await page.locator('#mobileMenu.is-open').waitFor();
  await menuButton.tap();
  await menu.waitFor({ state: 'hidden' });
  assert.equal(await contentInert(), false);
  await menuButton.tap();
  assert.equal(await menu.locator('[data-open-command-palette]').count(), 0);
  await menu.locator('.mobile-menu__links a:focus').waitFor();
  await page.keyboard.press('Control+k');
  await page.locator('#cmdPaletteInput:focus').waitFor();
  assert.equal(await menu.getAttribute('aria-hidden'), 'true');
  assert.equal(await contentInert(), true);
  await page.locator('#cmdPaletteInput').fill('Notes');
  await page.locator('#cmdPaletteResults [data-path="/notes"]').first().waitFor();
  await page.getByRole('button', { name: 'Close search' }).tap();
  await page.locator('#menuButton:focus').waitFor();
  assert.equal(await contentInert(), false);
  check('Search shortcut with the mobile menu open, usable results, focus and background restored');

  await page.goto(`${base}/writing/crafting-a-leadership-portfolio`);
  const contents = page.locator('details.writing-post__contents');
  await contents.locator('summary').tap();
  const section = contents.locator('a[href^="#"]').nth(2);
  const hash = await section.getAttribute('href');
  await section.tap();
  await page.waitForFunction(expected => location.hash === expected, hash);
  assert.equal(await contents.evaluate(el => el.open), false);
  await page.waitForFunction(() => document.querySelector('progress.writing-post__progress')?.value > 0);
  await page.waitForFunction(() => {
    const heading = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!heading || heading !== document.activeElement) return false;
    const { top } = heading.getBoundingClientRect();
    return top >= document.querySelector('.site-nav').getBoundingClientRect().bottom && top < innerHeight;
  });
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.waitForFunction(() => document.querySelector('progress.writing-post__progress')?.value === 100);
  const top = page.locator('#back-to-top');
  await top.waitFor();
  const bounds = await top.boundingBox();
  assert.ok(bounds.height >= 44 && bounds.width >= 44 && bounds.y + bounds.height <= 844);
  await top.tap();
  await page.waitForFunction(() => scrollY < 1 && document.activeElement?.id === 'main-content');
  check('Contents navigation, essay progress, and Back to top touch target and focus');

  const preview = await page.context().browser().newPage({
    javaScriptEnabled: false, hasTouch: true, isMobile: true, viewport: page.viewportSize(),
  });
  try {
    await preview.goto(base);
    const link = preview.locator('a.card-stack-hero-skeleton__card');
    assert.ok(await link.getAttribute('href'));
    // Trial verifies the native link is visible and receives taps without following it off site.
    await link.tap({ trial: true });
  } finally {
    await preview.close();
  }
  check('Native first-card link before JavaScript loads');

  await tap('#daily-theme-toggle');
  await tap('#low-data-mode');
  assert.equal(await page.evaluate(() => localStorage.getItem('low-data-mode')), 'true');
  await tap('#close-calendar');
  const videos = [];
  const recordMedia = request => {
    if (request.resourceType() === 'media') videos.push(request.url());
  };
  page.on('request', recordMedia);
  await page.goto(`${base}/?layout=default`);
  const talk = page.locator('.mobile-deck-dot[aria-label^="Config"]');
  await talk.tap();
  await page.locator('.hero-card[tabindex="0"] img[src*="config-still"]').waitFor();
  await page.locator('.mobile-deck-dot[aria-label^="Proof of Concept"]').tap();
  await page.locator('.mobile-deck-dot[aria-label^="Proof of Concept"][aria-current=true]').waitFor();
  await talk.tap();
  await tap('#daily-theme-toggle');
  assert.ok(await page.locator('#low-data-mode').isChecked());
  assert.deepEqual(videos, []);
  assert.equal(await page.locator('.hero-card-shader-mount').count(), 0);
  page.off('request', recordMedia);
  await tap('#low-data-mode');
  await tap('#close-calendar');
  const playing = () => document.querySelector('.hero-card[tabindex="0"] video')?.paused === false;
  await page.waitForFunction(playing);
  assert.equal(await page.locator('.hero-card-shader-deferred-host').count(), 0);
  await page.evaluate(() => window.scrollTo({ top: 1600, behavior: 'instant' }));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#daily-theme-toggle')).opacity < 1);
  await page.waitForFunction(() => [...document.querySelectorAll('.card-hero-video')].every(video => video.paused));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#daily-theme-toggle')).opacity === '1');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForFunction(playing);
  await page.locator('.mobile-deck-dot[aria-label^="Proof of Concept"]').tap();
  const cover = page.locator('.hero-card[tabindex="0"] img[src*="proof-of-concept-newsletter"]');
  await cover.waitFor();
  await cover.evaluate(img => img.decode());
  assert.equal(await page.locator('.hero-card[tabindex="0"] .card-subtitle').textContent(), 'Newsletter');
  await page.waitForFunction(() => [...document.querySelectorAll('.card-hero-video')].every(video => video.paused));
  await talk.tap();
  await page.waitForFunction(playing);
  assert.equal(await page.locator('.hero-card-shader-deferred-host').count(), 0);
  check('Low-data artwork, offscreen playback pause and resume, and theme control while scrolling');

  await page.goto(`${base}/photos`);
  await page.locator('.photo-feed__figure').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[382, 678], [669, 951], [951, 669]]) {
    await page.setViewportSize({ width, height });
    const { gaps, clear } = await page.evaluate(() => {
      const toggle = document.getElementById('daily-theme-toggle').getBoundingClientRect();
      let bottom = document.querySelector('.page-header__hero').getBoundingClientRect().bottom;
      const gaps = [];
      for (const figure of document.querySelectorAll('.photo-feed__figure')) {
        const rect = figure.getBoundingClientRect();
        gaps.push(rect.left, innerWidth - rect.right, rect.top - bottom);
        bottom = rect.bottom;
      }
      const clear = [...document.querySelectorAll('.photo-feed__meta')].every(meta =>
        meta.getBoundingClientRect().right <= toggle.left);
      return { gaps, clear };
    });
    assert.ok(gaps[0] > 0 && gaps.every(gap => Math.abs(gap - gaps[0]) < 1), `Uneven Photos gaps at ${width}px: ${gaps}`);
    assert.ok(clear, `Photos captions clear the theme control at ${width}px`);
  }
  check('Duo Photos gutters and vertical gaps match through folding and rotation');
}
