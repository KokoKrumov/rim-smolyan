import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, mockCategoryPosts, mockPost, test } from './support/test';
import { setViewportWidth } from './support/layout';

const collectionSlug = 'ethnography-and-ritual-props';
const items = ['plate', 'vase', 'chalice'].map((slug, index) => ({
  id: index + 1,
  slug,
  title: { rendered: `Item ${slug}` },
  content: { rendered: `<p>Description of ${slug}</p>` },
  _embedded: {},
}));

async function openItem(page: Page, host: string, width: number) {
  await setViewportWidth(page, width);
  await mockCategoryPosts(page, collectionSlug, items);
  for (const item of items) await mockPost(page, item.slug, item);
  // The detail page reads the collection's category id from the cached categories
  const categories: unknown = JSON.parse(
    readFileSync(fileURLToPath(new URL('./fixtures/categories.json', import.meta.url)), 'utf8'),
  );
  await page.addInitScript((data) => {
    sessionStorage.setItem('categories', JSON.stringify(data));
  }, categories);

  await page.goto(`/${host}/detail/${collectionSlug}/vase`);
  await expect(page.getByRole('heading', { name: 'Item vase', level: 2 })).toBeVisible();
  await expect(page.locator(width >= 992
    ? '.collection-items-arrow-navigation'
    : '.collection-items-arrow-navigation_bottom')).toBeVisible();
}

test.describe('collection item keyboard navigation', () => {
  for (const host of ['main-collections', 'virtual-collections']) {
    for (const width of [1280, 375]) {
      test(`arrow keys move between ${host} items at ${width}px`, async ({ page }) => {
        await openItem(page, host, width);

        await page.keyboard.press('ArrowRight');
        await expect(page).toHaveURL(`/${host}/detail/${collectionSlug}/chalice`);
        await expect(page.getByRole('heading', { name: 'Item chalice', level: 2 })).toBeVisible();

        await page.keyboard.press('ArrowLeft');
        await expect(page).toHaveURL(`/${host}/detail/${collectionSlug}/vase`);
        await expect(page.getByRole('heading', { name: 'Item vase', level: 2 })).toBeVisible();
        await page.keyboard.press('ArrowLeft');
        await expect(page).toHaveURL(`/${host}/detail/${collectionSlug}/plate`);
        await expect(page.getByRole('heading', { name: 'Item plate', level: 2 })).toBeVisible();
      });
    }
  }
});
