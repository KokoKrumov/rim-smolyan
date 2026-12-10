import {
  getPageMetadata,
  updateArticleMetadata,
  updatePageMetadata,
} from '../seo';

describe('SEO metadata', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
  });

  it('returns a page-specific canonical for paginated news', () => {
    const metadata = getPageMetadata('/news', '?page=3', 'bg', {
      formatMessage: ({ id }: { id: string }) => id,
    });

    expect(metadata).toMatchObject({
      title: 'Новини | Регионален исторически музей – Смолян',
      canonical: '/news?page=3',
    });
  });

  it('resolves route aliases and trailing slashes to their page', () => {
    const intl = { formatMessage: ({ id }: { id: string }) => id };

    expect(getPageMetadata('/about-us/team', '', 'bg', intl)).toMatchObject({
      title: 'За музея | Регионален исторически музей – Смолян',
      canonical: '/about-us',
    });
    expect(getPageMetadata('/news/', '', 'bg', intl)).toMatchObject({
      title: 'Новини | Регионален исторически музей – Смолян',
      canonical: '/news',
    });
    expect(getPageMetadata('/missing', '', 'bg', intl)).toMatchObject({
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
});
