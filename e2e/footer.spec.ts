import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { horizontalOverflow, setViewportWidth, waitForFonts } from './support/layout';
import { openPriceList } from './support/priceList';

async function openFooter(page: Page, width: number) {
  await openPriceList(page, '/prices', width);
  const row = page.locator('.footer__navbar-brand__wrap');
  await row.waitFor();

  // Take one snapshot so a layout shift cannot mix positions from different frames.
  return row.evaluate((element) => {
    const brand = element.querySelector('.navbar-brand');
    const socials = element.querySelector('.socials');
    if (!brand || !socials) throw new Error('Footer brand or social links not found');
    const bounds = (item: Element) => {
      const { x, y, width, height } = item.getBoundingClientRect();
      return { x, y, width, height };
    };
    return {
      row: bounds(element),
      brand: bounds(brand),
      socials: bounds(socials),
    };
  });
}

test.describe('footer', () => {
  test('social links wrap below the logo on a 320px screen', async ({ page }) => {
    const { row, brand, socials } = await openFooter(page, 320);

    expect(socials.y, 'social links start below the logo').toBeGreaterThanOrEqual(
      brand.y + brand.height - 1,
    );
    expect(socials.x + socials.width, 'right edge of the social links').toBeLessThanOrEqual(
      row.x + row.width + 1,
    );
    expect(await horizontalOverflow(page), 'page scrolls sideways (px)').toBeLessThanOrEqual(0);
  });

  test('social links stay beside the logo on a 375px screen', async ({ page }) => {
    const { row, brand, socials } = await openFooter(page, 375);

    expect(socials.y, 'social links start beside the logo').toBeLessThan(brand.y + brand.height);
    expect(socials.x + socials.width, 'right edge of the social links').toBeLessThanOrEqual(
      row.x + row.width + 1,
    );
    expect(await horizontalOverflow(page), 'page scrolls sideways (px)').toBeLessThanOrEqual(0);
  });

  test('social icons share one row in the footer and on the contact page', async ({ page }) => {
    await setViewportWidth(page, 1440);
    await page.goto('/contact-us');
    await page.locator('footer .socials').waitFor();
    await page.locator('.socials--light').waitFor();
    await waitForFonts(page);

    const rows = await page.locator('.socials').evaluateAll((lists) =>
      lists.map((list) =>
        [...list.querySelectorAll('.socials-item')].map((item) => {
          const icon = item.querySelector('svg, img');
          if (!icon) throw new Error('Social link has no icon');
          const { top, height } = icon.getBoundingClientRect();
          return { top, height };
        }),
      ),
    );

    expect(rows, 'contact page and footer icon rows').toHaveLength(2);
    for (const icons of rows) {
      expect(icons).toHaveLength(4);
      for (const icon of icons) {
        expect(icon.top, 'icon top edge').toBeCloseTo(icons[0].top, 0);
        expect(icon.height, 'icon height').toBeCloseTo(16, 0);
      }
    }
  });
});
