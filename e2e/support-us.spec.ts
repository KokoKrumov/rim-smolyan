import { expect, test } from './support/test';
import { horizontalOverflow, setViewportWidth, waitForFonts } from './support/layout';

for (const lang of ['bg', 'en']) {
  test.describe(`support us (${lang})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((language) => localStorage.setItem('lang', language), lang);
    });

    for (const width of [375, 1280]) {
      for (const { id, file, title, tab, card } of [
        { id: 36, file: 'dogovor_za_darenie.doc', title: 'Договор за дарение', tab: 0, card: 0 },
        { id: 37, file: 'dogovor_za_sponsorstvo.doc', title: 'Договор за спонсорство', tab: 1, card: 0 },
        { id: 35, file: 'bankova_smetka.docx', title: 'Банкова сметка за дарения', tab: 1, card: 1 },
      ]) {
        test(`document button ${id} leads to its administrative entry at ${width}px`, async ({ page, context }) => {
          await setViewportWidth(page, width);
          const fileUrl = `https://static.museumsmolyan.eu/docs/${file}`;
          await context.route(fileUrl, (route) =>
            route.fulfill({ contentType: 'text/plain', body: 'Document' }),
          );
          await page.goto('/support-us', { waitUntil: 'domcontentloaded' });

          const tabs = page.locator('.support-us-page .nav-tabs');
          let section = tabs.locator('.nav-item').nth(tab);
          if (width >= 839) {
            const tabButton = tabs.getByRole('tab').nth(tab);
            await tabButton.click();
            await expect(tabButton).toHaveAttribute('aria-selected', 'true');
            const paneId = await tabButton.getAttribute('aria-controls');
            section = page.locator(`[id="${paneId}"]`);
            await expect(section).toHaveClass(/\bshow\b/);
          }

          const link = section.locator('.info-line__card a').nth(card);
          await expect(link).toHaveAttribute('href', `/administrative/#${id}`);
          await link.click();
          await expect(page).toHaveURL(`/administrative/#${id}`);

          const document = page.locator(`[id="${id}"]`);
          await expect(document.getByRole('heading', { name: title, exact: true })).toBeVisible();
          await expect(document).toBeInViewport();
          await expect(document).toHaveCSS('background-color', 'rgb(232, 232, 232)');

          const [popup] = await Promise.all([
            page.waitForEvent('popup'),
            document.getByRole('heading', { name: title, exact: true }).click(),
          ]);
          await expect(popup).toHaveURL(fileUrl);
          await popup.close();
        });
      }
    }

    for (const width of [320, 375, 768, 837]) {
      test(`stacks mobile sections without sideways scrolling at ${width}px`, async ({ page }) => {
        await setViewportWidth(page, width);
        await page.goto('/support-us');
        expect(await page.evaluate(() => document.documentElement.clientWidth)).toBeLessThan(839);

        const tabs = page.locator('.support-us-page .nav-tabs');
        const sections = tabs.locator('.nav-item');
        await expect(sections).toHaveCount(3);
        await expect(tabs.locator('.info-line__card')).toHaveCount(4);
        await waitForFonts(page);

        const bounds = await sections.evaluateAll((items) =>
          items.map((item) => {
            const { x, y, width, bottom } = item.getBoundingClientRect();
            return { x, y, width, bottom };
          }),
        );
        for (let index = 1; index < bounds.length; index++) {
          expect(bounds[index].y).toBeGreaterThan(bounds[index - 1].bottom);
          expect(bounds[index].x).toBeCloseTo(bounds[0].x, 0);
          expect(bounds[index].width).toBeCloseTo(bounds[0].width, 0);
        }
        expect(await tabs.evaluate((element) => element.scrollWidth - element.clientWidth))
          .toBeLessThanOrEqual(0);
        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
        for (const link of await tabs.locator('.info-line__card a').all()) {
          await link.scrollIntoViewIfNeeded();
          await expect(link).toBeInViewport();
        }
      });
    }

    test('keeps desktop tabs horizontal and selectable', async ({ page }) => {
      await setViewportWidth(page, 1280);
      await page.goto('/support-us');

      const tabs = page.locator('.support-us-page .nav-tabs');
      const links = tabs.getByRole('tab');
      await expect(links).toHaveCount(3);
      await expect(links.first()).toHaveAttribute('aria-selected', 'true');
      await waitForFonts(page);

      const tops = await links.evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().top),
      );
      for (const top of tops) expect(top).toBeCloseTo(tops[0], 0);

      await links.nth(1).click();
      const panel = page.locator('.support-us-page .tab-pane.active');
      await expect(panel.locator('.info-line__card')).toHaveCount(2);
      await expect(panel.locator('a').first()).toBeVisible();
      await links.nth(2).click();
      await expect(panel.locator('a')).toHaveAttribute('href', '/contact-us');
    });
  });
}
