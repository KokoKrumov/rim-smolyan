import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import streams from '../../../../api/streams';
import categoriesReducer, { fetchCategories } from '../../../../store/categoriesSlice';
import newsErrorReducer from '../../../../store/newsErrorSlice';
import newsReducer, { fetchNews } from '../../../../store/newsSlice';
import messages from '../../../../translations/en.json';
import NewsPage from '../NewsPage';

vi.mock('../../../../api/streams', () => ({ default: { get: vi.fn() } }));
const mockStreamsGet = vi.mocked(streams.get, { partial: true });

const categories = [
  { id: 10, slug: 'news-and-events', name: 'All', count: 30 },
  { id: 11, slug: 'news', name: 'News', count: 20 },
  { id: 12, slug: 'events', name: 'Events', count: 10 },
];

const article = (slug: string, title: string) => ({
  slug,
  title: { rendered: title },
  excerpt: { rendered: `<p>${title} summary</p>` },
  date_gmt: '2024-03-15T12:00:00',
  _embedded: {},
});

let observer: TestIntersectionObserver;

class TestIntersectionObserver {
  callback: (entries: { boundingClientRect: { y: number } }[]) => void;
  options: IntersectionObserverInit;
  observe = vi.fn();
  disconnect = vi.fn();

  constructor(
    callback: (entries: { boundingClientRect: { y: number } }[]) => void,
    options: IntersectionObserverInit,
  ) {
    this.callback = callback;
    this.options = options;
    observer = this;
  }
}

function renderNewsPage({ path = '/news-and-events', storedCategories = true, initialNews = {}, initialCategories = categories } = {}) {
  window.history.replaceState(null, '', path);
  if (storedCategories) {
    sessionStorage.setItem('categories', JSON.stringify(categories));
  }
  const store = configureStore({
    reducer: { news: newsReducer, newsError: newsErrorReducer, categories: categoriesReducer },
    preloadedState: { categories: initialCategories, news: initialNews },
  });
  const result = render(
    <Provider store={store}>
      <IntlProvider locale="en" messages={messages}>
        <BrowserRouter>
          <NewsPage />
        </BrowserRouter>
      </IntlProvider>
    </Provider>
  );
  return { ...result, store };
}

