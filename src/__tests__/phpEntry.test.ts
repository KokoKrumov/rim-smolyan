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
const hasPhp = spawnSync('php', ['-n', '-v']).status === 0;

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
    root = await mkdtemp(path.join(tmpdir(), 'rim-php-'));
    await Promise.all([
      copyFile(path.join(repo, 'public', 'index.php'), path.join(root, 'index.php')),
      copyFile(path.join(repo, 'index.html'), path.join(root, 'react.html')),
      writeFile(path.join(root, 'seo.json'), JSON.stringify({
        siteUrl: 'https://museum.test',
        ...seoPages,
      })),
    ]);

    const reserved = createServer();
    const port = await listen(reserved);
    await close(reserved);
    baseURL = `http://127.0.0.1:${port}`;
    php = spawn('php', ['-n', '-S', `127.0.0.1:${port}`, 'index.php'], { cwd: root, stdio: 'ignore' });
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
    if (root) await rm(root, { recursive: true, force: true });
  });

  it('serves a static page with its metadata and paginated canonical', async () => {
    const page = await get('/news/?page=12');

    expect(page).toMatchObject({
      status: 200,
      title: seoPages.bg.pages['/news'].title,
      description: seoPages.bg.pages['/news'].description,
      canonical: 'https://museum.test/news?page=12',
      image: 'https://museum.test/images/share-image.jpg',
      type: 'website',
    });
    expect(page.headers.get('cache-control')).toBe('must-revalidate, proxy-revalidate');
  });

  it.each(['/missing-page', '/news:80', '/funds'])('returns 404 for %s', async (url) => {
    const page = await get(url);

    expect(page.status).toBe(404);
    expect(page.title).toBe(seoPages.bg.notFound.title);
    expect(page.headers.get('x-robots-tag')).toBe('noindex');
  });

  it.each([
    ['/news/missing-post', '/news'],
    ['/news-and-events/opening-hours', '/news-and-events'],
    ['/events/opening-hours', '/events'],
    ['/exhibitions/%D0%B2%D0%B0%D0%B7%D0%B0', '/exhibitions'],
    ['/main-collections/detail/archaeology/vase', '/main-collections'],
    ['/virtual-collections/detail/archaeology/vase', '/virtual-collections'],
  ] as const)(
    'serves %s with section metadata and no WordPress configuration',
    async (route, section) => {
      const page = await get(route);

      expect(page).toMatchObject({
        ...seoPages.bg.pages[section],
        status: 200,
        canonical: `https://museum.test${route}`,
        image: 'https://museum.test/images/share-image.jpg',
        type: 'website',
      });
      expect(page.headers.get('cache-control')).toBe('must-revalidate, proxy-revalidate');
      expect(page.headers.get('x-robots-tag')).toBeNull();
    },
  );
});
