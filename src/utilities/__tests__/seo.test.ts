import seoPages from '../seoPages.json';
import {
  getPageMetadata,
  updateArticleMetadata,
  updateNotFoundMetadata,
  updatePageMetadata,
} from '../seo';

describe('SEO metadata', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
  });

  it('returns a page-specific canonical for paginated news', () => {
    const metadata = getPageMetadata('/news', '?page=3', 'bg');

    expect(metadata).toMatchObject({
      title: 'Новини | Регионален исторически музей – Смолян',
      canonical: '/news?page=3',
    });
  });

  it('resolves route aliases and trailing slashes to their page', () => {
    expect(getPageMetadata('/about-us/team', '', 'bg')).toMatchObject({
      title: 'За музея | Регионален исторически музей – Смолян',
      canonical: '/about-us',
    });
    expect(getPageMetadata('/news/', '', 'bg')).toMatchObject({
      title: 'Новини | Регионален исторически музей – Смолян',
      canonical: '/news',
    });
    expect(getPageMetadata('/missing', '', 'bg')).toMatchObject({
      canonical: '/missing',
      robots: 'noindex',
    });
  });

  it('provides English metadata for every static page', () => {
    for (const route of Object.keys(seoPages.bg.pages)) {
      const english = getPageMetadata(route, '', 'en');
      const bulgarian = getPageMetadata(route, '', 'bg');

      expect(english?.title, route).toBeTruthy();
      expect(english?.description, route).toBeTruthy();
      expect(english?.title, route).not.toBe(bulgarian?.title);
      expect(english?.description, route).not.toBe(bulgarian?.description);
      expect(english?.canonical, route).toBe(bulgarian?.canonical);
    }
  });

  it('resolves English metadata for aliases, pagination and unknown routes', () => {
    expect(getPageMetadata('/contact-us', '', 'en')).toMatchObject({
      title: 'Contact us | Regional History Museum – Smolyan',
      description: 'Address and contact information for the Regional History Museum – Smolyan.',
    });
    expect(getPageMetadata('/about-us/team', '', 'en')).toMatchObject({
      title: 'About us | Regional History Museum – Smolyan',
      canonical: '/about-us',
    });
    expect(getPageMetadata('/news', '?page=2', 'en')).toMatchObject({
      title: 'News | Regional History Museum – Smolyan',
      canonical: '/news?page=2',
    });
    expect(getPageMetadata('/missing', '', 'en')).toMatchObject({
      title: 'Page not found | RHM – Smolyan',
      canonical: '/missing',
      robots: 'noindex',
    });
  });

  it('sets canonical, social metadata, and robots directives', () => {
    updatePageMetadata({
      title: 'Not found',
      description: 'Missing page',
      canonical: '/missing',
      robots: 'noindex',
    });

    expect(document.title).toBe('Not found');
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://museumsmolyan.eu/missing',
    );
    expect(document.head.querySelector('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Not found',
    );
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex',
    );
  });

  it('marks a confirmed missing detail URL as noindex', () => {
    updateNotFoundMetadata('/news/missing-article');

    expect(document.title).toBe('Страницата не е намерена | РИМ – Смолян');
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://museumsmolyan.eu/news/missing-article',
    );
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex',
    );

    updateNotFoundMetadata('/news/missing-article', 'en');
    expect(document.title).toBe('Page not found | RHM – Smolyan');
  });

  it('uses the canonical exhibition route for exhibition articles', () => {
    updateArticleMetadata(
      {
        slug: 'article-name',
        title: { rendered: 'Изложба' },
        excerpt: { rendered: '<p>Описание на изложбата</p>' },
        _embedded: {
          'wp:term': [[{ slug: 'exhibitions' }]],
          'wp:featuredmedia': [{ source_url: 'https://api.example/image.jpg' }],
        },
      },
      '/news/article-name',
    );

    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://museumsmolyan.eu/exhibitions/article-name',
    );
    expect(document.head.querySelector('meta[property="og:type"]')).toHaveAttribute(
      'content',
      'article',
    );
  });

  it('parses rendered article metadata in an inert template', () => {
    const createElement = vi.spyOn(document, 'createElement');

    updateArticleMetadata(
      {
        slug: 'article-name',
        title: { rendered: '<em>Article &amp; title</em>' },
        excerpt: {
          rendered:
            '<p>First <strong>paragraph</strong></p><img src="https://example.com/image.jpg" onerror="alert(1)">',
        },
      },
      '/news/article-name',
    );

    expect(createElement).toHaveBeenCalledWith('template');
    expect(document.title).toBe(
      'Article & title | Регионален исторически музей „Стою Шишков“ – Смолян',
    );
    expect(document.head.querySelector('meta[property="og:description"]')).toHaveAttribute(
      'content',
      'First paragraph',
    );
    createElement.mockRestore();
  });
});
