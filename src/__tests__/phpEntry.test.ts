// @vitest-environment node
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import seoPages from '../utilities/seoPages.json';

const repo = fileURLToPath(new URL('../..', import.meta.url));
// The entry needs PHP with cURL; machines without it skip this suite.
const hasPhp = /^curl$/m.test(spawnSync('php', ['-m'], { encoding: 'utf8' }).stdout ?? '');

const posts: Record<string, object> = {
  'opening-hours': {
    slug: 'opening-hours',
    title: { rendered: 'Opening &amp; hours' },
    excerpt: { rendered: '<p>Short summary</p>' },
    content: { rendered: '<p>Full text</p>' },
    _embedded: {
      'wp:featuredmedia': [{ source_url: 'https://api.museum.test/uploads/ваза.jpg' }],
      'wp:term': [[{ slug: 'news-and-events' }, { slug: 'news' }], []],
    },
  },
  ваза: {
    slug: '%d0%b2%d0%b0%d0%b7%d0%b0',
    title: { rendered: 'Ваза' },
    excerpt: { rendered: '' },
    content: { rendered: `<p>${'дума '.repeat(60)}</p>` },
    _embedded: {
      'wp:term': [[{ slug: 'news-and-events' }, { slug: 'temporary-exhibitions' }]],
    },
  },
};

function listen(server: Server) {
  return new Promise<number>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
  });
}

function close(server: Server) {
  return new Promise((resolve) => server.close(resolve));
}

describe.skipIf(!hasPhp)('PHP entry', () => {
  let root: string;
  let wordpress: Server;
  let php: ChildProcess;
  let baseURL: string;

  async function get(pathname: string) {
    const response = await fetch(`${baseURL}${pathname}`);
    const html = await response.text();
    const find = (pattern: RegExp) => html.match(pattern)?.[1];
    return {
      status: response.status,
      headers: response.headers,
      title: find(/<title>([^<]*)<\/title>/),
      description: find(/name="description"\s+content="([^"]*)"/),
      canonical: find(/rel="canonical" href="([^"]*)"/),
      image: find(/property="og:image" content="([^"]*)"/),
      type: find(/property="og:type" content="([^"]*)"/),
    };
  }

  beforeAll(async () => {
    wordpress = createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://wordpress.test');
      const slug = url.searchParams.get('slug') ?? '';
      if (slug === 'wordpress-down') {
        response.writeHead(500).end();
        return;
      }
      // Like WordPress, embed only when _fields also lists _links.
      const fields = (url.searchParams.get('_fields') ?? '').split(',');
      const embeds = fields.includes('_links') && fields.includes('_embedded');
      const post = posts[slug];
      const body = post ? [embeds ? post : { ...post, _embedded: undefined }] : [];
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    });
    const wordpressPort = await listen(wordpress);

    root = await mkdtemp(path.join(tmpdir(), 'rim-php-'));
    await Promise.all([
      copyFile(path.join(repo, 'public', 'index.php'), path.join(root, 'index.php')),
      copyFile(path.join(repo, 'index.html'), path.join(root, 'react.html')),
      writeFile(path.join(root, 'seo.json'), JSON.stringify({
        siteUrl: 'https://museum.test',
        apiUrl: `http://127.0.0.1:${wordpressPort}`,
        ...seoPages,
      })),
    ]);

    const reserved = createServer();
    const port = await listen(reserved);
    await close(reserved);
    baseURL = `http://127.0.0.1:${port}`;
    php = spawn('php', ['-S', `127.0.0.1:${port}`, 'index.php'], { cwd: root, stdio: 'ignore' });
    await vi.waitFor(async () => { await fetch(baseURL); }, { timeout: 10000, interval: 100 });
  }, 20000);

  afterAll(async () => {
    if (php && php.exitCode === null) {
      // The directory cannot be removed while PHP still has it as its working directory.
      await new Promise((resolve) => {
        php.once('exit', resolve);
        php.kill();
      });
    }
    if (wordpress) await close(wordpress);
    if (root) await rm(root, { recursive: true, force: true });
  });

  it('serves a static page with its metadata and paginated canonical', async () => {
    const page = await get('/news/?page=12');

    expect(page).toMatchObject({
      status: 200,
      title: seoPages.pages['/news'].title,
      description: seoPages.pages['/news'].description,
      canonical: 'https://museum.test/news?page=12',
      image: 'https://museum.test/images/share-image.jpg',
      type: 'website',
    });
    expect(page.headers.get('cache-control')).toBe('must-revalidate, proxy-revalidate');
  });

  it('describes a post with its WordPress title, summary and image', async () => {
    expect(await get('/news/opening-hours')).toMatchObject({
      status: 200,
      title: `Opening &amp; hours | ${seoPages.siteName}`,
      description: 'Short summary',
      canonical: 'https://museum.test/news-and-events/opening-hours',
      image: 'https://api.museum.test/uploads/%D0%B2%D0%B0%D0%B7%D0%B0.jpg',
      type: 'article',
    });
  });

  it.each(['/news-and-events', '/exhibitions'])(
    'gives an exhibition post requested under %s the exhibition canonical',
    async (section) => {
      const page = await get(`${section}/%D0%B2%D0%B0%D0%B7%D0%B0`);

      expect(page.status).toBe(200);
      expect(page.canonical).toBe('https://museum.test/exhibitions/%D0%B2%D0%B0%D0%B7%D0%B0');
      expect(page.description).toBe(`${'дума '.repeat(31)}ду...`);
    },
  );

  it.each(['/missing-page', '/news/missing-post', '/news:80'])('returns 404 for %s', async (url) => {
    const page = await get(url);

    expect(page.status).toBe(404);
    expect(page.title).toBe(seoPages.notFound.title);
    expect(page.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('returns an uncached 503 when WordPress cannot answer', async () => {
    const page = await get('/news/wordpress-down');

    expect(page.status).toBe(503);
    expect(page.headers.get('cache-control')).toBe('no-store');
    expect(page.headers.get('retry-after')).toBe('60');
  });
});
