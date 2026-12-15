const API_PATH = String(import.meta.env.VITE_NEWS_API_URL || '/api/news').replace(/\/$/, '');
const CACHE_MS = 5 * 60 * 1000;
const MAX_STALE_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;
const CACHE_PREFIX = 'rfm:news5:';
const memoryCache = new Map();
const pending = new Map();

try {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('rfm:news4:')) {
      localStorage.removeItem(key);
    } else if (key.startsWith(CACHE_PREFIX)) {
      try {
        const stored = JSON.parse(localStorage.getItem(key) || 'null');
        if (!Number.isFinite(stored?.time) || Date.now() - stored.time >= MAX_STALE_MS) {
          localStorage.removeItem(key);
        }
      } catch {
        localStorage.removeItem(key);
      }
    }
  }
} catch {
  // Storage may be disabled in this browser.
}

function reviveArticle(article) {
  if (!article || typeof article !== 'object') return article;
  return {
    ...article,
    date: article.date ? new Date(article.date) : null,
    publicationDate: article.publicationDate ? new Date(article.publicationDate) : null,
    updatedDate: article.updatedDate ? new Date(article.updatedDate) : null,
  };
}

function reviveResponse(data) {
  return {
    ...data,
    articles: Array.isArray(data.articles) ? data.articles.map(reviveArticle) : undefined,
    article: reviveArticle(data.article),
  };
}

function readCache(key) {
  let cached = memoryCache.get(key);
  if (!cached) {
    try {
      const stored = JSON.parse(localStorage.getItem(`${CACHE_PREFIX}${key}`) || 'null');
      const hasData = Array.isArray(stored?.value?.articles)
        || stored?.value?.article
        || Array.isArray(stored?.value?.sections)
        || Array.isArray(stored?.value?.tags);
      if (stored && hasData && Number.isFinite(stored.time)) {
        cached = stored;
        memoryCache.set(key, cached);
      } else if (stored) {
        localStorage.removeItem(`${CACHE_PREFIX}${key}`);
      }
    } catch {
      return null;
    }
  }
  if (!cached) return null;
  const age = Date.now() - cached.time;
  if (age < 0 || age >= MAX_STALE_MS) {
    memoryCache.delete(key);
    try { localStorage.removeItem(`${CACHE_PREFIX}${key}`); } catch { /* storage unavailable */ }
    return null;
  }
  return cached;
}

function writeCache(key, value) {
  const cached = { time: Date.now(), value };
  memoryCache.set(key, cached);
  if (memoryCache.size > 80) {
    const oldest = [...memoryCache.entries()].sort((a, b) => a[1].time - b[1].time)[0];
    if (oldest) memoryCache.delete(oldest[0]);
  }
  try { localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(cached)); } catch { /* storage full or unavailable */ }
  return cached;
}

function buildParams(action, options) {
  const params = new URLSearchParams({ action });
  const fields = [
    'category', 'query', 'author', 'section', 'tag', 'fromDate', 'toDate',
    'orderBy', 'page', 'pageSize', 'id',
  ];
  fields.forEach((field) => {
    const value = options[field];
    if (value !== undefined && value !== null && value !== '') params.set(field, String(value));
  });
  return params;
}

function apiError(message, status, code) {
  const error = new Error(message || 'The news request could not be completed.');
  error.status = status;
  error.code = code;
  return error;
}

async function requestNews(action, options = {}) {
  const { force = false, signal, staleWhileRevalidate = false, onUpdate } = options;
  const params = buildParams(action, options);
  const key = params.toString();
  const cached = readCache(key);
  const cacheAge = cached ? Date.now() - cached.time : Infinity;
  if (!force && cached && cacheAge < CACHE_MS) {
    return reviveResponse({ ...cached.value, cacheState: 'fresh' });
  }
  if (!force && cached && staleWhileRevalidate) {
    const stale = reviveResponse({
      ...cached.value,
      cacheState: 'stale',
      warning: cached.value.warning || '',
    });
    requestNews(action, {
      ...options,
      force: true,
      staleWhileRevalidate: false,
      onUpdate: undefined,
    }).then((result) => onUpdate?.(result, null)).catch((error) => onUpdate?.(null, error));
    return stale;
  }
  if (!signal && pending.has(key)) return pending.get(key);

  const request = (async () => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const abortRequest = () => controller.abort();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', abortRequest, { once: true });
    }

    try {
      const response = await fetch(`${API_PATH}?${params.toString()}`, {
        signal: controller.signal,
      });
      let payload;
      try {
        payload = await response.json();
      } catch {
        throw apiError(
          'The news service is unavailable. Restart the development server and try again.',
          response.status,
          'NEWS_SERVICE_UNAVAILABLE'
        );
      }
      if (!response.ok) {
        throw apiError(
          payload?.error?.message,
          response.status,
          payload?.error?.code
        );
      }
      if (!payload || typeof payload !== 'object') {
        throw apiError('The news service returned an invalid response.', response.status, 'INVALID_RESPONSE');
      }

      const saved = { ...payload, cacheState: payload.cacheState || 'fresh' };
      if (saved.cacheState !== 'stale') writeCache(key, saved);
      return reviveResponse(saved);
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error;
      if (cached && error?.code !== 'BREAKING_NEWS_UNSUPPORTED' && Date.now() - cached.time < MAX_STALE_MS) {
        return reviveResponse({
          ...cached.value,
          cacheState: 'stale',
          warning: 'The news provider is temporarily unavailable; showing recently saved stories.',
        });
      }
      throw error;
    } finally {
      window.clearTimeout(timeout);
      signal?.removeEventListener('abort', abortRequest);
    }
  })();

  if (signal) return request;
  const sharedRequest = request.finally(() => pending.delete(key));
  pending.set(key, sharedRequest);
  return sharedRequest;
}

