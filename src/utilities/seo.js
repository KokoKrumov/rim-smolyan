const SITE_URL = 'https://museumsmolyan.eu';
const SITE_IMAGE = `${SITE_URL}/images/share-image.jpg`;

const pageMetadata = {
  '/': {
    title: 'Регионален исторически музей „Стою Шишков“ – Смолян',
    description:
      'Най-големият музей, съхраняващ знаците на паметта на населението, обитавало централната част на Родопската област през различните исторически епохи.',
  },
  '/collections': {
    title: 'Фондове | Регионален исторически музей – Смолян',
    description: 'Разгледайте основните и виртуалните колекции на музея в Смолян.',
  },
  '/main-collections': {
    title: 'Основни фондове | Регионален исторически музей – Смолян',
    description: 'Основните музейни фондове на Регионалния исторически музей в Смолян.',
  },
  '/virtual-collections': {
    title: 'Виртуални колекции | Регионален исторически музей – Смолян',
    description: 'Разгледайте музейни предмети от виртуалните колекции на музея.',
  },
  '/exhibitions': {
    title: 'Експозиции | Регионален исторически музей – Смолян',
    description: 'Постоянни и временни експозиции в Регионалния исторически музей – Смолян.',
  },
  '/news-and-events': {
    title: 'Новини и събития | Регионален исторически музей – Смолян',
    description: 'Последните новини и събития на Регионалния исторически музей – Смолян.',
  },
  '/news': {
    title: 'Новини | Регионален исторически музей – Смолян',
    description: 'Новини от Регионалния исторически музей – Смолян.',
  },
  '/events': {
    title: 'Събития | Регионален исторически музей – Смолян',
    description: 'Предстоящи и минали събития на Регионалния исторически музей – Смолян.',
  },
  '/about-us': {
    title: 'За музея | Регионален исторически музей – Смолян',
    description:
      'Научете повече за историята, сградата и дейността на Регионалния исторически музей „Стою Шишков“ – Смолян.',
  },
  '/contact-us': {
    title: 'Контакти | Регионален исторически музей – Смолян',
    description: 'Адрес и информация за връзка с Регионалния исторически музей – Смолян.',
  },
  '/house-museum-laszlo-nagy': {
    title: 'Къща музей „Ласло Наги“ | РИМ – Смолян',
    description: 'Информация за къща музей „Ласло Наги“ в Смолян.',
  },
  '/services': {
    title: 'Услуги | Регионален исторически музей – Смолян',
    description: 'Образователни програми, беседи и услуги на музея в Смолян.',
  },
  '/prices': {
    title: 'Цени | Регионален исторически музей – Смолян',
    description: 'Цени на входните билети, беседите и услугите на музея.',
  },
  '/support-us': {
    title: 'Подкрепете музея | Регионален исторически музей – Смолян',
    description: 'Научете как можете да подкрепите дейността на музея в Смолян.',
  },
  '/administrative': {
    title: 'Административна информация | РИМ – Смолян',
    description: 'Административна информация и документи на Регионалния исторически музей – Смолян.',
  },
  '/privacy-policy': {
    title: 'Политика за поверителност | РИМ – Смолян',
    description: 'Политика за поверителност на уебсайта на Регионалния исторически музей – Смолян.',
  },
  '/terms': {
    title: 'Условия за ползване | РИМ – Смолян',
    description: 'Условия за ползване на уебсайта на Регионалния исторически музей – Смолян.',
  },
  '/museum-games': {
    title: 'Музейни игри | Регионален исторически музей – Смолян',
    description: 'Образователни игри за историята и колекциите на музея.',
  },
  '/museum-games/regulation': {
    title: 'Правила на музейните игри | РИМ – Смолян',
    description: 'Правила за участие в образователните игри на музея.',
  },
  '/funds': {
    title: 'Фондове | Регионален исторически музей – Смолян',
    description: 'Информация за фондовете на Регионалния исторически музей – Смолян.',
  },
};

function setMeta(attribute, name, content) {
  let element = document.head.querySelector(`meta[${attribute}="${name}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, name);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function canonicalPath(pathname, search = '') {
  let path = pathname || '/';
  const articleMatch = path.match(/^\/(?:news|events)\/(.+)$/);
  if (articleMatch) path = `/news-and-events/${articleMatch[1]}`;
  if (/^\/about-us\/[^/]+$/.test(path)) path = '/about-us';

  const page = Number(new URLSearchParams(search).get('page'));
  const isPaginatedNews = ['/news-and-events', '/news', '/events'].includes(path);
  return isPaginatedNews && Number.isInteger(page) && page > 1
    ? `${path}?page=${page}`
    : path;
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

function articleCanonicalPath(article, pathname) {
  const terms = article._embedded?.['wp:term']?.flat() || [];
  const isExhibition = terms.some((term) =>
    ['exhibitions', 'temporary-exhibitions'].includes(term.slug),
  );
  const collectionMatch = pathname.match(
    /^\/(main-collections|virtual-collections)\/detail\/([^/]+)\//,
  );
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
      : 'Регионален исторически музей „Стою Шишков“ – Смолян';

  updatePageMetadata({
    title: `${title} | ${siteName}`,
    description: truncateDescription(description || title),
    canonical: articleCanonicalPath(article, pathname),
    image: media?.source_url || SITE_IMAGE,
    type: 'article',
  });
}

export function getPageMetadata(pathname, search, locale, intl) {
  if (
    /^\/(?:news-and-events|news|events|exhibitions)\/[^/]+$/.test(pathname) ||
    /^\/(?:main-collections|virtual-collections)\/detail\/[^/]+\/[^/]+$/.test(
      pathname,
    )
  ) {
    return null;
  }

  const canonical = canonicalPath(pathname, search);
  const route = canonical.split('?')[0];
  const metadata =
    pageMetadata[route] ||
    (/^\/administrative\/[^/]+\/[^/]+$/.test(pathname)
      ? pageMetadata['/administrative']
      : /^\/(?:main-collections|virtual-collections)\/intro\/[^/]+$/.test(pathname)
        ? pageMetadata['/collections']
        : null);

  if (!metadata) {
    return {
      title: 'Страницата не е намерена | РИМ – Смолян',
      description: 'Търсената страница не е намерена.',
      canonical: pathname,
      robots: 'noindex',
    };
  }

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
