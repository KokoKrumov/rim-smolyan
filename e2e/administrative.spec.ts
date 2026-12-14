import { expect, test } from './support/test';

const serviceFormUrl = 'https://static.museumsmolyan.eu/docs/zayavlenie_za_uslugi.docx';

for (const { lang, documents, title } of [
  { lang: 'bg', documents: 'Документи', title: 'Заявление за услуги' },
  { lang: 'en', documents: 'Documents', title: 'Аpplication for services' },
]) {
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
