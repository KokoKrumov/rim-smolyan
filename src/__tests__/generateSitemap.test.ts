// @vitest-environment node
import { readFile, writeFile } from 'node:fs/promises';

vi.mock('node:fs/promises', () => ({ readFile: vi.fn(), writeFile: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();
const siteUrl = 'https://museum.test';
const originalTimeZone = process.env.TZ;

beforeEach(() => {
  process.env.TZ = 'Pacific/Honolulu';
  vi.resetModules();
  vi.resetAllMocks();
  vi.mocked(readFile).mockResolvedValue(JSON.stringify({
    apiUrl: 'https://wordpress.test/wp-json/wp/v2',
    siteUrl,
    bg: { pages: { '/': {} } },
  }));
  fetchMock.mockRejectedValue(new Error('Unexpected WordPress request'));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimeZone;
});

it('paginates one category union and keeps the canonical paths of posts in multiple categories', async () => {
  fetchMock
    .mockResolvedValueOnce(Response.json([
      { id: 1, slug: 'news-and-events', parent: 0 },
      { id: 2, slug: 'exhibitions', parent: 0 },
      { id: 3, slug: 'main-collections', parent: 0 },
      { id: 4, slug: 'virtual-collections', parent: 0 },
      { id: 5, slug: 'archaeology', parent: 3 },
      { id: 6, slug: 'pottery', parent: 5 },
      { id: 7, slug: 'unrelated', parent: 0 },
    ]))
    .mockResolvedValueOnce(Response.json([
      { slug: 'expo', categories: [1, 2] },
      { slug: 'vase', categories: [1, 6] },
    ], { headers: { 'X-WP-TotalPages': '2' } }))
    .mockResolvedValueOnce(Response.json([
      { slug: 'offset-story', categories: [1], modified_gmt: '2026-12-10T12:00:00+02:00' },
      { slug: 'story', categories: [1], modified_gmt: '2026-12-10T12:00:00' },
    ]));

  await import('../../scripts/generate-sitemap.js');

  const requests = fetchMock.mock.calls.map(([url]) => new URL(String(url)));
  expect(requests.map((url) => url.pathname)).toEqual([
    '/wp-json/wp/v2/categories',
    '/wp-json/wp/v2/posts',
    '/wp-json/wp/v2/posts',
  ]);
  for (const [index, url] of requests.slice(1).entries()) {
    expect(url.searchParams.get('categories')?.split(',').sort()).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(url.searchParams.get('page')).toBe(String(index + 1));
  }
  const xml = String(vi.mocked(writeFile).mock.calls[0]?.[1]);
  expect([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url)).toEqual([
    `${siteUrl}/`,
    `${siteUrl}/exhibitions/expo`,
    `${siteUrl}/main-collections/detail/archaeology/vase`,
    `${siteUrl}/main-collections/intro/archaeology`,
    `${siteUrl}/news-and-events/offset-story`,
    `${siteUrl}/news-and-events/story`,
  ]);
  expect(xml).toContain('<lastmod>2026-12-10T10:00:00.000Z</lastmod>');
  expect(xml).toContain('<lastmod>2026-12-10T12:00:00.000Z</lastmod>');
});

it('writes the static sitemap without fetching posts when no categories match', async () => {
  fetchMock.mockResolvedValueOnce(Response.json([{ id: 7, slug: 'unrelated', parent: 0 }]));

  await import('../../scripts/generate-sitemap.js');

  expect(fetchMock).toHaveBeenCalledOnce();
  expect(writeFile).toHaveBeenCalledWith(
    expect.stringMatching(/sitemap\.xml$/),
    expect.stringContaining(`<loc>${siteUrl}/</loc>`),
    'utf8',
  );
});
