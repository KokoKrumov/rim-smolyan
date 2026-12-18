import { readFileSync } from 'node:fs';
import { horizontalOverflow, setViewportWidth, waitForFonts } from './support/layout';
import { expect, mockCategoryPosts, test } from './support/test';

const news: typeof import('./fixtures/homepage-news.json') =
  JSON.parse(readFileSync(new URL('./fixtures/homepage-news.json', import.meta.url), 'utf8'));

test.describe('contact accounting hint', () => {
  for (const [lang, hint] of [['bg', '(Счетоводство)'], ['en', '(Accounting)']]) {
    test(`shows the hint below the email without interaction (${lang})`, async ({ page }) => {
      await page.addInitScript((language) => localStorage.setItem('lang', language), lang);
      await page.goto('/contact-us');

      const contacts = page.locator('.contacts__wrap');
      const accountingEmail = contacts.getByRole('link', { name: 'museum-sm@mail.bg', exact: true });
      const accountingHint = contacts.getByText(hint, { exact: true });
      await expect(accountingEmail).toHaveAttribute('href', 'mailto:museum-sm@mail.bg');
      await expect(accountingHint).toBeVisible();
      await waitForFonts(page);

      const emailBottom = await accountingEmail.evaluate((email) => email.getBoundingClientRect().bottom);
      const hintTop = await accountingHint.evaluate((label) => label.getBoundingClientRect().top);
      expect(hintTop).toBeGreaterThanOrEqual(emailBottom);
    });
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
