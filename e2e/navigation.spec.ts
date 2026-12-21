import { readFileSync } from 'node:fs';
import { horizontalOverflow, setViewportWidth, waitForFonts } from './support/layout';
import { expect, mockCategoryPosts, test } from './support/test';

const news: typeof import('./fixtures/homepage-news.json') =
  JSON.parse(readFileSync(new URL('./fixtures/homepage-news.json', import.meta.url), 'utf8'));

test('the retired funds route shows the not-found page', async ({ page }) => {
  await page.goto('/funds');

  await expect(page.getByRole('heading', { name: 'Тази страница не съществува' })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('static page metadata follows the selected language', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'en'));
  await page.goto('/contact-us');

  await expect(page).toHaveTitle('Contact us | Regional History Museum – Smolyan');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Address and contact information for the Regional History Museum – Smolyan.',
  );
});

test.describe('contact accounting hint', () => {
  for (const [lang, hint] of [['bg', '(Счетоводство)'], ['en', '(Accounting)']]) {
    // Windows WebKit can round the 991px viewport up to 992px for media queries.
    for (const width of [320, 990, 992]) {
      const inline = width < 992;
      test(`shows the hint ${inline ? 'beside' : 'below'} the email without interaction (${lang}, ${width}px)`, async ({ page }) => {
        await page.addInitScript((language) => localStorage.setItem('lang', language), lang);
        await setViewportWidth(page, width);
        await page.goto('/contact-us');

        const contacts = page.locator('.contacts__wrap');
        const accountingEmail = contacts.getByRole('link', { name: 'museum-sm@mail.bg', exact: true });
        const accountingHint = contacts.getByText(hint, { exact: true });
        await expect(accountingEmail).toHaveAttribute('href', 'mailto:museum-sm@mail.bg');
        await expect(accountingHint).toBeVisible();
        await waitForFonts(page);

        const email = await accountingEmail.boundingBox();
        const label = await accountingHint.boundingBox();
        if (!email || !label) throw new Error('Accounting email or hint is not visible');

        if (inline) {
          const labelCenter = label.y + label.height / 2;
          expect(labelCenter, 'hint is on the same row as the email').toBeGreaterThan(email.y);
          expect(labelCenter, 'hint is on the same row as the email').toBeLessThan(email.y + email.height);
          expect(label.x, 'hint follows the email with a space').toBeGreaterThan(email.x + email.width);
          expect(label.x + label.width, 'hint fits within the viewport').toBeLessThanOrEqual(width);
        } else {
          expect(label.y, 'hint stays below the email').toBeGreaterThanOrEqual(email.y + email.height);
        }
      });
    }
  }
});

test.describe('navigation scrollbars', () => {
  for (const lang of ['bg', 'en']) {
    const messages: typeof import('../src/translations/bg.json') =
      JSON.parse(readFileSync(new URL(`../src/translations/${lang}.json`, import.meta.url), 'utf8'));
    for (const width of [375, 1440]) {
      test(`leaving news does not force scrollbars (${lang}, ${width}px)`, async ({ page }) => {
        await page.addInitScript((language) => localStorage.setItem('lang', language), lang);
        await mockCategoryPosts(page, 'news-and-events', news);
        await setViewportWidth(page, width);
        await page.goto('/news-and-events');
        await expect(page.getByRole('main').getByRole('link', { name: news[0].title.rendered })).toBeVisible();

        const expectNoSidewaysScrollbar = async () => {
          await waitForFonts(page);
          const overflowX = await page.evaluate(() => getComputedStyle(document.body).overflowX);
          expect(overflowX, 'horizontal scrollbar must not be forced without overflow').not.toBe('scroll');
          expect(await horizontalOverflow(page), 'page scrolls sideways (px)').toBeLessThanOrEqual(0);
        };

        await page.locator('footer a[href="/contact-us"]').click();
        await expect(page).toHaveURL('/contact-us');
        await expect(page.locator('.contacts__wrap')).toBeVisible();
        await expectNoSidewaysScrollbar();

        if (width < 1200) {
          await page.getByRole('button', { name: 'Toggle navigation' }).click();
          // Clicks landing during the collapse animation are sometimes lost; Bootstrap adds `show` once it ends.
          await expect(page.locator('header .navbar-collapse')).toHaveClass(/\bshow\b/);
        }
        const aboutUs = page.locator('header').getByRole('button', { name: messages['menu.about-us'], exact: true });
        await aboutUs.click();
        await expect(aboutUs).toHaveAttribute('aria-expanded', 'true');
        await page.locator('header a[href="/prices"]').click();
        await expect(page).toHaveURL('/prices');
        await expect(page.locator('#prices-content')).toBeVisible();
        await expectNoSidewaysScrollbar();

        await page.locator('footer a[href="/"]').click();
        await expect(page).toHaveURL('/');
        await expect(page.getByRole('main').getByRole('link', { name: news[0].title.rendered })).toBeVisible();
        await expectNoSidewaysScrollbar();
      });
    }
  }
});

