import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import Spinner from 'react-bootstrap/Spinner';
import streams from '../../../../api/streams';
import collectionsReducer, { setByType } from '../../../../store/collectionsSlice';
import itemReducer from '../../../../store/itemFromCollectionSlice';
import messages from '../../../../translations/en.json';
import CollectionsDetailItem from '../CollectionsDetailItem';
import NavigationEffects from '../../../NavigationEffects';

vi.mock('../../../../api/streams', () => ({ default: { get: vi.fn() } }));
const mockStreamsGet = vi.mocked(streams.get, { partial: true });
vi.mock('react-bootstrap/Spinner', () => ({
  default: vi.fn(() => <div role="status" />),
}));
vi.mock('../../NotFound', () => ({
  default: () => <h1>Page not found</h1>,
}));
vi.mock('yet-another-react-lightbox', () => ({
  default: ({ open, close, slides }: {
    open: boolean;
    close: () => void;
    slides: { src: string }[];
  }) => open ? (
    <div role="dialog" aria-label="Image preview">
      <img alt="Enlarged item" src={slides[0].src} />
      <button onClick={close}>Close preview</button>
    </div>
  ) : null,
}));

const noImage = '/images/no-image.png';
const makeMedia = (name: string) => ({
  source_url: `https://example.test/${name}.jpg`,
  media_details: {
    width: 1200,
    height: 800,
    sizes: {
      medium: { source_url: `https://example.test/${name}-300.jpg`, width: 300, height: 200 },
      medium_large: { source_url: `https://example.test/${name}-768.jpg`, width: 768, height: 512 },
      thumbnail: { source_url: `https://example.test/${name}-square.jpg`, width: 150, height: 150 },
    },
  },
});
const media = makeMedia('vase');
const vase = {
  id: 2,
  slug: 'vase',
  title: { rendered: 'Ancient vase' },
  content: { rendered: '<strong>Rare artifact</strong>' },
  collection_item_material: 'Clay',
  collection_item_size: '20 cm',
  collection_item_dating: 'First century',
  collection_item_location: 'Smolyan',
  collection_item_inventory_number: 'A-42',
  _embedded: { 'wp:featuredmedia': [media] },
};
const previous = {
  ...vase,
  id: 1,
  slug: 'plate',
  title: { rendered: 'Ceramic plate' },
  _embedded: {},
};
const next = {
  ...vase,
  id: 3,
  slug: 'chalice',
  title: { rendered: 'Silver chalice' },
  _embedded: { 'wp:featuredmedia': [makeMedia('chalice')] },
};
const responsiveSources = 'https://example.test/vase-300.jpg 300w, https://example.test/vase-768.jpg 768w, https://example.test/vase.jpg 1200w';

function KeyedDetail() {
  const { pathname } = useLocation();
  return <CollectionsDetailItem key={pathname} />;
}

function requireElement<T extends Element>(element: T | null): T {
  if (!element) throw new Error('Expected element was not found');
  return element;
}

