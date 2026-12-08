import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] || 'prod';
if (!['prod', 'staging'].includes(mode)) {
  throw new Error(`Unsupported sitemap environment: ${mode}`);
}

const envText = await readFile(path.join(root, 'environments', `.env.${mode}`), 'utf8');
const env = Object.fromEntries(
  envText
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*(VITE_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
    .filter(Boolean)
    .map(([, key, value]) => [key, value.replace(/^(['"])(.*)\1$/, '$2')]),
);
const apiRoot = new URL(
  env.VITE_API_URL.startsWith('//') ? `https:${env.VITE_API_URL}` : env.VITE_API_URL,
);
apiRoot.pathname = `${apiRoot.pathname.replace(/\/+$/, '')}/`;
const siteRoot = `https://${env.VITE_DOMAIN}`;

async function getAll(endpoint, params) {
  const firstUrl = new URL(endpoint, apiRoot);
  for (const [key, value] of Object.entries(params)) firstUrl.searchParams.set(key, value);
  firstUrl.searchParams.set('page', '1');
  firstUrl.searchParams.set('per_page', '100');

  const firstResponse = await fetch(firstUrl);
  if (!firstResponse.ok) {
    throw new Error(`WordPress request failed (${firstResponse.status}): ${firstUrl}`);
  }
  const totalPages = Number(firstResponse.headers.get('X-WP-TotalPages')) || 1;
  const items = await firstResponse.json();
  for (let page = 2; page <= totalPages; page++) {
    const url = new URL(firstUrl);
    url.searchParams.set('page', String(page));
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`WordPress request failed (${response.status}): ${url}`);
    }
    items.push(...await response.json());
  }
  return items;
}

function normalizedSlug(slug) {
  try {
    return encodeURIComponent(decodeURIComponent(slug));
  } catch {
    return encodeURIComponent(slug);
  }
}

function xmlEscape(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

const staticPaths = [
  '/',
  '/funds',
  '/collections',
  '/main-collections',
  '/virtual-collections',
  '/exhibitions',
  '/news-and-events',
  '/news',
  '/events',
  '/about-us',
  '/museum-games',
  '/museum-games/regulation',
  '/services',
  '/prices',
  '/contact-us',
  '/support-us',
  '/administrative',
  '/privacy-policy',
  '/terms',
  '/house-museum-laszlo-nagy',
];

const categories = await getAll('categories', { _fields: 'id,slug,parent,count' });
const byId = new Map(categories.map((category) => [category.id, category]));
const roots = new Map(
  ['news-and-events', 'exhibitions', 'main-collections', 'virtual-collections']
    .map((slug) => [slug, categories.find((category) => category.slug === slug)])
    .filter(([, category]) => category),
);
const descendantsByRoot = new Map();
for (const [slug, rootCategory] of roots) {
  descendantsByRoot.set(
    slug,
    categories.filter((category) => {
      let parent = category;
      while (parent?.parent) {
        if (parent.parent === rootCategory.id) return true;
        parent = byId.get(parent.parent);
      }
      return false;
    }),
  );
}

const relevantCategories = [
  ...roots.values(),
  ...[...descendantsByRoot.values()].flat(),
];
const uniqueRelevantCategories = [...new Map(
  relevantCategories.map((category) => [category.id, category]),
).values()];
const postsById = new Map();
for (const category of uniqueRelevantCategories) {
  const posts = await getAll('posts', {
    categories: String(category.id),
    _fields: 'id,slug,modified_gmt,categories',
  });
  for (const post of posts) postsById.set(post.id, post);
}

function categoryRootAndType(post) {
  let untypedCollectionRoot;
  for (const id of post.categories || []) {
    let category = byId.get(id);
    let directChild;
    while (category) {
      if (['main-collections', 'virtual-collections'].includes(category.slug)) {
        if (directChild) return { root: category.slug, type: directChild.slug };
        untypedCollectionRoot = untypedCollectionRoot || { root: category.slug };
        break;
      }
      if (category.slug === 'exhibitions') return { root: 'exhibitions' };
      if (category.slug === 'news-and-events') return { root: 'news-and-events' };
      directChild = category;
      category = category.parent ? byId.get(category.parent) : null;
    }
  }
  return untypedCollectionRoot || null;
}

const urls = new Map();
function addUrl(urlPath, modified) {
  const lastmod = modified && !Number.isNaN(Date.parse(modified))
    ? new Date(modified).toISOString()
    : undefined;
  const existing = urls.get(urlPath);
  if (!existing || (lastmod && (!existing.lastmod || lastmod > existing.lastmod))) {
    urls.set(urlPath, { lastmod });
  }
}

for (const urlPath of staticPaths) addUrl(urlPath);

for (const post of postsById.values()) {
  if (!post.slug) continue;
  const route = categoryRootAndType(post);
  if (!route) continue;
  const slug = normalizedSlug(post.slug);
  if (route.root === 'main-collections' || route.root === 'virtual-collections') {
    if (!route.type) continue;
    addUrl(`/${route.root}/detail/${normalizedSlug(route.type)}/${slug}`, post.modified_gmt);
  } else if (route.root === 'exhibitions') {
    addUrl(`/exhibitions/${slug}`, post.modified_gmt);
  } else {
    addUrl(`/news-and-events/${slug}`, post.modified_gmt);
  }
}

for (const collectionRoot of ['main-collections', 'virtual-collections']) {
  for (const category of descendantsByRoot.get(collectionRoot) || []) {
    if (category.parent === roots.get(collectionRoot).id) {
      addUrl(`/${collectionRoot}/intro/${normalizedSlug(category.slug)}`);
    }
  }
}

for (const [slug, path] of [
  ['news-and-events', '/news-and-events'],
  ['news', '/news'],
  ['events', '/events'],
]) {
  const category = categories.find((item) => item.slug === slug);
  const pageCount = Math.ceil((Number(category?.count) || 0) / 10);
  for (let page = 2; page <= pageCount; page++) addUrl(`${path}?page=${page}`);
}

const entries = [...urls].sort(([left], [right]) => left.localeCompare(right));
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...entries.flatMap(([urlPath, { lastmod }]) => [
    '  <url>',
    `    <loc>${xmlEscape(`${siteRoot}${urlPath}`)}</loc>`,
    ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
    '  </url>',
  ]),
  '</urlset>',
  '',
].join('\n');

await writeFile(path.join(root, 'build', 'sitemap.xml'), xml, 'utf8');
console.log(`Generated build/sitemap.xml with ${entries.length} URLs for ${siteRoot}.`);
