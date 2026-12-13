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
