import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import streams from '../api/streams';

// Internal thunk that accepts a single object arg (RTK requirement)
const _fetchNews = createAsyncThunk(
  'news/fetchNews',
  /** @param {{ id: number | string, page?: number, number?: number }} params */
  async ({ id, page = 1, number = 100 }, { fulfillWithValue }) => {
    const response = await streams.get(
      `/posts?categories=${id}&_fields=id,date_gmt,slug,title,excerpt,event_date,event_place,_links,_embedded&_embed&page=${page}&per_page=${number}`
    );
    // WordPress reports the page count in X-WP-TotalPages; null when the header is absent.
    const header = response.headers?.['x-wp-totalpages'];
    const totalPages = header == null || header === '' ? NaN : Number(header);
    return fulfillWithValue(response.data, {
      totalPages: Number.isFinite(totalPages) ? totalPages : null,
    });
  }
);

// Backward-compatible wrapper preserving original (id, page, number) signature
export const fetchNews = (id, page = 1, number = 100) => _fetchNews({ id, page, number });
// Expose thunk action creators for cross-slice extraReducers
fetchNews.pending = _fetchNews.pending;
fetchNews.fulfilled = _fetchNews.fulfilled;
fetchNews.rejected = _fetchNews.rejected;

const newsSlice = createSlice({
  name: 'news',
  initialState: {},
  reducers: {
    resetFetchNews: () => ({}),
  },
  extraReducers: (builder) => {
    builder.addCase(_fetchNews.fulfilled, (state, action) => {
      return { ...Object.values(action.payload) };
    });
  },
});

export const { resetFetchNews } = newsSlice.actions;
export default newsSlice.reducer;
