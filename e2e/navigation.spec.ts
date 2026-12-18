import { readFileSync } from 'node:fs';
import { horizontalOverflow, setViewportWidth, waitForFonts } from './support/layout';
import { expect, mockCategoryPosts, test } from './support/test';

const news: typeof import('./fixtures/homepage-news.json') =
  JSON.parse(readFileSync(new URL('./fixtures/homepage-news.json', import.meta.url), 'utf8'));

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