test('news filters, pagination, and article links are crawlable', async ({ page }) => {
  await mockCategoryPosts(page, 'news-and-events', news);
  await page.goto('/news-and-events');

  const articleLink = page.getByRole('link', { name: news[0].title.rendered, exact: true });
  await expect(articleLink).toBeVisible();
  await expect(articleLink).not.toHaveAttribute('rel', /nofollow/);
  await expect(page.getByRole('link', { name: 'Новини', exact: true })).toHaveAttribute('href', '/news');
  const pageTwoLink = page.getByRole('link', { name: 'Страница 2', exact: true });
  await expect(pageTwoLink).toHaveAttribute('href', '/news-and-events?page=2');

  const pageTwoRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname.endsWith('/posts')
      && url.searchParams.get('categories') === '2'
      && url.searchParams.get('page') === '2';
  });
  await pageTwoLink.click();
  await pageTwoRequest;
  await expect(page).toHaveURL('/news-and-events?page=2');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

for (const lang of ['bg', 'en']) {
  test(`news pagination waits for loading and highlights only a ?page= page (${lang})`, async ({ page }) => {
    await page.addInitScript((language) => localStorage.setItem('lang', language), lang);
    await mockCategoryPosts(page, 'news-and-events', Array.from({ length: 11 }, (_, index) => ({
      ...news[0],
      id: index + 1,
      slug: `story-${index + 1}`,
      title: { rendered: `Story ${index + 1}` },
    })));
    let finishLoading!: () => void;
    let responseReady = new Promise<void>((resolve) => { finishLoading = resolve; });
    await page.route(
      (url) => url.pathname.endsWith('/posts') && url.searchParams.get('categories') === '2',
      async (route) => {
        await responseReady;
        await route.fallback();
      },
    );
    await page.goto('/news-and-events?page=2');
    const requestedPages: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith('/posts')) requestedPages.push(url.searchParams.get('page') ?? '');
    });

    const pagination = page.locator('.news-pagination');
    const spinner = page.getByRole('main').getByRole('status');
    await expect(spinner).toBeVisible();
    await expect(pagination).toHaveCount(0);
    finishLoading();

    await expect(pagination).toBeVisible();
    await expect(spinner).toHaveCount(0);
    const currentPage = pagination.locator('[aria-current="page"]');
    await expect(currentPage).toHaveText('2');
    await expect(currentPage).toHaveCSS('font-weight', '700');
    const inactivePage = pagination.locator('a').filter({ hasText: /^1$/ });
    const inactiveBackground = await inactivePage.evaluate((link) => getComputedStyle(link).backgroundColor);
    await expect(currentPage).not.toHaveCSS('background-color', inactiveBackground);

    // Page 2 is the last one, so reaching the bottom must not request page 3.
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(500);
    expect(requestedPages).not.toContain('3');

    responseReady = new Promise<void>((resolve) => { finishLoading = resolve; });
    await inactivePage.click();
    await expect(page).toHaveURL('/news-and-events');
    await expect(spinner).toBeVisible();
    await expect(pagination).toHaveCount(0);
    finishLoading();

    await expect(pagination).toBeVisible();
    await expect(spinner).toHaveCount(0);
    await expect(currentPage).toHaveText('1');
    // Without ?page= no page is highlighted.
    await expect(pagination.locator('.active')).toHaveCount(0);
    await expect(currentPage).not.toHaveCSS('font-weight', '700');
  });
}
