import { readFileSync } from 'node:fs';
import { horizontalOverflow, setViewportWidth, waitForFonts } from './support/layout';
import { expect, mockCategoryPosts, mockPost, test } from './support/test';

const news: typeof import('./fixtures/homepage-news.json') =
  JSON.parse(readFileSync(new URL('./fixtures/homepage-news.json', import.meta.url), 'utf8'));

test.describe('homepage', () => {
  test.beforeEach(async ({ page }) => {
    await mockCategoryPosts(page, 'news-and-events', news);
  });

  test('opens the museum collections from the hero', async ({ page }) => {
    await page.goto('/');
    const main = page.getByRole('main');

    await expect(main.getByRole('heading', { name: 'Средните Родопи' })).toBeVisible();
    await main.getByRole('link', { name: 'Разгледайте нашите фондове' }).click();

    await expect(page).toHaveURL('/collections');
    await expect(main.getByRole('heading', { name: 'Основни фондове', exact: true })).toBeVisible();
    await expect(main.getByRole('heading', { name: 'Виртуални колекции', exact: true })).toBeVisible();
  });

  test('opens the museum history from the about section', async ({ page }) => {
    await page.goto('/');
    const main = page.getByRole('main');

    await expect(main.getByRole('heading', { name: 'За нас', exact: true })).toBeVisible();
    await main.getByRole('link', { name: 'вижте повече', exact: true }).click();

    await expect(page).toHaveURL('/about-us');
    await expect(main.getByRole('heading', { name: 'История', exact: true })).toBeVisible();
  });

  for (const { season, date, months, hours } of [
    { season: 'summer', date: '2026-07-15T12:00:00Z', months: 'Май - Септември', hours: '09:00 - 18:00' },
    { season: 'winter', date: '2026-01-15T12:00:00Z', months: 'Октомври - Април', hours: '09:00 - 12:00 / 13:00 - 17:00' },
  ]) {
    test(`shows the ${season} opening hours`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(date));
      await page.goto('/');
      const openingHours = page.getByRole('main').locator('.info-line__red');

      await expect(openingHours).toContainText(`Работно време( ${months} )`);
      await expect(openingHours.getByText('Вторник - Неделя', { exact: true })).toBeVisible();
      await expect(openingHours.getByText(hours, { exact: true })).toBeVisible();
    });
  }

  test('shows the three latest news cards and opens the selected article', async ({ page }) => {
    const [latest] = news;
    await mockPost(page, latest.slug, latest);
    await page.goto('/');
    const main = page.getByRole('main');

    await expect(main.getByRole('heading', { name: 'Новини и Събития' })).toBeVisible();
    await expect(main.getByRole('heading', { level: 5 })).toHaveText(
      news.slice(0, 3).map((post) => post.title.rendered),
    );
    await expect(main.getByRole('link', { name: 'вижте всички' })).toHaveAttribute('href', '/news-and-events');
    await main.getByRole('link', { name: latest.title.rendered }).click();

    await expect(page).toHaveURL(`/news-and-events/${latest.slug}`);
    const article = main.getByRole('article');
    await expect(article.getByRole('heading', { name: latest.title.rendered })).toBeVisible();
    await expect(article.getByText('Изложбата представя находки от археологическите проучвания в Средните Родопи.'))
      .toBeVisible();
  });

  test('moves forward and back through featured artifacts on desktop', async ({ page }) => {
    await setViewportWidth(page, 1440);
    await page.goto('/');
    const carousel = page.locator('.carousel-megatron__wrap');
    const activeSlide = carousel.locator('.alice-carousel__stage-item.__active');
    const controls = carousel.locator('.carousel-megatron__controls');
    const buttons = controls.getByRole('button');
    await expect(buttons).toHaveCount(2);
    const previous = buttons.nth(0);
    const next = buttons.nth(1);

    await activeSlide.getByRole('heading', { name: 'Шлем' }).scrollIntoViewIfNeeded();
    await expect(activeSlide.getByRole('heading', { name: 'Шлем' })).toBeInViewport();
    await expect(controls).toHaveText('1/3');
    await next.click();
    await expect(activeSlide.getByRole('heading', { name: 'Дискос' })).toBeInViewport();
    await expect(controls).toHaveText('2/3');
    await next.click();
    await expect(activeSlide.getByRole('heading', { name: 'Накит мъжки' })).toBeInViewport();
    await expect(controls).toHaveText('3/3');
    await previous.click();
    await expect(activeSlide.getByRole('heading', { name: 'Дискос' })).toBeInViewport();
    await expect(controls).toHaveText('2/3');
  });

  test('fits a mobile viewport and opens the full news list', async ({ page }) => {
    await setViewportWidth(page, 375, 812);
    await page.goto('/');
    const main = page.getByRole('main');

    await expect(main.getByRole('heading', { name: news[0].title.rendered })).toBeVisible();
    await expect(main.getByRole('heading', { name: 'Шлем' })).toBeVisible();
    await waitForFonts(page);
    expect(await horizontalOverflow(page), 'page scrolls sideways (px)').toBeLessThanOrEqual(0);

    await main.getByRole('link', { name: 'вижте всички' }).click();
    await expect(page).toHaveURL('/news-and-events');
    await expect(main.getByRole('heading', { name: news[3].title.rendered })).toBeVisible();
  });
});