export async function fetchLatestNews(section = 'news', {
  force = false,
  page = 1,
  pageSize = 30,
  signal,
  staleWhileRevalidate = false,
  onUpdate,
} = {}) {
  return requestNews('latest', {
    category: section,
    page,
    pageSize,
    force,
    signal,
    staleWhileRevalidate,
    onUpdate,
  });
}

export function fetchNewsByCategory(category, options = {}) {
  return fetchLatestNews(category, options);
}

export function fetchNewsByPage(page, options = {}) {
  return fetchLatestNews(options.category || 'news', { ...options, page });
}

export async function searchNews({
  query,
  category = 'news',
  author = '',
  section,
  fromDate,
  toDate,
  orderBy = 'relevance',
  page = 1,
  pageSize = 12,
  force = false,
  signal,
} = {}) {
  return requestNews('search', {
    query: String(query || '').trim(),
    category,
    author: String(author || '').trim(),
    section,
    fromDate,
    toDate,
    orderBy,
    page,
    pageSize,
    force,
    signal,
  });
}

export function searchNewsByAuthor(author, options = {}) {
  return searchNews({ ...options, query: '', author });
}

export function fetchNewsByDateRange(fromDate, toDate, options = {}) {
  return searchNews({ ...options, query: options.query || '', fromDate, toDate });
}

export function fetchNewsByTag(tag, options = {}) {
  return requestNews('tag', {
    category: options.category || 'news',
    tag,
    page: options.page || 1,
    pageSize: options.pageSize || 20,
    orderBy: options.orderBy || 'newest',
    force: options.force,
    signal: options.signal,
  });
}

export function fetchFeaturedNews({ pageSize = 3, force = false, signal } = {}) {
  return requestNews('featured', { category: 'news', page: 1, pageSize, force, signal });
}

export function fetchTopStories(options = {}) {
  return requestNews('top', {
    category: 'top-stories',
    page: options.page || 1,
    pageSize: options.pageSize || 12,
    force: options.force,
    signal: options.signal,
  });
}

export function fetchTrendingNews(options = {}) {
  return requestNews('trending', {
    category: options.category || 'news',
    page: options.page || 1,
    pageSize: options.pageSize || 12,
    force: options.force,
    signal: options.signal,
  });
}

export function fetchBreakingNews(options = {}) {
  return requestNews('breaking', { category: 'news', force: options.force, signal: options.signal });
}

export async function fetchArticleDetails(id, { force = false, signal } = {}) {
  return requestNews('article', { id, force, signal });
}

export function fetchRelatedArticles(id, { pageSize = 6, force = false, signal } = {}) {
  return requestNews('related', { id, page: 1, pageSize, force, signal });
}

export function fetchAvailableSections({ query = '', force = false, signal } = {}) {
  return requestNews('sections', { query, force, signal });
}

export function fetchAvailableTags({ query = '', page = 1, pageSize = 20, force = false, signal } = {}) {
  return requestNews('tags', { query, page, pageSize, force, signal });
}

export function articlePath(id) {
  const bytes = new TextEncoder().encode(String(id || ''));
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  const token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `/news/${token}`;
}

export function decodeArticlePath(token) {
  try {
    const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const id = new TextDecoder().decode(bytes);
    return id && id.length <= 250 ? id : null;
  } catch {
    return null;
  }
}

export function formatNewsDate(date) {
  const parsed = date instanceof Date ? date : date ? new Date(date) : null;
  return parsed && Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed)
    : 'Recently';
}