describe('NewsPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.resetAllMocks();
    vi.stubGlobal('IntersectionObserver', TestIntersectionObserver);
    vi.stubGlobal('scrollTo', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    document.body.style.overflow = '';
  });

  it('resets old news, loads the current category and observes the pagination sentinel', async () => {
    const first = article('new-story', 'New story');
    mockStreamsGet.mockResolvedValue({ data: [first] });
    const old = article('old-story', 'Old story');
    const { store } = renderNewsPage({ initialNews: { 0: old } });

    expect(await screen.findByRole('link', { name: 'New story' })).toHaveAttribute(
      'href',
      '/news-and-events/new-story'
    );
    expect(screen.queryByRole('link', { name: 'Old story' })).not.toBeInTheDocument();
    expect(store.getState().news).toEqual({ 0: first });
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringMatching(/categories=10&.*&page=1&per_page=10$/));
    expect(screen.getByRole('link', { name: 'Всички' })).toHaveClass('active');
    expect(observer.options).toEqual({ root: null, rootMargin: '0px', threshold: 0.9 });
    expect(observer.observe).toHaveBeenCalledWith(expect.any(HTMLElement));
  });

  it('switches category, resets the visible list and does not reload the active tab', async () => {
    mockStreamsGet.mockImplementation((url) => {
      if (url.includes('categories=10')) return Promise.resolve({ data: [article('all-story', 'All story')] });
      if (url.includes('categories=11')) return Promise.resolve({ data: [article('news-story', 'News story')] });
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    renderNewsPage();

    expect(await screen.findByRole('link', { name: 'All story' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Новини' }));

    expect(await screen.findByRole('link', { name: 'News story' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'All story' })).not.toBeInTheDocument();
    expect(window.location.pathname).toBe('/news');
    expect(screen.getByRole('link', { name: 'Новини' })).toHaveClass('active');
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringMatching(/categories=11&.*&page=1&per_page=10$/));

    const requestCount = mockStreamsGet.mock.calls.length;
    await user.click(screen.getByRole('link', { name: 'Новини' }));
    expect(mockStreamsGet).toHaveBeenCalledTimes(requestCount);
  });

  it('appends the next page when the sentinel moves upward', async () => {
    mockStreamsGet.mockImplementation((url) => {
      if (url.includes('page=1&per_page=10')) return Promise.resolve({ data: [article('first', 'First story')] });
      if (url.includes('page=2&per_page=10')) return Promise.resolve({ data: [article('second', 'Second story')] });
      throw new Error(`Unexpected request: ${url}`);
    });

    renderNewsPage();

    expect(await screen.findByRole('link', { name: 'First story' })).toBeInTheDocument();
    act(() => observer.callback([{ boundingClientRect: { y: 100 } }]));
    act(() => observer.callback([{ boundingClientRect: { y: 50 } }]));

    expect(await screen.findByRole('link', { name: 'Second story' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'First story' })).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringMatching(/categories=10&.*&page=2&per_page=10$/));
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Page 2' })).not.toHaveAttribute('aria-current');
  });

  it('loads the requested query page and exposes crawlable page links', async () => {
    mockStreamsGet.mockResolvedValue({ data: [article('page-two', 'Page two')] });
    renderNewsPage({ path: '/news?page=2' });

    expect(await screen.findByRole('link', { name: 'Page two' })).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenCalledWith(
      expect.stringMatching(/categories=11&.*&page=2&per_page=10$/),
    );
    expect(screen.getByRole('link', { name: 'Page 1' })).toHaveAttribute('href', '/news');
    expect(screen.getByRole('link', { name: 'Page 2' })).toHaveAttribute('href', '/news?page=2');
    expect(screen.getByRole('link', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows pagination only after loading and highlights no page without ?page=', async () => {
    const firstPage = Promise.withResolvers<{ data: unknown }>();
    const nextPage = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockImplementation((url) => (
      url.includes('page=1&') ? firstPage.promise : nextPage.promise
    ));
    const { store } = renderNewsPage({ storedCategories: false, initialCategories: [] });

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'News pages' })).not.toBeInTheDocument();
    act(() => store.dispatch(fetchCategories.fulfilled(categories, 'request')));
    expect(screen.queryByRole('navigation', { name: 'News pages' })).not.toBeInTheDocument();

    await act(async () => firstPage.resolve({ data: [article('first', 'First story')] }));
    expect(await screen.findByRole('navigation', { name: 'News pages' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Page 1' })).not.toHaveClass('active');
    expect(screen.getByRole('link', { name: 'Page 1' })).not.toHaveClass('fw-bold');

    act(() => observer.callback([{ boundingClientRect: { y: 100 } }]));
    act(() => observer.callback([{ boundingClientRect: { y: 50 } }]));
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'News pages' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'First story' })).toBeInTheDocument();

    await act(async () => nextPage.resolve({ data: [article('second', 'Second story')] }));
    expect(await screen.findByRole('navigation', { name: 'News pages' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    const pagination = screen.getByRole('navigation', { name: 'News pages' });
    expect(within(pagination).getAllByRole('link').filter((link) => link.classList.contains('active'))).toEqual([]);
    expect(screen.getByRole('link', { name: 'Page 1' })).not.toHaveClass('fw-bold');
  });

  it('does not request a page beyond X-WP-TotalPages', async () => {
    mockStreamsGet.mockImplementation((url) => Promise.resolve({
      data: [article(`story-${url.match(/page=(\d+)/)?.[1]}`, `Story ${url.match(/page=(\d+)/)?.[1]}`)],
      headers: { 'x-wp-totalpages': '2' },
    }));
    renderNewsPage();
    await screen.findByRole('link', { name: 'Story 1' });

    act(() => observer.callback([{ boundingClientRect: { y: 100 } }]));
    act(() => observer.callback([{ boundingClientRect: { y: 50 } }]));
    await screen.findByRole('link', { name: 'Story 2' });
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());

    act(() => observer.callback([{ boundingClientRect: { y: 25 } }]));
    act(() => observer.callback([{ boundingClientRect: { y: 10 } }]));

    expect(mockStreamsGet).toHaveBeenCalledTimes(2);
  });

  it('resets to page one after infinite scrolling when its link targets the same URL', async () => {
    mockStreamsGet.mockImplementation((url) => {
      if (url.includes('page=1&')) return Promise.resolve({ data: [article('first', 'First story')] });
      if (url.includes('page=2&')) return Promise.resolve({ data: [article('second', 'Second story')] });
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    renderNewsPage({ path: '/news' });

    await screen.findByRole('link', { name: 'First story' });
    await user.click(screen.getByRole('link', { name: 'Page 1' }));
    expect(mockStreamsGet).toHaveBeenCalledOnce();
    expect(window.scrollTo).not.toHaveBeenCalled();

    act(() => observer.callback([{ boundingClientRect: { y: 100 } }]));
    act(() => observer.callback([{ boundingClientRect: { y: 50 } }]));
    await screen.findByRole('link', { name: 'Second story' });

    await user.click(screen.getByRole('link', { name: 'Page 1' }));

    await waitFor(() => expect(mockStreamsGet).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Second story' })).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'First story' })).toBeInTheDocument();
    expect(window.location.pathname + window.location.search).toBe('/news');
    expect(screen.getByRole('link', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Page 1' })).not.toHaveClass('active');
    expect(mockStreamsGet).toHaveBeenLastCalledWith(
      expect.stringMatching(/categories=11&.*&page=1&per_page=10$/),
    );
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith({
      top: 0, left: 0, behavior: 'instant',
    });
  });

  it('resets scroll when a numbered link changes the query page', async () => {
    mockStreamsGet.mockResolvedValue({ data: [article('story', 'Story')] });
    const user = userEvent.setup();
    renderNewsPage({ path: '/news' });
    await screen.findByRole('link', { name: 'Story' });

    await user.click(screen.getByRole('link', { name: 'Page 2' }));

    expect(window.location.search).toBe('?page=2');
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith({
      top: 0, left: 0, behavior: 'instant',
    });
    await waitFor(() => expect(mockStreamsGet).toHaveBeenCalledTimes(2));
  });

  it('links only the first, last and neighbouring pages of a long listing', async () => {
    mockStreamsGet.mockResolvedValue({ data: [article('page-twelve', 'Page twelve')] });
    renderNewsPage({
      path: '/news?page=12',
      storedCategories: false,
      initialCategories: categories.map((category) => ({ ...category, count: 460 })),
    });

    expect(await screen.findByRole('link', { name: 'Page twelve' })).toBeInTheDocument();
    const pagination = screen.getByRole('navigation', { name: 'News pages' });
    expect(within(pagination).getAllByRole('link').map((link) => link.textContent))
      .toEqual(['1', '10', '11', '12', '13', '14', '46']);
  });

  it('keeps the URL-selected page linked as current after infinite scrolling past it', async () => {
    mockStreamsGet.mockImplementation((url) => Promise.resolve({
      data: [article(`story-${url.match(/page=(\d+)/)?.[1]}`, `Story ${url.match(/page=(\d+)/)?.[1]}`)],
    }));
    renderNewsPage({
      path: '/news?page=3',
      storedCategories: false,
      initialCategories: categories.map((category) => ({ ...category, count: 460 })),
    });
    await screen.findByRole('link', { name: 'Story 3' });
    expect(screen.getByRole('link', { name: 'Page 3' })).toHaveClass('active', 'fw-bold');

    for (const nextPage of [4, 5, 6]) {
      act(() => observer.callback([{ boundingClientRect: { y: 100 } }]));
      act(() => observer.callback([{ boundingClientRect: { y: 50 } }]));
      await screen.findByRole('link', { name: `Story ${nextPage}` });
    }

    const pagination = screen.getByRole('navigation', { name: 'News pages' });
    expect(within(pagination).getAllByRole('link').map((link) => link.textContent))
      .toEqual(['1', '3', '4', '5', '6', '7', '8', '46']);
    expect(within(pagination).getByRole('link', { name: 'Page 3' })).toHaveAttribute('aria-current', 'page');
    expect(within(pagination).getByRole('link', { name: 'Page 3' })).not.toHaveClass('active');
    expect(within(pagination).getByRole('link', { name: 'Page 6' })).not.toHaveAttribute('aria-current');
  });

  it('uses Redux categories when no categories are cached', async () => {
    mockStreamsGet.mockResolvedValue({ data: [article('news-story', 'News story')] });
    renderNewsPage({ path: '/news', storedCategories: false });

    expect(await screen.findByRole('link', { name: 'News story' })).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringMatching(/categories=11&.*&page=1&per_page=10$/));
  });

  it('continues pagination using cached categories while Redux categories are unavailable', async () => {
    mockStreamsGet.mockImplementation((url) => (
      url.includes('page=1&')
        ? Promise.resolve({ data: [article('first', 'First story')] })
        : Promise.resolve({ data: [article('second', 'Second story')] })
    ));
    renderNewsPage({ initialCategories: [] });

    expect(await screen.findByRole('link', { name: 'First story' })).toBeInTheDocument();
    act(() => observer.callback([{ boundingClientRect: { y: 100 } }]));
    act(() => observer.callback([{ boundingClientRect: { y: 50 } }]));

    expect(await screen.findByRole('link', { name: 'Second story' })).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringMatching(/categories=10&.*&page=2&per_page=10$/));
  });

  it('does not request news when the selected category is unavailable', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderNewsPage({
      path: '/news',
      initialCategories: [{ id: 8, slug: 'exhibitions', name: 'Exhibitions', count: 0 }],
    });

    expect(mockStreamsGet).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith('Category not found: /news');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('reports a category that arrives after mount without the selected slug', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { store } = renderNewsPage({ path: '/news', storedCategories: false, initialCategories: [] });
    act(() => store.dispatch(fetchCategories.fulfilled(
      [{ id: 8, slug: 'exhibitions', name: 'Exhibitions', count: 0 }],
      'request',
    )));

    await waitFor(() => expect(error).toHaveBeenCalledWith('Category not found: /news'));
    expect(mockStreamsGet).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('loads a cold route when categories arrive after storage is populated', async () => {
    mockStreamsGet.mockResolvedValue({ data: [article('news-story', 'News story')] });
    const { store } = renderNewsPage({ path: '/news', storedCategories: false, initialCategories: [] });
    sessionStorage.setItem('categories', JSON.stringify(categories));
    act(() => store.dispatch(fetchCategories.fulfilled(categories, 'request')));

    expect(await screen.findByRole('link', { name: 'News story' })).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenCalledOnce();
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringMatching(/categories=11&.*&page=1&per_page=10$/));
  });

  it('loads the requested page when categories arrive on a cold deep pagination visit', async () => {
    mockStreamsGet.mockResolvedValue({ data: [article('third-page', 'Third page story')] });
    const { store } = renderNewsPage({ path: '/news?page=3', storedCategories: false, initialCategories: [] });
    act(() => store.dispatch(fetchCategories.fulfilled(categories, 'request')));

    expect(await screen.findByRole('link', { name: 'Third page story' })).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenCalledOnce();
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringMatching(/categories=11&.*&page=3&per_page=10$/));
  });

  it('replaces the listing when changed categories reload a deep pagination page', async () => {
    mockStreamsGet.mockImplementation((url) => Promise.resolve({
      data: url.includes('categories=99')
        ? [article('stale', 'Stale story')]
        : [article('fresh', 'Fresh story')],
    }));
    const staleCategories = categories.map((category) => (
      category.slug === 'news' ? { ...category, id: 99 } : category
    ));
    const { store } = renderNewsPage({ path: '/news?page=3', initialCategories: staleCategories });
    expect(await screen.findByRole('link', { name: 'Stale story' })).toBeInTheDocument();

    act(() => store.dispatch(fetchCategories.fulfilled(categories, 'request')));

    expect(await screen.findByRole('link', { name: 'Fresh story' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Stale story' })).not.toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenLastCalledWith(expect.stringMatching(/categories=11&.*&page=3&per_page=10$/));
  });

  it('disconnects pagination observation when the page unmounts', () => {
    mockStreamsGet.mockResolvedValue({ data: [] });
    const { unmount } = renderNewsPage();
    unmount();
    expect(observer.disconnect).toHaveBeenCalledOnce();
  });

  it.each(['', 'auto', 'hidden'])('preserves document overflow "%s" when leaving the news page', (overflow) => {
    mockStreamsGet.mockResolvedValue({ data: [] });
    document.body.style.overflow = overflow;
    const { unmount } = renderNewsPage();

    unmount();

    expect(document.body.style.overflow).toBe(overflow);
  });

  it('does not advance pagination while the first page is pending', async () => {
    const firstPage = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockImplementation((url) => (
      url.includes('page=1&') ? firstPage.promise : Promise.resolve({ data: [article('second', 'Second story')] })
    ));
    const { store } = renderNewsPage({ storedCategories: false, initialCategories: [] });
    act(() => store.dispatch(fetchCategories.fulfilled(categories, 'request')));
    expect(mockStreamsGet).toHaveBeenCalledOnce();

    act(() => observer.callback([{ boundingClientRect: { y: 100 } }]));
    act(() => observer.callback([{ boundingClientRect: { y: 50 } }]));
    expect(mockStreamsGet).toHaveBeenCalledOnce();

    await act(async () => {
      firstPage.resolve({ data: [article('first', 'First story')] });
      await firstPage.promise;
    });
    expect(await screen.findByRole('link', { name: 'First story' })).toBeInTheDocument();
    act(() => observer.callback([{ boundingClientRect: { y: 25 } }]));

    expect(await screen.findByRole('link', { name: 'Second story' })).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringMatching(/page=2&per_page=10$/));
  });

  it('retries a failed first page before requesting page two', async () => {
    let firstPageRequests = 0;
    mockStreamsGet.mockImplementation((url) => {
      if (url.includes('page=1&')) {
        firstPageRequests += 1;
        return firstPageRequests === 1
          ? Promise.reject(new Error('Network unavailable'))
          : Promise.resolve({ data: [article('first', 'First story')] });
      }
      return Promise.resolve({ data: [article('second', 'Second story')] });
    });
    const { store } = renderNewsPage();
    await waitFor(() => expect(store.getState().newsError).toHaveProperty('newsError', true));
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());

    act(() => observer.callback([{ boundingClientRect: { y: 100 } }]));
    act(() => observer.callback([{ boundingClientRect: { y: 50 } }]));
    expect(await screen.findByRole('link', { name: 'First story' })).toBeInTheDocument();
    expect(firstPageRequests).toBe(2);
    expect(mockStreamsGet).toHaveBeenLastCalledWith(expect.stringMatching(/page=1&per_page=10$/));

    act(() => observer.callback([{ boundingClientRect: { y: 25 } }]));
    expect(await screen.findByRole('link', { name: 'Second story' })).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenLastCalledWith(expect.stringMatching(/page=2&per_page=10$/));
  });

  it('does not hide the list spinner for an unrelated request failure', async () => {
    const pendingPage = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockImplementation((url) => (
      url.includes('categories=10')
        ? pendingPage.promise
        : Promise.reject(new Error('Network unavailable'))
    ));
    const { store } = renderNewsPage();

    await act(async () => { await store.dispatch(fetchNews(99)); });

    expect(store.getState().newsError).toHaveProperty('newsError', true);
    expect(screen.getByRole('status')).toBeInTheDocument();

    await act(async () => pendingPage.resolve({ data: [article('first', 'First story')] }));
    expect(await screen.findByRole('link', { name: 'First story' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('does not duplicate the previous page after a failed pagination request', async () => {
    let pageTwoRequests = 0;
    mockStreamsGet.mockImplementation((url) => {
      if (url.includes('page=1&')) return Promise.resolve({ data: [article('first', 'First story')] });
      pageTwoRequests += 1;
      return pageTwoRequests === 1
        ? Promise.reject(new Error('Network unavailable'))
        : Promise.resolve({ data: [article('second', 'Second story')] });
    });
    const { container } = renderNewsPage();
    expect(await screen.findByRole('link', { name: 'First story' })).toBeInTheDocument();

    act(() => observer.callback([{ boundingClientRect: { y: 100 } }]));
    act(() => observer.callback([{ boundingClientRect: { y: 50 } }]));
    await waitFor(() => expect(pageTwoRequests).toBe(1));
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    expect(screen.getAllByRole('link', { name: 'First story' })).toHaveLength(1);

    act(() => observer.callback([{ boundingClientRect: { y: 25 } }]));
    expect(await screen.findByRole('link', { name: 'Second story' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'First story' })).toHaveLength(1);
    expect(container.querySelectorAll('.nae-item')).toHaveLength(2);
  });

  it('updates the visible list only from the latest fulfilled category request', async () => {
    const cachedPage = Promise.withResolvers<{ data: unknown }>();
    const refreshedPage = Promise.withResolvers<{ data: unknown }>();
    const refreshedCategories = categories.map((category) => ({ ...category, id: category.id + 100 }));
    const cachedStory = article('cached', 'Cached story');
    const refreshedStory = article('refreshed', 'Refreshed story');
    mockStreamsGet.mockImplementation(() => (
      mockStreamsGet.mock.calls.length === 1 ? cachedPage.promise : refreshedPage.promise
    ));
    const { store } = renderNewsPage({ initialCategories: [] });
    act(() => store.dispatch(fetchCategories.fulfilled(refreshedCategories, 'refresh')));

    await act(async () => {
      cachedPage.resolve({ data: [cachedStory] });
      await cachedPage.promise;
    });
    expect(screen.queryByRole('link', { name: 'Cached story' })).not.toBeInTheDocument();

    await act(async () => {
      refreshedPage.resolve({ data: [refreshedStory] });
      await refreshedPage.promise;
    });
    expect(await screen.findByRole('link', { name: 'Refreshed story' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Cached story' })).not.toBeInTheDocument();
  });

  it('keeps the cached-category request when Redux refresh changes only metadata', async () => {
    const page = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockReturnValue(page.promise);
    const { store } = renderNewsPage({ initialCategories: [] });

    act(() => store.dispatch(fetchCategories.fulfilled(
      categories.map((category) => ({ ...category, count: 10 })),
      'refresh',
    )));

    expect(mockStreamsGet).toHaveBeenCalledOnce();
    await act(async () => {
      page.resolve({ data: [article('cached-story', 'Cached story')] });
      await page.promise;
    });

    expect(await screen.findByRole('link', { name: 'Cached story' })).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenCalledOnce();
  });

  it('hides the pagination spinner after a news request fails', async () => {
    mockStreamsGet.mockRejectedValue(new Error('Network unavailable'));
    const { store } = renderNewsPage();

    await waitFor(() => expect(store.getState().newsError).toHaveProperty('newsError', true));
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });
});
