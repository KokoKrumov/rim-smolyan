import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Runs after `vite build`, which writes the site URL, API URL and static pages to build/seo.json.
const buildDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'build');
const seo = JSON.parse(await readFile(path.join(buildDir, 'seo.json'), 'utf8'));
const apiRoot = new URL(seo.apiUrl);
apiRoot.pathname = `${apiRoot.pathname.replace(/\/+$/, '')}/`;
const siteRoot = seo.siteUrl;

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

const categories = await getAll('categories', { _fields: 'id,slug,parent' });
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

// Same rule as public/index.php and articleCanonicalPath() in src/utilities/seo.js:
// a collection item keeps its collection URL and an exhibition post is not listed as news.
function postPath(post) {
  const slug = normalizedSlug(post.slug);
  let isExhibition = false;
  let isNews = false;
  for (const id of post.categories || []) {
    let category = byId.get(id);
    let directChild;
    while (category) {
      if (['main-collections', 'virtual-collections'].includes(category.slug)) {
        if (directChild) {
          return `/${category.slug}/detail/${normalizedSlug(directChild.slug)}/${slug}`;
        }
        break;
      }
      if (category.slug === 'exhibitions') isExhibition = true;
      if (category.slug === 'news-and-events') isNews = true;
      directChild = category;
      category = category.parent ? byId.get(category.parent) : null;
    }
  }
  if (isExhibition) return `/exhibitions/${slug}`;
  return isNews ? `/news-and-events/${slug}` : null;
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

for (const urlPath of Object.keys(seo.pages)) addUrl(urlPath);

for (const post of postsById.values()) {
  if (!post.slug) continue;
  const urlPath = postPath(post);
  if (urlPath) addUrl(urlPath, post.modified_gmt);
}

for (const collectionRoot of ['main-collections', 'virtual-collections']) {
  for (const category of descendantsByRoot.get(collectionRoot) || []) {
    if (category.parent === roots.get(collectionRoot).id) {
      addUrl(`/${collectionRoot}/intro/${normalizedSlug(category.slug)}`);
    }
  }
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

await writeFile(path.join(buildDir, 'sitemap.xml'), xml, 'utf8');
console.log(`Generated build/sitemap.xml with ${entries.length} URLs for ${siteRoot}.`);
