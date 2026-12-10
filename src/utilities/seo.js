// Page titles, descriptions and route rules live in seoPages.json so that this module,
// public/index.php and scripts/generate-sitemap.js all read the same data.
import seo from './seoPages.json';

const SITE_URL = `https://${import.meta.env.VITE_DOMAIN || 'museumsmolyan.eu'}`;
const SITE_IMAGE = `${SITE_URL}/images/share-image.jpg`;
const ARTICLE_ROUTE = /^\/(?:news-and-events|news|events|exhibitions)\/[^/]+$/;
const COLLECTION_ITEM_ROUTE =
  /^\/(main-collections|virtual-collections)\/detail\/([^/]+)\/[^/]+$/;

function normalizePath(pathname) {
  return (pathname || '/').replace(/\/+$/, '') || '/';
}

function setMeta(attribute, name, content) {
  let element = document.head.querySelector(`meta[${attribute}="${name}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, name);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

export function updatePageMetadata({
  title,
  description,
  canonical,
  image = SITE_IMAGE,
  type = 'website',
  robots = 'index,follow',
}) {
  const canonicalUrl = new URL(canonical, SITE_URL).href;
  document.title = title;
  const imageUrl = new URL(image, SITE_URL).href;

  const metadata = {
    name: {
      description,
      'twitter:url': canonicalUrl,
      'twitter:title': title,
      'twitter:description': description,
      'twitter:image': imageUrl,
      'twitter:card': imageUrl === SITE_IMAGE ? 'summary' : 'summary_large_image',
    },
    property: {
      'og:url': canonicalUrl,
      'og:title': title,
      'og:description': description,
      'og:image': imageUrl,
      'og:type': type,
    },
  };
  for (const [attribute, entries] of Object.entries(metadata)) {
    for (const [name, content] of Object.entries(entries)) {
      setMeta(attribute, name, content);
    }
  }
  setMeta('name', 'robots', robots);

  let canonicalLink = document.head.querySelector('link[rel="canonical"]');
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.rel = 'canonical';
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.href = canonicalUrl;
}

function htmlToText(value) {
  const element = document.createElement('div');
  element.innerHTML = value || '';
  return (element.textContent || '').replace(/\s+/g, ' ').trim();
}

function truncateDescription(value) {
  const characters = Array.from(value);
  return characters.length > 160
    ? `${characters.slice(0, 157).join('').trimEnd()}...`
    : value;
}

// Same rule as public/index.php and scripts/generate-sitemap.js.
function articleCanonicalPath(article, pathname) {
  const terms = article._embedded?.['wp:term']?.flat() || [];
  const isExhibition = terms.some((term) =>
    ['exhibitions', 'temporary-exhibitions'].includes(term.slug),
  );
  const collectionMatch = pathname.match(COLLECTION_ITEM_ROUTE);
  const slug = article.slug
    ? encodeURIComponent(decodeURIComponent(article.slug))
    : pathname.split('/').pop();

  if (collectionMatch) return `/${collectionMatch[1]}/detail/${collectionMatch[2]}/${slug}`;
  return isExhibition ? `/exhibitions/${slug}` : `/news-and-events/${slug}`;
}

export function updateArticleMetadata(article, pathname, locale = 'bg') {
  if (!article) return;

  const title = htmlToText(article.title?.rendered);
  if (!title) return;

  const description =
    htmlToText(article.excerpt?.rendered) ||
    htmlToText(article.content?.rendered);
  const media = article._embedded?.['wp:featuredmedia']?.[0];
  const siteName =
    locale === 'en'
      ? 'Regional History Museum "Stoyu Shishkov" – Smolyan'
      : seo.siteName;

  updatePageMetadata({
    title: `${title} | ${siteName}`,
    description: truncateDescription(description || title),
    canonical: articleCanonicalPath(article, normalizePath(pathname)),
    image: media?.source_url || SITE_IMAGE,
    type: 'article',
  });
}

export function getPageMetadata(pathname, search, locale, intl) {
  const path = normalizePath(pathname);
  // Articles and collection items set their own metadata once they have loaded.
  if (ARTICLE_ROUTE.test(path) || COLLECTION_ITEM_ROUTE.test(path)) return null;

  const alias = seo.pages[path]
    ? undefined
    : seo.aliases.find(({ pattern }) => new RegExp(pattern).test(path));
  const route = alias ? alias.page : path;
  const metadata = seo.pages[route];
  if (!metadata) {
    return { ...seo.notFound, canonical: path, robots: 'noindex' };
  }

  const page = Number(new URLSearchParams(search).get('page'));
  const isPaginated = seo.paginated.includes(route) && Number.isInteger(page) && page > 1;
  const canonical = `${alias?.canonical || path}${isPaginated ? `?page=${page}` : ''}`;

  if (locale === 'en') {
    const translatedTitleKeys = {
      '/': 'headline',
      '/news-and-events': 'news-and-events',
      '/news': 'news',
      '/events': 'events',
      '/exhibitions': 'exhibitions',
      '/about-us': 'about-us',
      '/services': 'services',
      '/prices': 'prices',
    };
    const translatedTitleKey = translatedTitleKeys[route];
    if (translatedTitleKey) {
      return {
        ...metadata,
        title: `${intl.formatMessage({ id: translatedTitleKey })} | Regional History Museum – Smolyan`,
        canonical,
      };
    }
  }

  return { ...metadata, canonical };
}
