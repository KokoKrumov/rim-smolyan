import { expect, test } from './support/test';
import { setViewportWidth } from './support/layout';

const serviceFormUrl = 'https://static.museumsmolyan.eu/docs/zayavlenie_za_uslugi.docx';

for (const { lang, documents, title, cardTitle, width } of [
  { lang: 'bg', documents: 'Документи', title: 'Заявление за услуги', cardTitle: 'Заявление за услуги', width: 375 },
  { lang: 'en', documents: 'Documents', title: 'Аpplication for services', cardTitle: 'Application for services', width: 1280 },
]) {
  test(`Services shows a matching card for the application entry (${lang})`, async ({ page }) => {
    await page.addInitScript((language) => localStorage.setItem('lang', language), lang);
    await setViewportWidth(page, width);
    await page.goto('/services');

    const priceCard = page.locator('.section-services__card-info__price-link');
    const applicationCard = page.locator(
      '.section-services__card-info__price-link + .section-services__card-info .info-line__card',
    );
    await expect(applicationCard.getByRole('heading', { name: cardTitle, exact: true })).toBeVisible();
    const direction = width < 992 ? 'column' : 'row';
    await expect(priceCard.locator('.info-line__titled__item')).toHaveCSS('flex-direction', direction);
    await expect(applicationCard.locator('.info-line__titled__item')).toHaveCSS('flex-direction', direction);
    await applicationCard.getByRole('link').click();

    await expect(page).toHaveURL('/administrative/#38');
    await expect(page.locator('[id="38"]').getByRole('heading', { name: title, exact: true }))
      .toBeInViewport();
  });

  test(`Documents opens the service form (${lang})`, async ({ page, context }) => {
    await page.addInitScript((language) => localStorage.setItem('lang', language), lang);
    await context.route(serviceFormUrl, (route) => route.fulfill({ contentType: 'text/plain', body: 'Service form' }));
    await page.goto('/administrative');

    const documentsBlock = page.locator('.administrative-block').last();
    await expect(documentsBlock.getByRole('heading', { name: documents, exact: true })).toBeVisible();
    const form = documentsBlock.getByRole('heading', { name: title, exact: true });

    const [popup] = await Promise.all([page.waitForEvent('popup'), form.click()]);
    await expect(popup).toHaveURL(serviceFormUrl);
  });
}
