import { configureStore } from '@reduxjs/toolkit';
import streams from '../../api/streams';
import itemFromCollectionReducer, { fetchItemFromCollection } from '../itemFromCollectionSlice';

vi.mock('../../api/streams', () => ({ default: { get: vi.fn() } }));
const mockStreamsGet = vi.mocked(streams.get, { partial: true });

const makeStore = () =>
  configureStore({ reducer: { itemFomCollection: itemFromCollectionReducer } });

describe('itemFromCollectionSlice', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('stores the first matching item under data', async () => {
    mockStreamsGet.mockResolvedValue({ data: [{ id: 1, slug: 'vase' }, { id: 2 }] });
    const store = makeStore();

    await store.dispatch(fetchItemFromCollection('vase'));

    expect(mockStreamsGet.mock.calls[0][0]).toMatch(/^\/posts\?slug=vase&/);
    expect(store.getState().itemFomCollection).toEqual({ data: { id: 1, slug: 'vase' }, error: null });
  });

  it('falls back to an empty object when nothing matches', async () => {
    mockStreamsGet.mockResolvedValue({ data: [] });
    const store = makeStore();

    await store.dispatch(fetchItemFromCollection('missing'));

    expect(store.getState().itemFomCollection).toEqual({ data: {}, error: null });
  });

  it('stores the error and clears data when the request fails', async () => {
    mockStreamsGet.mockResolvedValueOnce({ data: [{ id: 1 }] });
    mockStreamsGet.mockRejectedValueOnce(Object.assign(new Error('Not Found'), { response: { status: 404 } }));
    const store = makeStore();

    await store.dispatch(fetchItemFromCollection('vase'));
    await store.dispatch(fetchItemFromCollection('gone'));

    expect(store.getState().itemFomCollection).toEqual({
      data: {},
      error: { message: 'Not Found', status: 404 },
    });
  });

  it('clears a previous error after a successful fetch', async () => {
    mockStreamsGet.mockRejectedValueOnce(new Error('Network Error'));
    mockStreamsGet.mockResolvedValueOnce({ data: [{ id: 1 }] });
    const store = makeStore();

    await store.dispatch(fetchItemFromCollection('vase'));
    expect(store.getState().itemFomCollection.error).toEqual({ message: 'Network Error', status: undefined });

    await store.dispatch(fetchItemFromCollection('vase'));
    expect(store.getState().itemFomCollection.error).toBeNull();
  });

  it('handles an aborted request without allowing its late response to replace the error', async () => {
    const { promise: response, resolve: resolveRequest } = Promise.withResolvers<{ data: unknown }>();
    mockStreamsGet.mockResolvedValueOnce({ data: [{ id: 1 }] });
    mockStreamsGet.mockReturnValueOnce(response);
    const store = makeStore();
    await store.dispatch(fetchItemFromCollection('vase'));

    const request = store.dispatch(fetchItemFromCollection('slow'));
    expect(store.getState().itemFomCollection.data).toEqual({ id: 1 });
    request.abort('Cancelled by user');
    const action = await request;

    expect(fetchItemFromCollection.rejected.match(action)).toBe(true);
    expect(action.meta).toHaveProperty('aborted', true);
    const expectedState = {
      data: {},
      error: { message: 'Cancelled by user', status: null },
    };
    expect(store.getState().itemFomCollection).toEqual(expectedState);

    resolveRequest({ data: [{ id: 2 }] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(store.getState().itemFomCollection).toEqual(expectedState);
  });

  it('uses a default message when a rejected action has no error details', () => {
    const state = itemFromCollectionReducer(
      { data: { id: 1 }, error: null },
      { type: fetchItemFromCollection.rejected.type }
    );

    expect(state).toEqual({ data: {}, error: { message: 'Request failed', status: null } });
  });
});
