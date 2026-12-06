import { setViewportWidth, waitForFonts } from './support/layout';
import { expect, test } from './support/test';

const lists = [
  { path: '/virtual-collections', selector: '.archive__list', desktopColumns: 2, archive: true },
  { path: '/main-collections', selector: '.archive__list', desktopColumns: 2, archive: true },
  { path: '/services', selector: '.list-services', desktopColumns: 3, archive: false },
];

for (const { path, selector, desktopColumns, archive } of lists) {
  test.describe(path, () => {
    for (const width of [768, 992, 1440]) {
      test(`list items stay together on a ${width}px screen`, async ({ page }) => {
        await setViewportWidth(page, width);
        await page.goto(path);

        const list = page.locator(selector);
        const items = list.locator(':scope > li');
        await expect(items).toHaveCount(archive ? 4 : 11);
        await waitForFonts(page);

        const expectedColumns = width < 992 ? 1 : desktopColumns;
        await expect(list).toHaveCSS('column-count', String(expectedColumns));
        if (archive) {
          const marginBottom = await list.evaluate((element) =>
            parseFloat(getComputedStyle(element).marginBottom),
          );
          expect(marginBottom, 'archive list bottom margin in CSS pixels').toBeCloseTo(20, 1);
        }

        // An item split by a column break has a separate rectangle in each column.
        const layout = await items.evaluateAll((entries) => ({
          occupiedColumns: new Set(entries.map((item) => item.getClientRects()[0].left)).size,
          splitItems: entries
            .filter((item) => item.getClientRects().length > 1)
            .map((item) => {
              if (item.textContent === null) throw new Error('List item has no text content');
              return item.textContent.trim().replace(/\s+/g, ' ');
            }),
        }));
        expect(layout.splitItems, 'items split across columns').toEqual([]);
        expect(layout.occupiedColumns, 'columns with list items').toBe(expectedColumns);
      });
    }
  });
}
