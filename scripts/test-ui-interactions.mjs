import assert from 'node:assert/strict';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { contrastRatio } from './lib/contrast.mjs';
import { testMobileJourneys } from './lib/mobile-journeys.mjs';

// Run against an already-started local or preview server.
const base = process.env.UI_TEST_URL || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
});
await context.addInitScript(() => {
  localStorage.setItem('dh-ui-regression', '1');
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const visible = async (selector) => page.locator(`${selector}:visible`).count();
const focused = (selector) => page.locator(selector).evaluate(el => el === document.activeElement);
const check = (message) => console.log(`PASS ${message}`);

try {
  await page.goto(`${base}/notes`);
  await page.locator('#notes-grid[data-initialized=true]').waitFor();
  const noteCard = '#notes-grid .index-card[data-filter-item]';
  const totalNotes = await visible(noteCard);
  await page.getByRole('searchbox', { name: 'Search notes' }).fill('zzzz-no-match');
  assert.equal(await visible(noteCard), 0);
  assert.equal(await page.locator('#notes-results-count').textContent(), '0 notes');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  assert.equal(await visible(noteCard), totalNotes);
  assert.ok(await focused('#notes-search'));
  await page.locator('#topic-chips [data-tag=ai]').click();
  assert.equal(await page.locator('#topic-chips [aria-pressed=true]').count(), 1);
  assert.ok(await visible(noteCard) < totalNotes);
  await page.getByRole('searchbox', { name: 'Search notes' }).fill('interface');
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  assert.ok(await focused('#notes-search'));
  check('Notes search, combined filters, counts, clear button, and empty-state recovery');

  const themeToggle = page.locator('#daily-theme-toggle');
  if ((await themeToggle.count()) > 0) {
    const calendar = page.locator('#theme-calendar');
    assert.equal(await calendar.getAttribute('aria-hidden'), 'true');
    assert.equal(await calendar.evaluate((el) => el.inert), true);
    assert.equal(await page.getByRole('dialog', { name: 'Theme calendar' }).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Close calendar' }).count(), 0);
    await themeToggle.focus();
    for (let i = 0; i < 24; i += 1) {
      await page.keyboard.press('Tab');
      assert.equal(
        await page.evaluate(() => document.getElementById('theme-calendar')?.contains(document.activeElement) ?? false),
        false,
      );
    }
    const axeClosed = await new AxeBuilder({ page }).include('#theme-calendar').analyze();
    assert.deepEqual(axeClosed.violations, []);
    assert.equal(axeClosed.incomplete.length, 0);

    await themeToggle.focus();
    await page.keyboard.press('Enter');
    await calendar.evaluate((el) => el.classList.contains('open')).then((open) => assert.ok(open));
    assert.equal(await calendar.getAttribute('aria-hidden'), 'false');
    assert.equal(await calendar.evaluate((el) => el.inert), false);
    assert.equal(await calendar.getAttribute('aria-modal'), 'true');
    assert.equal(await page.getByRole('dialog', { name: 'Theme calendar' }).count(), 1);
    assert.ok(await page.locator('.content-filter-wrapper').evaluate((el) => el.inert));
    // Entry focus is scheduled on the next frame after the sheet opens.
    await page.locator('#close-calendar:focus').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await calendar.getAttribute('aria-hidden'), 'true');
    assert.ok(await focused('#daily-theme-toggle'));
    await themeToggle.focus();
    await page.keyboard.press('Enter');
    await page.locator('#theme-calendar.open').waitFor();
    await page.locator('#close-calendar:focus').waitFor();
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('#theme-calendar').evaluate((cal) => cal.contains(document.activeElement)));
    await page.keyboard.press('Escape');
    assert.ok(await focused('#daily-theme-toggle'));
    await themeToggle.click();
    await page.locator('#theme-calendar.open').waitFor();
    await page.locator('#close-calendar:focus').waitFor();
    await page.keyboard.press('Meta+k');
    await page.locator('#cmdPaletteResults .cmd-palette-item').first().waitFor();
    assert.ok(await page.locator('.content-filter-wrapper').evaluate((el) => el.inert));
    await page.locator('#close-calendar').click();
    assert.ok(await page.locator('.content-filter-wrapper').evaluate((el) => el.inert));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.content-filter-wrapper').evaluate((el) => el.inert), false);
    check('Theme calendar inert/aria-hidden when closed; keyboard, focus trap, and Escape when open');
    check('Theme calendar + command palette nested page inert restores after both close');
  }

  assert.equal(await page.locator('.cmd-k-hint').count(), 0);
  await page.keyboard.press('Meta+k');
  await page.locator('#cmdPaletteResults .cmd-palette-item').first().waitFor();
  assert.ok(await focused('#cmdPaletteInput'));
  assert.equal(await page.locator('#cmdPaletteInput').getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('.cmd-palette-dropdown').getAttribute('role'), 'dialog');
  assert.equal(await page.locator('.cmd-palette-dropdown').getAttribute('aria-modal'), 'true');
  assert.equal(
    await page.locator('.cmd-palette-dropdown').getAttribute('aria-labelledby'),
    'cmdPaletteInput',
  );
  assert.ok(await page.locator('.content-filter-wrapper').evaluate((el) => el.inert));
  await page.locator('#cmdPaletteInput').fill('design');
  assert.ok(await visible('.cmd-palette-item') > 0);
  await page.keyboard.press('ArrowDown');
  assert.ok(await page.locator('#cmdPaletteInput').getAttribute('aria-activedescendant'));
  const highlightedBg = await page
    .locator('#cmdPaletteResults .cmd-palette-item.is-highlighted')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.match(
    highlightedBg,
    /0\.(?:1[4-9]|[2-9]\d)|(?:^|\D)(?:1[4-9]|[2-9]\d)(?:\.\d+)?%\)/,
    `keyboard highlight should be visibly stronger than resting rows (got ${highlightedBg})`,
  );
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#cmdPalette').evaluate((el) => el.closest('.site-nav')?.classList.contains('cmd-palette-active') ?? false), false);
  assert.equal(await page.locator('.cmd-palette-dropdown').getAttribute('role'), null);
  assert.equal(await page.locator('.cmd-palette-dropdown').getAttribute('aria-modal'), null);
  assert.equal(await page.locator('.content-filter-wrapper').evaluate((el) => el.inert), false);
  check('Search keyboard entry, results, navigation, dialog semantics, inert background, and Escape');

  await page.locator('.desktop-nav a[href="/writing"]').click();
  await page.waitForURL('**/writing');
  await page.locator('.writing-view-tabs[data-initialized=true]').waitFor();
  assert.equal(await page.locator('.desktop-nav a[href="/writing"]').getAttribute('aria-current'), 'page');
  await page.getByRole('tab', { name: 'Editorial', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByRole('tab', { name: 'List', exact: true }).getAttribute('aria-selected'), 'true');
  assert.equal(await visible('[data-view-panel]'), 1);
  assert.ok(await visible('.writing-feed__item') > 0);
  assert.equal(await visible('.writing-spotlight'), 0);
  assert.equal(await page.locator('.writing-toolbar, .writing-filter-chips').count(), 0);
  await page.keyboard.press('End');
  assert.equal(await page.getByRole('tab', { name: 'Graph', exact: true }).getAttribute('aria-selected'), 'true');
  assert.equal(await visible('[data-view-panel]'), 1);
  await page.keyboard.press('Home');
  assert.equal(await page.getByRole('tab', { name: 'Editorial' }).getAttribute('tabindex'), '0');
  assert.equal(await visible('.writing-spotlight'), 1);
  check('Writing tabs, arrow/Home/End keys, semantic panels, and spotlight hidden outside Editorial');

  await page.locator('.writing-spotlight__link').click();
  await page.waitForURL(/\/writing\/.+/);
  await page.waitForFunction(() => document.querySelector('.desktop-nav a[href="/writing"]')?.getAttribute('aria-current') === 'location');
  assert.equal(await visible('[data-share-native]'), 0);
  check('Persistent navigation updates on article routes; unsupported native sharing stays hidden');

  assert.equal(await page.locator('.writing-post__header .text-eyebrow').count(), 0);
  const article = await page.locator('.writing-post__prose').boundingBox();
  const newsletter = await page.locator('.writing-post > .sidebar--meta-inline').boundingBox();
  assert.ok(Math.abs(article.x + article.width / 2 - page.viewportSize().width / 2) <= 1);
  assert.ok(newsletter.y >= article.y + article.height);
  check('Writing keeps the article centered with newsletter and social links below');

  const topicLinks = page.locator('.writing-post__tags .tag-link');
  assert.ok(await topicLinks.count() > 0);
  assert.match(await topicLinks.first().getAttribute('href'), /^\/writing\/tag\/.+/);
  check('Article topics link to tag listing pages');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#menuButton').click();
  await page.locator('#mobileMenu.is-open').waitFor();
  const primaryLinks = ['About', 'Projects', 'Writing', 'Featured', 'Newsletter'];
  assert.deepEqual(await page.locator('.desktop-nav a').allTextContents(), primaryLinks);
  assert.deepEqual(await page.locator('.mobile-menu__links a').allInnerTexts(), primaryLinks);
  assert.equal(await page.locator('.site-nav [data-open-command-palette], #mobileMenu [data-open-command-palette]').count(), 0);
  assert.equal(await page.locator('#mobileMenu').getAttribute('role'), 'dialog');
  assert.equal(await page.locator('#mobileMenu').getAttribute('aria-modal'), 'true');
  assert.equal(await page.locator('#mobileMenu').getAttribute('aria-label'), 'Mobile menu');
  assert.ok(await page.locator('.content-filter-wrapper').evaluate(el => el.inert));
  await page.locator('#mobileMenu .mobile-menu__links > li:first-child > a:focus').waitFor();
  await page.keyboard.press('Shift+Tab');
  assert.ok(await focused('#menuButton'));
  await page.keyboard.press('Shift+Tab');
  assert.ok(await page.locator('#mobileMenu a').last().evaluate(el => el === document.activeElement));
  await page.keyboard.press('Tab');
  assert.ok(await focused('#menuButton'));
  await page.keyboard.press('Escape');
  assert.ok(await focused('#menuButton'));
  assert.equal(await visible('#mobileMenu'), 0);
  assert.equal(await page.locator('#mobileMenu').getAttribute('role'), null);
  assert.equal(await page.locator('#mobileMenu').getAttribute('aria-modal'), null);
  assert.equal(await page.locator('.content-filter-wrapper').evaluate(el => el.inert), false);
  await page.locator('#menuButton').click();
  await page.locator('#mobileMenu.is-open').waitFor();
  await page.locator('#mobileMenu a[href="/newsletter"]').click();
  await page.waitForURL('**/newsletter');
  assert.equal(await page.locator('body').evaluate(el => el.classList.contains('mobile-menu-open')), false);
  check('Mobile menu focus loop, inert background, Escape, reduced motion, and route cleanup');

  assert.ok(await page.locator('#paid-offer-heading').isVisible());
  assert.ok(await page.locator('#start-here-heading').isVisible());
  assert.equal(await page.locator('.issue-pick').count(), 9);
  await page.locator('form[data-substack-signup][data-initialized=true]').waitFor();
  const signup = page.locator('form[data-substack-signup]');
  const email = signup.locator('input');
  const subscribe = signup.getByRole('button', { name: 'Subscribe' });
  await signup.scrollIntoViewIfNeeded();
  assert.ok(await subscribe.evaluate(el => el.classList.contains('primary-cta') && el.offsetHeight >= 44));
  const feedback = signup.locator('[data-signup-status]');
  assert.equal(await email.getAttribute('placeholder'), 'you@example.com');
  assert.equal(await email.evaluate(el => el.checkValidity()), false);
  assert.ok(
    await email.evaluate((el) => {
      const section = el.closest('section.newsletter-free-signup');
      return section instanceof HTMLElement && section.querySelector('input') === el;
    }),
    'Free signup email field should live in the bottom newsletter section',
  );

  // Intercept fetch itself. Canceling the form's default action still sends a real request.
  const pending = Promise.withResolvers();
  let attempts = 0;
  await page.route('**/api/newsletter-subscribe', async route => {
    attempts++;
    if (attempts === 1) {
      await pending.promise;
      return route.abort();
    }
    if (attempts === 2) {
      return route.fulfill({ status: 400, json: { ok: false, errors: ['Check your email address.'] } });
    }
    return route.fulfill({ json: { ok: true } });
  });
  await email.fill('ui-check@example.com');
  const initialSize = await subscribe.evaluate(el => [el.offsetWidth, el.offsetHeight]);
  await Promise.all([page.waitForRequest('**/api/newsletter-subscribe'), subscribe.click()]);
  assert.deepEqual(await subscribe.evaluate(el => [el.offsetWidth, el.offsetHeight]), initialSize);
  assert.equal(await signup.getAttribute('aria-busy'), 'true');
  assert.ok(await subscribe.isDisabled());
  assert.equal(await email.isEditable(), false);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  pending.resolve();
  assert.ok(await subscribe.isEnabled());
  assert.ok(await email.isEditable());
  assert.equal(await signup.getAttribute('aria-busy'), null);
  await subscribe.click();
  await feedback.filter({ hasText: 'Check your email address.' }).waitFor();
  assert.equal(await email.inputValue(), 'ui-check@example.com');
  await email.fill('reader@example.com');
  assert.equal(await feedback.textContent(), '');
  await email.press('Enter');
  await feedback.filter({ hasText: 'Check your inbox' }).waitFor();
  assert.equal(await email.inputValue(), '');
  assert.ok(await email.isEditable());
  assert.equal(attempts, 3);
  check('Newsletter funnel layout, bottom free signup, loading, browser Back, retry and confirmation');

  await page.goto(`${base}/notes/ai-creativity-tools`);
  await page.locator('[data-share-controls][data-initialized=true]').waitFor();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => new Promise(resolve => { window.finishCopy = resolve; }) },
    });
  });
  const copyLink = page.locator('[data-share-copy]');
  await copyLink.press('Enter');
  assert.equal(await copyLink.getAttribute('data-copy-state'), 'pending');
  assert.ok(await focused('[data-share-copy]'));
  await page.evaluate(() => window.finishCopy());
  await page.locator('[data-copy-state=copied]').waitFor();
  assert.ok(await focused('[data-share-copy]'));
  check('Copy link retains keyboard focus during and after the clipboard write');

  await page.goto(`${base}/bookshelf`);
  await page.getByRole('button', { name: 'Fiction', exact: true }).click();
  const iliad = page.getByRole('link', { name: 'The Iliad by Homer' });
  const spine = await iliad.locator('.binding').boundingBox();
  assert.ok(Math.abs(spine.height - spine.width * 46 / 213) < 0.1, 'Iliad spine proportions');
  await page.getByRole('button', { name: 'Comic Books', exact: true }).focus();
  await page.keyboard.press('Tab');
  assert.ok(await focused('[data-book="the-iliad"]'));
  assert.equal(await page.locator('.book-label:visible').textContent(), 'The Iliad');
  await page.keyboard.press('Enter');
  const reader = page.getByRole('dialog', { name: 'The Iliad' });
  await reader.getByAltText('Cover of The Iliad').evaluate(image => image.decode());
  const bookCover = await reader.locator('.book-stage').boundingBox();
  const depth = await reader.locator('.book-edge').evaluate(el => parseFloat(getComputedStyle(el).height));
  assert.ok(Math.abs(bookCover.width - bookCover.height * 145 / 213) < 0.1, 'Iliad cover proportions');
  assert.ok(Math.abs(depth - bookCover.height * 46 / 213) < 0.1, 'Iliad page depth');
  assert.equal(new URL(page.url()).hash, '#the-iliad');
  assert.equal(await reader.getByRole('link').getAttribute('href'), 'https://www.goodreads.com/book/show/1371.The_Iliad');
  await page.keyboard.press('ArrowRight');
  await reader.waitFor({ state: 'hidden' });
  assert.ok(await page.getByRole('dialog').isVisible());
  await page.keyboard.press('Escape');
  await page.waitForURL(`${base}/bookshelf`);
  assert.ok(await focused('[data-book="the-iliad"]'));
  await page.getByRole('button', { name: 'List view' }).click();
  await page.getByRole('link', { name: /The Iliad/ }).click();
  await reader.waitFor();
  await page.goBack();
  await reader.waitFor({ state: 'hidden' });
  check('Bookshelf mobile selection, cover, Goodreads link, keyboard, list view, and history');

  await page.setViewportSize({ width: 1056, height: 948 });
  await page.getByRole('button', { name: 'Stack view' }).click();
  const thin = page.locator('[data-book="batman-year-one"]');
  const comic = await thin.boundingBox();
  const epic = await iliad.boundingBox();
  assert.ok(Math.abs(comic.height - epic.height * 6 / 46) < 0.1, 'Stacks share a physical scale');
  await thin.hover();
  assert.equal(await thin.locator('.binding').evaluate(el => getComputedStyle(el).transform), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await iliad.hover();
  await page.waitForFunction(() => {
    const link = document.querySelector('[data-book="the-iliad"]');
    return link.querySelector('.binding').getBoundingClientRect().x < link.getBoundingClientRect().x - 12;
  });
  const pulled = await iliad.locator('.binding').boundingBox();
  // Chromium can round transformed bounding boxes by a fraction of a pixel.
  for (const axis of ['width', 'height', 'y']) {
    assert.ok(Math.abs(pulled[axis] - epic[axis]) < 0.01, `Pull preserves ${axis}`);
  }
  await page.mouse.move(0, 0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  check('Bookshelf physical scale, reduced motion, and horizontal pull without zoom');

  for (const width of [320, 390, 639, 640, 669, 767, 768, 1024, 1025, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 });
    for (const route of ['/', '/about', '/featured', '/writing', '/notes', '/newsletter', '/bookshelf']) {
      const response = await page.goto(`${base}${route}`);
      assert.equal(response.status(), 200, `${route} HTTP status`);
      await page.locator('main').waitFor();
      // Measure the hydrated hero, not its Suspense placeholder.
      if (route === '/') await page.locator('.card-stack-hero--layout-ready').waitFor();
      const metrics = await page.evaluate(() => {
        const nav = document.querySelector('.site-nav');
        const hero = document.querySelector('.page-header--image');
        const heroRect = hero?.getBoundingClientRect();
        return {
          width: document.documentElement.clientWidth,
          scroll: document.documentElement.scrollWidth,
          navPosition: getComputedStyle(nav).position,
          navHeight: nav.getBoundingClientRect().height,
          hero: heroRect && { left: heroRect.left, top: heroRect.top, width: heroRect.width },
        };
      });
      assert.ok(metrics.scroll <= metrics.width + 1, `${route} overflows at ${width}px`);
      assert.equal(metrics.navPosition, 'fixed');
      assert.equal(Math.round(metrics.navHeight), width <= 639 ? 56 : 48);
      if (route === '/newsletter') {
        const columns = await page.locator('.issue-pick').evaluateAll(cards =>
          new Set(cards.map(card => Math.round(card.getBoundingClientRect().left))).size,
        );
        assert.equal(columns, width < 768 ? 1 : 3, `Newsletter card columns at ${width}px`);
        const grid = await page.locator('.newsletter-start-list').boundingBox();
        const gutter = await page.locator('main').evaluate(el => parseFloat(getComputedStyle(el).paddingLeft));
        assert.ok(Math.abs(grid.x - gutter) <= 1 && Math.abs(grid.width - (metrics.width - 2 * gutter)) <= 1,
          `Popular issues should fill the page between the gutters at ${width}px`);
      }
      if (metrics.hero) {
        assert.ok(Math.abs(metrics.hero.left) <= 1 && Math.abs(metrics.hero.top) <= 1, `${route} hero alignment at ${width}`);
        assert.ok(metrics.hero.width >= metrics.width, `${route} hero width at ${width}`);
      }
    }
    check(`Seven main routes: viewport safety, fixed nav, and flush heroes at ${width}px`);
  }
  // The opening passage can have just one photo. Scroll to an actual stack.
  async function openBioStack(browserPage) {
    const panel = browserPage.getByRole('tabpanel', { name: 'Long Form' });
    const photos = await panel.evaluate(el => {
      const starts = [...el.querySelectorAll('[data-bio-photo]:has(+ [data-bio-photo])')]
        .filter(node => !node.previousElementSibling?.hasAttribute('data-bio-photo'));
      const first = starts.find(node => node.hasAttribute('data-caption')) ?? starts[0];
      first.scrollIntoView({ block: 'center', behavior: 'instant' });
      const items = [];
      for (let node = first; node?.hasAttribute('data-bio-photo'); node = node.nextElementSibling) {
        items.push({ src: node.dataset.bioPhoto, caption: node.dataset.caption ?? '' });
      }
      return items;
    });
    await browserPage.waitForFunction(src =>
      document.querySelector('.bio-photos .current img')?.getAttribute('src') === src, photos[0].src);
    return photos;
  }
  await page.goto(`${base}/about?layout=default`);
  const bio = page.getByRole('tabpanel', { name: 'Long Form' });
  const bioNav = bio.locator('.contents-nav__inner');
  const sectionLinks = bioNav.getByRole('link');
  const bioHeadings = bio.locator('.bio-prose > h3[id]');
  assert.deepEqual(await sectionLinks.evaluateAll(links => links.map(a => a.hash)),
    await bioHeadings.evaluateAll(headings => headings.map(h => '#' + h.id)));
  const jump = sectionLinks.nth(2);
  await jump.click();
  await page.waitForFunction(() => document.querySelector('.contents-nav [aria-current]')?.hash === location.hash);
  assert.ok(await jump.evaluate(link => {
    const style = getComputedStyle(link);
    const inactive = link.closest('nav').querySelector('a:not([aria-current])');
    return parseFloat(style.fontSize) >= 16 && Number(style.fontWeight) > Number(getComputedStyle(inactive).fontWeight);
  }), 'Contents use readable text and emphasize the current section');
  assert.ok(await sectionLinks.evaluateAll(links => links.every(link => {
    const dot = getComputedStyle(link.parentElement, '::before');
    const connector = getComputedStyle(link.parentElement, '::after');
    const active = link.hasAttribute('aria-current');
    return parseFloat(dot.width) > 0 && dot.width === dot.height &&
      (dot.backgroundColor === getComputedStyle(link).color) === active &&
      (connector.content !== 'none') === !!link.parentElement.nextElementSibling;
  })), 'Each heading has a dot, only the current dot matches its label, and the line ends at the last dot');
  const headingBox = await bioHeadings.nth(2).boundingBox();
  const contentsBox = await bioNav.boundingBox();
  assert.ok(contentsBox.x + contentsBox.width <= headingBox.x && headingBox.y >= 72 && headingBox.y < 120);
  await sectionLinks.nth(3).click();
  assert.equal((await bioNav.boundingBox()).y, contentsBox.y, 'The contents should stick between sections');
  await page.getByRole('tab', { name: 'Medium' }).click();
  assert.equal(await page.locator('.bio-content.active .contents-nav').count(), 0);
  await page.getByRole('tab', { name: 'Long Form' }).click();
  check('About contents follow the active bio and link to its H3s below the fixed navigation');

  const originalViewport = page.viewportSize();
  for (const width of [1056, 1323]) {
    await page.setViewportSize({ width, height: 948 });
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await bioNav.evaluate(inner =>
      inner.scrollHeight <= inner.clientHeight && inner.scrollWidth <= inner.clientWidth
    ), `All About headings fit without an inner scrollbar at ${width}px`);
  }
  check('About contents fit when labels wrap in a narrower margin');

  // Keep native lazy loading. A wide photo above the viewport used to revert
  // to 4:3 as the browser skipped it, moving everything below it by ~195px.
  const inlineImages = bio.locator('.bio-inline-photo img');
  if (await inlineImages.count() > 1) {
    const drift = await inlineImages.last().evaluate(async image => {
      const origin = image.getBoundingClientRect().top + scrollY;
      let max = 0;
      for (let offset = 400; offset >= 0; offset -= 16) {
        window.scrollTo({ top: origin - offset, behavior: 'instant' });
        await new Promise(requestAnimationFrame);
        max = Math.max(max, Math.abs(image.getBoundingClientRect().top + scrollY - origin));
      }
      return max;
    });
    assert.ok(drift < 1, `Inline photo moved by ${drift}px while scrolling`);
    check('Inline images keep their reading positions as earlier photos leave the screen');
  }
  await page.setViewportSize(originalViewport);
  const markers = bio.locator('[data-bio-photo]:not([data-bio-photo] + [data-bio-photo])');
  const placements = new Set();
  for (const marker of await markers.all()) {
    const src = await marker.evaluate(el => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      return el.dataset.bioPhoto;
    });
    await page.waitForFunction(src =>
      document.querySelector('.bio-photos .current img')?.getAttribute('src') === src, src);
    const slot = page.locator('.photo-slot:has(.current)');
    const area = await slot.boundingBox();
    const prose = await bio.boundingBox();
    const nav = await bioNav.boundingBox();
    assert.ok(area.x + area.width <= prose.x || area.x >= prose.x + prose.width);
    assert.ok(area.x >= nav.x + nav.width || area.y + area.height <= nav.y || area.y >= nav.y + nav.height);
    placements.add(await slot.getAttribute('data-position'));
  }
  assert.ok(placements.size > 1);
  check('Scrolling photos use multiple positions clear of the text and sticky contents');

  // Scrub the actual entrance so the trajectory check is independent of frame rate.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const firstPhoto = await markers.first().evaluate(el => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    return el.dataset.bioPhoto;
  });
  await page.waitForFunction(src =>
    document.querySelector('.bio-photos .current img')?.getAttribute('src') === src, firstPhoto);
  const slide = await page.locator('.bio-photos .current > :first-child').evaluate(photo => {
    const animations = photo.getAnimations();
    const move = animations.find(a => a.transitionProperty === 'translate');
    const spin = animations.find(a => a.transitionProperty === 'rotate');
    const { delay, duration } = move.effect.getTiming();
    const positions = [0, 0.5, 1].map(t => {
      for (const a of [move, spin]) {
        a.pause();
        a.currentTime = delay + duration * t;
      }
      const box = photo.getBoundingClientRect();
      return { x: box.left + box.width / 2, outside: box.left >= innerWidth || box.right <= 0 };
    });
    for (const a of [move, spin]) a.finish();
    return { positions, clip: getComputedStyle(photo.closest('.photo-slot')).overflowX };
  });
  const [start, halfway, end] = slide.positions;
  assert.ok(start.outside && !end.outside && slide.clip === 'visible');
  const progress = (halfway.x - start.x) / (end.x - start.x);
  assert.ok(progress > 0.65 && progress < 0.9, 'Most travel happens before the halfway point');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  check('Photos slide from the screen edge and slow down across the full margin');

  const comicLink = bio.locator('a[href="/images/about/img-amazing-spider-man.webp"]').first();
  if (await comicLink.count() && await bio.locator('[data-bio-carnage]').count()) {
    const scene = page.locator('.bio-carnage');
    const cover = page.locator('.bio-photos .current.preview img[src$="img-amazing-spider-man.webp"]');
    await comicLink.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await comicLink.hover();
    await cover.waitFor();
    assert.ok(await scene.isHidden(), 'Reduced motion skips the attack');
    await page.mouse.move(0, 0);
    await cover.waitFor({ state: 'hidden' });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await bio.locator('[data-bio-carnage]').first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.locator('.bio-photos[data-visible]').waitFor({ state: 'detached' });
    assert.ok(await scene.isHidden(), 'Scrolling alone leaves Carnage hidden');
    await comicLink.hover();
    await cover.waitFor();
    await scene.waitFor();
    assert.ok(await scene.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.bottom === innerHeight && getComputedStyle(el).pointerEvents === 'none';
    }));
    await scene.waitFor({ state: 'hidden', timeout: 5000 });
    await page.mouse.move(0, 0);
    await comicLink.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await scene.waitFor();
    await page.keyboard.press('Escape');
    assert.ok(await scene.isHidden(), 'Escape cancels playback');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    check('Comic hover and focus trigger Carnage alongside the cover and respect reduced motion');
  }

  const inlinePhoto = inlineImages.first();
  if (await inlinePhoto.count()) {
    await inlinePhoto.scrollIntoViewIfNeeded();
    await inlinePhoto.evaluate(img => img.decode());
    const photoBox = await inlinePhoto.boundingBox();
    const textBox = await bio.boundingBox();
    assert.ok(Math.abs(photoBox.x - textBox.x) < 1 && Math.abs(photoBox.width - textBox.width) < 1);
    check('Inline photos load within the reading column');
  }

  const photoWords = bio.locator('.bio-photo-link');
  for (const i of [0, 1]) {
    const trigger = photoWords.nth(i);
    await trigger.evaluate(link => link.scrollIntoView({ block: 'center', behavior: 'instant' }));
    // A wrapped link can have empty space at the center of its bounding box.
    const point = await trigger.evaluate(link => {
      const rect = link.getClientRects()[0];
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    await page.mouse.move(point.x, point.y);
    const preview = page.locator('.bio-photos .current.preview');
    await preview.waitFor();
    const box = await preview.boundingBox();
    const linkBox = await trigger.boundingBox();
    assert.ok(box.y > linkBox.y + linkBox.height, 'Photo previews must clear their links');
    assert.equal(box.x + box.width / 2 < page.viewportSize().width / 2, i === 0);
    await page.mouse.move(0, 0);
    await preview.waitFor({ state: 'hidden' });
  }
  check('Linked photos alternate between the two lower positions and dismiss on pointer exit');

  const stackPhotos = await openBioStack(page);
  const activePhotos = page.locator('.bio-photos .current > :is(img, figure)');
  await activePhotos.first().waitFor();
  assert.equal(await activePhotos.first().evaluate(img => getComputedStyle(img).transitionDuration), '0s');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const deal = await activePhotos.evaluateAll(cards => cards.map(card => {
    const style = getComputedStyle(card);
    const image = card.querySelector('img') ?? card;
    return {
      delay: parseFloat(style.transitionDelay),
      duration: parseFloat(style.transitionDuration),
      ready: image.complete && image.naturalWidth > 0,
    };
  }));
  assert.ok(deal.length > 1 && deal.every(photo => photo.ready && photo.duration > 0));
  assert.ok(deal[0].delay > deal.at(-1).delay, 'The back photo slides in first');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  check('About stacks load before sliding into place in order and respect reduced motion');
  await page.getByRole('button', { name: 'Keep photos spread' }).hover();
  await page.locator('.bio-photos[data-spread]').waitFor();
  assert.deepEqual(await activePhotos.evaluateAll(cards => cards.map(card => ({
    src: (card.querySelector('img') ?? card).getAttribute('src'),
    caption: card.querySelector('figcaption')?.textContent ?? '',
  }))), stackPhotos);
  check('Spread photos keep their own optional Markdown captions');
  const destination = bio.getByRole('link', { name: 'odyssey', exact: true });
  const previewTitle = page.locator('.bio-photos .current .link-preview strong');
  await destination.hover();
  await previewTitle.waitFor();
  assert.equal(await previewTitle.innerText(), 'Career Odyssey');
  await page.mouse.move(0, 0);
  await destination.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await previewTitle.waitFor();
  await page.keyboard.press('Escape');
  await previewTitle.waitFor({ state: 'hidden' });
  assert.ok(await destination.evaluate(el => el === document.activeElement));
  check('About links preview on hover and keyboard focus and dismiss without moving focus');

  const touchContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const touchPage = await touchContext.newPage();
  touchPage.on('pageerror', (error) => errors.push(error.message));
  await testMobileJourneys(touchPage, base, check);

  // Exercise a live fold. Reloading between widths misses stale focus and menu locks.
  await touchPage.emulateMedia({ reducedMotion: 'reduce' });
  const cover = { width: 382, height: 678 };
  await touchPage.setViewportSize(cover);
  await touchPage.goto(`${base}/?layout=default`);
  const deck = touchPage.locator('.card-stack-hero--layout-ready .cards-wrapper');
  const dots = touchPage.locator('.mobile-deck-dot');
  await dots.first().waitFor();
  await touchPage.evaluate(() => document.fonts.ready);
  assert.match(await deck.evaluate(el => getComputedStyle(el).touchAction), /pinch-zoom/);
  const picker = await touchPage.locator('.mobile-deck-dots').boundingBox();
  assert.ok(picker.y + picker.height <= cover.height, 'Cover picker fits on screen');
  await dots.nth(2).tap();
  await touchPage.locator('#menuButton').tap();
  await touchPage.locator('#mobileMenu.is-open').waitFor();
  // A desktop-only template must not replace the deck when the phone opens.
  await touchPage.evaluate(() => document.documentElement.setAttribute('data-hero-layout', 'scattered'));
  for (const [width, height] of [[669, 951], [867, 669], [951, 585], [951, 669]]) {
    await touchPage.setViewportSize({ width, height });
    await touchPage.locator('#mobileMenu').waitFor({ state: 'hidden' });
    await touchPage.locator('.card-stack-hero--stacked-fan .cards-wrapper:not(.cards-wrapper--mobile-stack)').waitFor();
    assert.equal(await touchPage.locator('.content-filter-wrapper').evaluate(el => el.inert), false);
    assert.equal(await dots.count(), 0);
    const navFits = await touchPage.locator('.site-nav').evaluate(nav => {
      const bounds = nav.getBoundingClientRect();
      return [...nav.querySelectorAll('a')].every(link => {
        const r = link.getBoundingClientRect();
        return r.width >= 44 && r.height >= 44 && r.left >= bounds.left && r.right <= bounds.right;
      });
    });
    assert.ok(navFits, `All navigation links fit and have touch targets at ${width}px`);
    await touchPage.waitForFunction(() => {
      const cards = [...document.querySelectorAll('.card-stack-hero--stacked-fan .hero-card')];
      const section = document.querySelector('.home-content-start');
      return section?.getBoundingClientRect().top <= innerHeight && cards.length > 1 && cards.every(card => {
        const rect = card.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth;
      });
    });
  }
  await touchPage.setViewportSize(cover);
  await dots.nth(2).waitFor();
  assert.equal(await dots.nth(2).getAttribute('aria-current'), 'true');
  await touchPage.setViewportSize({ width: 669, height: 951 });
  const fanLink = deck.locator('.hero-card').last();
  await touchPage.locator('.cards-wrapper:not(.cards-wrapper--mobile-stack)').waitFor();
  await fanLink.focus();
  await touchPage.setViewportSize(cover);
  await dots.last().waitFor();
  assert.ok(await fanLink.evaluate(el => el === document.activeElement && el.tabIndex === 0 && !el.ariaHidden));
  assert.equal(await deck.locator('.hero-card[tabindex="0"]').count(), 1);
  await touchPage.emulateMedia({ reducedMotion: 'no-preference' });
  check('Duo cover, open, rotate and fold back with menu cleanup, card selection and keyboard focus');

  const textSpacing = `
    * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
    p { margin-bottom: 2em !important; }
  `;
  await touchPage.setViewportSize({ width: 320, height: 740 });
  await touchPage.goto(`${base}/about?layout=default`);
  await touchPage.locator('.bio-contents summary').tap();
  const mobileSection = touchPage.locator('.bio-contents a').nth(2);
  await mobileSection.tap();
  await touchPage.waitForFunction(() => {
    const heading = document.querySelector('.bio-prose h3:target');
    const photo = document.querySelector('.bio-photos');
    return heading && heading.getBoundingClientRect().top >= photo.getBoundingClientRect().bottom
      && heading.getBoundingClientRect().bottom <= innerHeight;
  });
  check('Mobile bio contents land below the sticky photo');
  const bioTabs = touchPage.getByRole('tablist', { name: 'Bio versions' });
  const labels = await bioTabs.getByRole('tab').allTextContents();
  assert.deepEqual(labels.map(label => label.trim()), ['Long Form', 'Medium', 'Speaker bio', 'TLDR;', 'Social length']);
  const stack = touchPage.getByRole('button', { name: 'Keep photos spread' });
  await openBioStack(touchPage);
  await stack.tap();
  assert.equal(await stack.getAttribute('aria-pressed'), 'true');
  await touchPage.keyboard.press('Escape');
  assert.equal(await stack.getAttribute('aria-pressed'), 'false');
  const word = touchPage.getByRole('tabpanel').locator('.bio-photo-link').first();
  await word.tap();
  const photoSrc = await word.evaluate(link => link.href);
  await touchPage.waitForFunction(src => document.querySelector('.photo-group.current img')?.src === src, photoSrc);
  assert.equal(new URL(touchPage.url()).pathname, '/about');
  await word.tap();
  await touchPage.locator('.bio-photos .current:not(.preview) img').first().waitFor();
  check('About photo stacks open on tap and word previews return to the current passage');

  for (const adjusted of [false, true]) {
    if (adjusted) await touchPage.addStyleTag({ content: textSpacing });
    await touchPage.evaluate(() => document.fonts.ready);
    const { allFit, allTallEnough } = await bioTabs.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const tabs = [...el.querySelectorAll('[role=tab]')].map(tab => tab.getBoundingClientRect());
      return {
        allFit: el.scrollWidth <= el.clientWidth + 1 && tabs.every(tab =>
          tab.left >= bounds.left - 1 && tab.right <= bounds.right + 1),
        allTallEnough: tabs.every(tab => tab.height >= 44),
      };
    });
    assert.ok(allFit, `All bio tabs should fit at 320px${adjusted ? ' with custom text spacing' : ''}`);
    assert.ok(allTallEnough, 'Bio tabs should retain 44px touch targets');
  }
  const long = bioTabs.getByRole('tab', { name: 'Long Form', selected: true });
  await long.press('End');
  await bioTabs.getByRole('tab', { name: 'Social length', selected: true }).press('Home');
  assert.ok(await long.evaluate(tab => tab === document.activeElement && tab.tabIndex === 0));
  assert.ok(await long.evaluate(tab => {
    const style = getComputedStyle(tab);
    return tab.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
  }), 'The keyboard-focused bio tab should have a visible outline');
  assert.ok(await touchPage.getByRole('tabpanel', { name: 'Long Form' }).isVisible());
  await bioTabs.getByRole('tab', { name: 'Social length' }).tap();
  assert.ok(await touchPage.getByRole('tabpanel', { name: 'Social length' }).isVisible());
  check('About bio tabs fit and retain touch and keyboard access at 320px with custom text spacing');

  for (const [route, href] of [
    ['/writing', '/writing/the-four-types-of-software-in-the-future'],
    ['/writing/tag/software', '/writing/the-four-types-of-software-in-the-future'],
    ['/notes', '/notes/dynamic-interfaces'],
  ]) {
    await touchPage.goto(`${base}${route}?layout=default`);
    await touchPage.addStyleTag({ content: textSpacing });
    await touchPage.evaluate(() => document.fonts.ready);
    const preview = touchPage.locator(`.index-card[href="${href}"] .index-card__deck`);
    assert.ok(await preview.isVisible(), `Expected a card preview on ${route}`);
    const { width, scrollWidth, height, scrollHeight } = await preview.evaluate(el => ({
      width: el.clientWidth, scrollWidth: el.scrollWidth,
      height: el.clientHeight, scrollHeight: el.scrollHeight,
    }));
    assert.ok(scrollWidth <= width + 1 && scrollHeight <= height + 1,
      `${route} preview clips under custom text spacing (${width}×${height} vs ${scrollWidth}×${scrollHeight})`);
  }
  await touchContext.close();
  check('Shared Writing, topic, and Notes previews fit at 320px with custom text spacing');

  for (const [colorScheme, route, width] of [
    ['dark', '/newsletter', 1440],
    ['light', '/design-resources', 1025],
    ['dark', '/featured', 390],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme });
    await page.goto(`${base}${route}?layout=default`);
    await page.evaluate(() => document.fonts.ready);
    const title = page.locator('.page-header--image .page-header__title');
    const { color, wraps } = await title.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return { color: getComputedStyle(el).color, wraps: range.getClientRects().length > 1 };
    });
    if (route === '/design-resources') assert.ok(wraps, 'Expected a multi-line image-hero heading');
    // A white image is the brightest possible background. Test the local scrim
    // by itself, without help from the full-image overlay or the text shadow.
    await page.addStyleTag({ content: `
      .page-header--image .page-header__hero { background: white !important; }
      .page-header--image .page-header__hero::before { background: none !important; }
      .page-header__image, .page-header__hero-shader-mount { visibility: hidden !important; }
      .page-header--image .page-header__title { color: transparent !important; text-shadow: none !important; }
    ` });
    const { channels } = await sharp(await title.screenshot({ animations: 'disabled' })).stats();
    const rgbHex = (rgb) => rgb.map(c => Number(c).toString(16).padStart(2, '0')).join('');
    const ratio = contrastRatio(rgbHex(color.match(/\d+/g)), rgbHex(channels.slice(0, 3).map(c => c.max)));
    assert.ok(ratio >= 4.5, `${route} (${colorScheme}, ${width}px): worst-case hero contrast is ${ratio.toFixed(2)}:1`);
  }
  check('Image-hero text passes worst-case contrast on white at desktop and mobile, including a wrapped title');

  assert.deepEqual(errors, []);
  check('No uncaught browser errors');
} finally {
  await browser.close();
}
