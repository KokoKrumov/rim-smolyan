import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import streams from '../../../../api/streams';
import exhibitionArticleReducer from '../../../../store/exhibitionArticleSlice';
import ExhibitionsDetailPage from '../ExhibitionsDetailPage';

vi.mock('../../../../api/streams', () => ({ default: { get: vi.fn() } }));
vi.mock('../../NotFound', () => ({
  default: () => <h1>Page not found</h1>,
}));

const mockStreamsGet = vi.mocked(streams.get, { partial: true });

describe('ExhibitionsDetailPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    document.head.innerHTML = '';
  });

  it('shows not found and sets noindex when the exhibition is missing', async () => {
    mockStreamsGet.mockResolvedValue({ data: [] });
    const store = configureStore({
      reducer: { exhibitionArticle: exhibitionArticleReducer },
    });

    render(
      <Provider store={store}>
        <IntlProvider locale="en" messages={{}}>
          <MemoryRouter initialEntries={['/exhibitions/missing-exhibition']}>
            <Routes>
              <Route
                path="/exhibitions/:articleSlug"
                element={<ExhibitionsDetailPage />}
              />
            </Routes>
          </MemoryRouter>
        </IntlProvider>
      </Provider>,
    );

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex',
    );
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://museumsmolyan.eu/exhibitions/missing-exhibition',
    );
  });
});