function renderDetail({
  desktop = true,
  collection = [],
  collectionCategoryId = collection.length ? 42 : null,
  includeNavigationEffects = false,
  path = '/main-collections/detail/ethnography/vase',
}: {
  desktop?: boolean;
  collection?: (typeof vase | typeof previous)[];
  collectionCategoryId?: number | null;
  includeNavigationEffects?: boolean;
  path?: string;
} = {}) {
  window.history.replaceState(null, '', path);
  const media = {
    matches: desktop,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('matchMedia', vi.fn(() => media));
  const store = configureStore({
    reducer: { collections: collectionsReducer, itemFomCollection: itemReducer },
  });
  store.dispatch(setByType({ data: collection, categoryId: collectionCategoryId }));
  const result = render(
    <Provider store={store}>
      <IntlProvider locale="en" messages={messages}>
        <BrowserRouter>
          {includeNavigationEffects && <NavigationEffects />}
          <Link to="/main-collections/detail/ethnography/chalice" state={{ scrollToImage: true }}>Next item</Link>
          <Link to="/main-collections/detail/ethnography/plate">Other item</Link>
          <Routes>
            <Route path="/:host/detail/:type/:item" element={<KeyedDetail />} />
          </Routes>
        </BrowserRouter>
      </IntlProvider>
    </Provider>
  );
  return { ...result, media, store };
}

describe('CollectionsDetailItem', () => {
  beforeEach(() => {
    sessionStorage.clear();
    document.head.innerHTML = '';
    vi.resetAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('loads the item, renders its details and opens and closes its image', async () => {
    const { promise: request, resolve: resolveRequest } = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockReturnValue(request);
    const user = userEvent.setup();
    renderDetail();

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringContaining('/posts?slug=vase'));
    await act(async () => {
      resolveRequest({ data: [vase] });
      await request;
    });

    expect(await screen.findByRole('heading', { name: 'Ancient vase' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute(
      'href',
      '/main-collections/intro/ethnography#gallery'
    );
    expect(screen.getByText('Clay')).toBeInTheDocument();
    expect(screen.getByText('20 cm')).toBeInTheDocument();
    expect(screen.getByText('First century')).toBeInTheDocument();
    expect(screen.getByText('Smolyan')).toBeInTheDocument();
    expect(screen.getByText('A-42')).toBeInTheDocument();
    expect(screen.getByText('Rare artifact', { selector: 'strong' })).toBeInTheDocument();

    const image = screen.getByRole('img', { name: 'Ancient vase' });
    expect(image).toHaveAttribute('src', 'https://example.test/vase.jpg');
    await user.click(requireElement(image.closest('.collections-item__img__wrap')));
    const preview = screen.getByRole('dialog', { name: 'Image preview' });
    expect(within(preview).getByAltText('Enlarged item')).toHaveAttribute('src', 'https://example.test/vase.jpg');
    await user.click(within(preview).getByRole('button', { name: 'Close preview' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('uses the fallback image for both the item and its lightbox', async () => {
    mockStreamsGet.mockResolvedValue({ data: [{ ...vase, _embedded: {} }] });
    const user = userEvent.setup();
    renderDetail();

    const image = await screen.findByRole('img', { name: 'Ancient vase' });
    expect(image).toHaveAttribute('src', noImage);
    expect(image).not.toHaveAttribute('srcset');
    await user.click(requireElement(image.closest('.collections-item__img__wrap')));
    expect(screen.getByAltText('Enlarged item')).toHaveAttribute('src', noImage);
  });

  it('shows not found and sets noindex when the collection item is missing', async () => {
    mockStreamsGet.mockResolvedValue({ data: [] });
    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex',
    );
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://museumsmolyan.eu/main-collections/detail/ethnography/vase',
    );
  });

  it.each([true, false])('uses responsive item images with the full-sized lightbox (desktop: %s)', async (desktop) => {
    mockStreamsGet.mockResolvedValue({ data: [vase] });
    const user = userEvent.setup();
    renderDetail({ desktop });

    const image = await screen.findByRole('img', { name: 'Ancient vase' });
    expect(image).toHaveAttribute('srcset', responsiveSources);
    expect(image.getAttribute('sizes')).toContain('(min-width: 1200px) 590px');
    await user.click(requireElement(image.closest('.collections-item__img__wrap')));
    expect(screen.getByAltText('Enlarged item')).toHaveAttribute('src', media.source_url);
  });

  it('uses an existing collection for desktop arrow navigation without fetching it again', async () => {
    sessionStorage.setItem('categories', JSON.stringify([{ id: 42, slug: 'ethnography' }]));
    mockStreamsGet.mockResolvedValue({ data: [vase] });
    const user = userEvent.setup();
    const { container } = renderDetail({ collection: [previous, vase, next] });

    await screen.findByRole('heading', { name: 'Ancient vase' });
    await waitFor(() => {
      expect(container.querySelector('.collection-items-arrow-navigation .left-arrow')).toHaveAttribute(
        'href',
        '/main-collections/detail/ethnography/plate'
      );
      expect(container.querySelector('.collection-items-arrow-navigation .right-arrow')).toHaveAttribute(
        'href',
        '/main-collections/detail/ethnography/chalice'
      );
    });
    const previousLink = requireElement(container.querySelector('.collection-items-arrow-navigation .left-arrow'));

    await user.hover(previousLink);
    expect(screen.getByRole('heading', { name: 'Ceramic plate' })).toBeInTheDocument();
    expect(screen.getByText('1/3')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ceramic plate' })).toHaveAttribute('src', noImage);
    await user.hover(requireElement(container.querySelector('.collection-items-arrow-navigation .right-arrow')));
    const nextImage = screen.getByRole('img', { name: 'Silver chalice' });
    expect(nextImage).toHaveAttribute('sizes', '110px');
    expect(nextImage.getAttribute('srcset')).toContain('https://example.test/chalice-300.jpg 300w');
    expect(nextImage.getAttribute('srcset')).not.toContain('chalice-square.jpg');
    expect(mockStreamsGet).toHaveBeenCalledTimes(1);
  });

  it('refetches arrow-navigation items when Redux holds a different collection', async () => {
    sessionStorage.setItem('categories', JSON.stringify([{ id: 42, slug: 'ethnography' }]));
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) return Promise.resolve({ data: [vase] });
      if (url.startsWith('/posts?categories=42')) return Promise.resolve({ data: [previous, vase, next] });
      throw new Error(`Unexpected request: ${url}`);
    });
    const { store } = renderDetail({
      collection: [{ ...previous, slug: 'another-collection-item' }],
      collectionCategoryId: 99,
    });

    expect(await screen.findByRole('heading', { name: 'Ancient vase' })).toBeInTheDocument();
    await waitFor(() => {
      expect(store.getState().collections.byTypeCategoryId).toBe(42);
      expect(store.getState().collections.byType).toEqual([previous, vase, next]);
    });
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringContaining('/posts?categories=42'));
  });

  it('fetches the collection from cached categories for mobile navigation', async () => {
    sessionStorage.setItem('categories', JSON.stringify([{ id: 42, slug: 'ethnography' }]));
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) return Promise.resolve({ data: [vase] });
      if (url.startsWith('/posts?categories=42')) return Promise.resolve({ data: [previous, vase, next] });
      throw new Error(`Unexpected request: ${url}`);
    });
    const { container } = renderDetail({ desktop: false });

    expect(await screen.findByRole('heading', { name: 'Ancient vase' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Ceramic plate/ })).toHaveAttribute(
      'href',
      '/main-collections/detail/ethnography/plate'
    );
    expect(screen.getByRole('link', { name: /Silver chalice/ })).toHaveAttribute(
      'href',
      '/main-collections/detail/ethnography/chalice'
    );
    expect(container.querySelector('.collection-items-arrow-navigation')).not.toBeInTheDocument();
    expect(container.querySelector('.collection-items-arrow-navigation_bottom')).toBeInTheDocument();
    const nextImage = screen.getByRole('img', { name: 'Silver chalice' });
    expect(nextImage).toHaveAttribute('sizes', '110px');
    expect(nextImage.getAttribute('srcset')).toContain('https://example.test/chalice-300.jpg 300w');
    expect(nextImage.getAttribute('srcset')).not.toContain('chalice-square.jpg');
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringContaining('/posts?categories=42'));
  });

  it('reports invalid cached categories while still loading the requested item', async () => {
    sessionStorage.setItem('categories', 'invalid JSON');
    mockStreamsGet.mockResolvedValue({ data: [vase] });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Ancient vase' })).toBeInTheDocument();
    expect(error).toHaveBeenCalledWith('Error parsing categories:', expect.any(SyntaxError));
    expect(mockStreamsGet).toHaveBeenCalledTimes(1);
  });

  it('loads the newly selected item when the route changes', async () => {
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) return Promise.resolve({ data: [vase] });
      if (url.startsWith('/posts?slug=chalice')) return Promise.resolve({ data: [next] });
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Ancient vase' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Next item' }));

    expect(await screen.findByRole('heading', { name: 'Silver chalice' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Silver chalice' })).toHaveAttribute(
      'src',
      'https://example.test/chalice.jpg'
    );
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringContaining('/posts?slug=chalice'));
  });

  it('shows a spinner instead of the previous item when another item is opened without arrow navigation', async () => {
    const { promise: request, resolve: resolveRequest } = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) return Promise.resolve({ data: [vase] });
      if (url.startsWith('/posts?slug=plate')) return request;
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    renderDetail();
    await screen.findByRole('heading', { name: 'Ancient vase' });

    await user.click(screen.getByRole('link', { name: 'Other item' }));

    expect(window.location.pathname).toBe('/main-collections/detail/ethnography/plate');
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ancient vase' })).not.toBeInTheDocument();

    await act(async () => {
      resolveRequest({ data: [previous] });
      await request;
    });
    expect(await screen.findByRole('heading', { name: 'Ceramic plate' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps showing the requested item when an earlier request finishes after it', async () => {
    const { promise: earlierRequest, resolve: resolveEarlierRequest } =
      Promise.withResolvers<{ data: unknown }>();
    const { promise: nextRequest, resolve: resolveNextRequest } =
      Promise.withResolvers<{ data: unknown }>();
    let vaseRequests = 0;
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) {
        vaseRequests += 1;
        return vaseRequests === 1 ? earlierRequest : nextRequest;
      }
      if (url.startsWith('/posts?slug=plate')) return Promise.resolve({ data: [previous] });
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    const { container, store } = renderDetail({ collection: [vase, previous, next] });

    await user.click(screen.getByRole('link', { name: 'Other item' }));
    expect(await screen.findByRole('heading', { name: 'Ceramic plate' })).toBeInTheDocument();

    await act(async () => {
      resolveEarlierRequest({ data: [vase] });
      await earlierRequest;
    });
    await waitFor(() => expect(store.getState().itemFomCollection.data).toHaveProperty('slug', 'vase'));

    expect(window.location.pathname).toBe('/main-collections/detail/ethnography/plate');
    expect(screen.getByRole('heading', { name: 'Ceramic plate' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ancient vase' })).not.toBeInTheDocument();

    await user.click(requireElement(container.querySelector('.collection-items-arrow-navigation .left-arrow')));
    expect(screen.getByRole('heading', { name: 'Ceramic plate' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ancient vase' })).not.toBeInTheDocument();

    await act(async () => {
      resolveNextRequest({ data: [vase] });
      await nextRequest;
    });
    expect(await screen.findByRole('heading', { name: 'Ancient vase' })).toBeInTheDocument();
  });

  it('does not keep another item on screen when history returns to an arrow-navigated item', async () => {
    const { promise: request, resolve: resolveRequest } = Promise.withResolvers<{ data: unknown }>();
    let chaliceRequests = 0;
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) return Promise.resolve({ data: [vase] });
      if (url.startsWith('/posts?slug=plate')) return Promise.resolve({ data: [previous] });
      if (url.startsWith('/posts?slug=chalice')) {
        chaliceRequests += 1;
        return chaliceRequests === 1 ? Promise.resolve({ data: [next] }) : request;
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    const { container } = renderDetail({ collection: [previous, vase, next] });
    await screen.findByRole('heading', { name: 'Ancient vase', level: 2 });
    await waitFor(() => {
      expect(container.querySelector('.collection-items-arrow-navigation .right-arrow')).toHaveAttribute(
        'href',
        '/main-collections/detail/ethnography/chalice'
      );
    });

    await user.click(requireElement(container.querySelector('.collection-items-arrow-navigation .right-arrow')));
    await screen.findByRole('heading', { name: 'Silver chalice', level: 2 });
    await user.click(screen.getByRole('link', { name: 'Other item' }));
    await screen.findByRole('heading', { name: 'Ceramic plate', level: 2 });

    act(() => window.history.back());
    await waitFor(() => {
      expect(window.location.pathname).toBe('/main-collections/detail/ethnography/chalice');
      expect(screen.getByRole('status')).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { name: 'Ceramic plate', level: 2 })).not.toBeInTheDocument();

    await act(async () => {
      resolveRequest({ data: [next] });
      await request;
    });
    expect(await screen.findByRole('heading', { name: 'Silver chalice', level: 2 })).toBeInTheDocument();
  });

  it('keeps the mobile image scroll pending until the requested item is rendered', async () => {
    const { promise: request, resolve: resolveRequest } = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) return Promise.resolve({ data: [vase] });
      if (url.startsWith('/posts?slug=chalice')) return request;
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    const { container } = renderDetail({
      desktop: false,
      collection: [previous, vase, next],
      includeNavigationEffects: true,
    });
    await screen.findByRole('heading', { name: 'Ancient vase' });
    const nextLink = await screen.findByRole('link', { name: /Silver chalice/ });
    const scrollIntoView = vi.mocked(Element.prototype.scrollIntoView);
    scrollIntoView.mockClear();
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    await user.click(nextLink);
    expect(screen.getByRole('heading', { name: 'Ancient vase', level: 2 })).toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();

    await act(async () => {
      resolveRequest({ data: [next] });
      await request;
    });
    expect(await screen.findByRole('heading', { name: 'Silver chalice' })).toBeInTheDocument();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
    expect(scrollIntoView.mock.contexts[0]).toBe(
      container.querySelector('.collections-item__img__wrap')
    );
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls the mobile image when the requested item slug is percent-encoded', async () => {
    const encodedVase = {
      ...next,
      slug: '%d0%b2%d0%b0%d0%b7%d0%b0',
      title: { rendered: 'Bulgarian vase' },
    };
    const { promise: request, resolve: resolveRequest } = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) return Promise.resolve({ data: [vase] });
      if (url.startsWith('/posts?slug=ваза')) return request;
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    const { container } = renderDetail({
      desktop: false,
      collection: [previous, vase, encodedVase],
      includeNavigationEffects: true,
    });
    await screen.findByRole('heading', { name: 'Ancient vase' });
    const nextLink = await screen.findByRole('link', { name: /Bulgarian vase/ });
    const scrollIntoView = vi.mocked(Element.prototype.scrollIntoView);
    scrollIntoView.mockClear();
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    await user.click(nextLink);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();

    await act(async () => {
      resolveRequest({ data: [encodedVase] });
      await request;
    });
    expect(await screen.findByRole('heading', { name: 'Bulgarian vase' })).toBeInTheDocument();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
    expect(scrollIntoView.mock.contexts[0]).toBe(
      container.querySelector('.collections-item__img__wrap')
    );
    expect(mockStreamsGet).toHaveBeenCalledWith(expect.stringContaining('/posts?slug=ваза'));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it.each([
    ['virtual-collections', true],
    ['virtual-collections', false],
    ['main-collections', true],
    ['main-collections', false],
  ] as const)('does not flash a spinner during %s arrow navigation (desktop: %s)', async (host, desktop) => {
    const { promise: request, resolve: resolveRequest } = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) return Promise.resolve({ data: [vase] });
      if (url.startsWith('/posts?slug=chalice')) return request;
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    const { container } = renderDetail({
      desktop,
      collection: [previous, vase, next],
      path: `/${host}/detail/ethnography/vase`,
    });
    await screen.findByRole('heading', { name: 'Ancient vase' });
    await waitFor(() => {
      expect(desktop
        ? container.querySelector('.collection-items-arrow-navigation .right-arrow')
        : screen.getByRole('link', { name: /Silver chalice/ })
      ).toHaveAttribute('href', `/${host}/detail/ethnography/chalice`);
    });
    vi.mocked(Spinner).mockClear();

    await user.click(desktop
      ? requireElement(container.querySelector('.collection-items-arrow-navigation .right-arrow'))
      : screen.getByRole('link', { name: /Silver chalice/ }));

    expect(window.location.pathname).toBe(`/${host}/detail/ethnography/chalice`);
    expect(Spinner).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ancient vase', level: 2 })).toBeInTheDocument();

    await act(async () => {
      resolveRequest({ data: [next] });
      await request;
    });
    expect(await screen.findByRole('heading', { name: 'Silver chalice' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Silver chalice' })).toHaveAttribute(
      'src',
      'https://example.test/chalice.jpg'
    );
  });

  it.each([true, false])('navigates between items with the keyboard arrows (desktop: %s)', async (desktop) => {
    const { promise: request, resolve: resolveRequest } = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockImplementation((url) => {
      if (url.startsWith('/posts?slug=vase')) return Promise.resolve({ data: [vase] });
      if (url.startsWith('/posts?slug=chalice')) return request;
      if (url.startsWith('/posts?slug=plate')) return Promise.resolve({ data: [previous] });
      throw new Error(`Unexpected request: ${url}`);
    });
    const user = userEvent.setup();
    const { container } = renderDetail({ desktop, collection: [previous, vase, next] });
    await screen.findByRole('heading', { name: 'Ancient vase', level: 2 });
    await waitFor(() => {
      expect(container.querySelector(desktop
        ? '.collection-items-arrow-navigation'
        : '.collection-items-arrow-navigation_bottom')).toBeInTheDocument();
    });

    await user.keyboard('{ArrowRight}');
    expect(window.location.pathname).toBe('/main-collections/detail/ethnography/chalice');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ancient vase', level: 2 })).toBeInTheDocument();
    await act(async () => {
      resolveRequest({ data: [next] });
      await request;
    });
    await screen.findByRole('heading', { name: 'Silver chalice', level: 2 });

    await user.keyboard('{ArrowLeft}');
    expect(window.location.pathname).toBe('/main-collections/detail/ethnography/vase');
    expect(await screen.findByRole('heading', { name: 'Ancient vase', level: 2 })).toBeInTheDocument();
  });

  it('ignores the keyboard arrows while the lightbox is open or with modifier keys', async () => {
    mockStreamsGet.mockResolvedValue({ data: [vase] });
    const user = userEvent.setup();
    const { container } = renderDetail({ collection: [previous, vase, next] });
    await screen.findByRole('heading', { name: 'Ancient vase', level: 2 });
    await waitFor(() => {
      expect(container.querySelector('.collection-items-arrow-navigation .right-arrow')).toBeInTheDocument();
    });

    await user.keyboard('{Alt>}{ArrowLeft}{/Alt}{Shift>}{ArrowRight}{/Shift}');
    expect(window.location.pathname).toBe('/main-collections/detail/ethnography/vase');

    const image = screen.getByRole('img', { name: 'Ancient vase' });
    await user.click(requireElement(image.closest('.collections-item__img__wrap')));
    await user.keyboard('{ArrowRight}');
    expect(window.location.pathname).toBe('/main-collections/detail/ethnography/vase');
  });
});
