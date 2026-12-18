import { test as base, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const API_ROOT = '/wp-json/wp/v2';
const MOCKED_POSTS = ['prices', 'prices-laslo-nagi'];

const fixturePath = (name: string) =>
  fileURLToPath(new URL(`../fixtures/${name}.json`, import.meta.url));

const categories: typeof import('../fixtures/categories.json') =
  JSON.parse(readFileSync(fixturePath('categories'), 'utf8'));

// The app loads the categories on every page
const isCategoriesRequest = (url: URL) => url.pathname.endsWith(`${API_ROOT}/categories`);

const isPostRequest = (slug: string) => (url: URL) =>
  url.pathname.endsWith(`${API_ROOT}/posts`) && url.searchParams.get('slug') === slug;

/** Replaces the WordPress post returned for `slug`. Call it before `page.goto`. */
export async function mockPost(page: Page, slug: string, post: Record<string, unknown>) {
  await page.route(isPostRequest(slug), (route) => route.fulfill({ json: [post] }));
}

/** Replaces the WordPress post list for the given category slug. */
export async function mockCategoryPosts(page: Page, slug: string, posts: Record<string, unknown>[]) {
  const category = categories.find((entry) => entry.slug === slug);
  if (!category) throw new Error(`Category fixture is missing "${slug}"`);

  await page.route(
    (url) => url.pathname.endsWith(`${API_ROOT}/posts`)
      && url.searchParams.get('categories') === String(category.id),
    (route) => {
      const params = new URL(route.request().url()).searchParams;
      const perPage = Number(params.get('per_page'));
      const offset = (Number(params.get('page')) - 1) * perPage;
      return route.fulfill({
        json: posts.slice(offset, offset + perPage),
        headers: {
          // WordPress exposes these pagination headers to cross-origin clients.
          'Access-Control-Expose-Headers': 'X-WP-Total, X-WP-TotalPages',
          'X-WP-Total': String(posts.length),
          'X-WP-TotalPages': String(Math.ceil(posts.length / perPage)),
        },
      });
    },
  );
}

export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    if (!baseURL) throw new Error('Playwright baseURL must be configured');
    const appOrigin = new URL(baseURL).origin;
    const unmockedApiRequests: string[] = [];

    // Playwright checks the newest route first, so this catch-all only handles requests
    // that no mock claims: the map embed and any API call without a fixture.
    await page.route(
      (url) => url.protocol.startsWith('http') && url.origin !== appOrigin,
      (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.includes(API_ROOT)) unmockedApiRequests.push(url.href);
        return route.abort();
      },
    );

    await page.route(isCategoriesRequest, (route) => {
      const parent = new URL(route.request().url()).searchParams.get('parent');
      const data = parent === null
        ? categories
        : categories.filter((category) => category.parent === Number(parent));
      return route.fulfill({ json: data });
    });
    for (const slug of MOCKED_POSTS) {
      await page.route(isPostRequest(slug), (route) =>
        route.fulfill({ path: fixturePath(slug) }),
      );
    }

    await use(page);

    expect(unmockedApiRequests, 'API requests without a mock (add a fixture)').toEqual([]);
  },
});

export { expect };
