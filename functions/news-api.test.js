const assert = require('node:assert/strict');
const test = require('node:test');
const { createNewsHandler, dedupeArticles, normalizeGuardianArticle } = require('./news-api');

function providerResponse(response) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ response: { status: 'ok', ...response } }),
  };
}

function mockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(name, value) { this.headers[name] = value; return this; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; return this; },
  };
}

async function call(handler, query = {}, headers = {}) {
  const res = mockResponse();
  await handler({
    method: 'GET',
    query,
    ip: '127.0.0.1',
    headers,
    get(name) { return headers[name.toLowerCase()]; },
  }, res);
  return res;
}

const TEST_NOW = Date.parse('2025-01-15T12:00:00Z');

const story = {
  id: 'music/2025/jan/10/example-story',
  type: 'article',
  sectionId: 'music',
  sectionName: 'Music',
  webPublicationDate: '2025-01-10T12:00:00Z',
  webTitle: 'A real music headline',
  webUrl: 'https://www.theguardian.com/music/2025/jan/10/example-story?CMP=share_btn_url',
  fields: {
    trailText: 'A short story summary.',
    byline: 'Example Reporter',
    thumbnail: 'https://media.guim.co.uk/example.jpg',
  },
  tags: [{ id: 'music/afrobeats', type: 'keyword', webTitle: 'Afrobeats' }],
};

test('normalizes Guardian metadata but withholds unverified full text', () => {
  const article = normalizeGuardianArticle({ ...story, fields: { ...story.fields, body: '<p>Full article text.</p>' } }, {}, true);

  assert.equal(article.title, 'A real music headline');
  assert.equal(article.byline, 'Example Reporter');
  assert.equal(article.canonicalUrl, 'https://www.theguardian.com/music/2025/jan/10/example-story');
  assert.deepEqual(article.body, []);
  assert.equal(article.republicationAllowed, false);
  assert.equal(article.keywords[0], 'Afrobeats');
});

test('includes body blocks only after permission metadata is verified', () => {
  const article = normalizeGuardianArticle(
    { ...story, fields: { ...story.fields, body: '<h2>Context</h2><p>Read <a href="https://example.com/report">the report</a>.</p>' } },
    {
      republicationAllowed: true,
      licenseType: 'rights-managed',
      republicationFormatVerified: true,
      externalLinksRetained: true,
      permissionReference: 'licence-123',
      verifiedBy: 'editor@example.com',
    },
    true
  );

  assert.deepEqual(article.body, [
    { type: 'h', text: 'Context', segments: [{ type: 'text', text: 'Context' }] },
    {
      type: 'p',
      text: 'Read the report .',
      segments: [
        { type: 'text', text: 'Read' },
        { type: 'link', text: 'the report', url: 'https://example.com/report' },
        { type: 'text', text: '.' },
      ],
    },
  ]);
  assert.equal(article.republicationAllowed, true);
});

test('deduplicates equivalent Guardian ids and canonical links', () => {
  const first = normalizeGuardianArticle(story);
  const second = normalizeGuardianArticle({ ...story, webUrl: 'https://www.theguardian.com/music/2025/jan/10/example-story?utm_source=newsletter' });

  assert.equal(dedupeArticles([first, second]).length, 1);
});

test('validates pagination before making an upstream request', async () => {
  let fetchCount = 0;
  const handler = createNewsHandler({
    apiKey: 'server-only-key',
    fetchImpl: async () => { fetchCount += 1; return providerResponse({ results: [] }); },
  });
  const response = await call(handler, { action: 'search', category: 'news', query: 'music', pageSize: '51' });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error.code, 'INVALID_PAGE_SIZE');
  assert.equal(fetchCount, 0);
});

test('rejects invalid calendar dates before making an upstream request', async () => {
  let fetchCount = 0;
  const handler = createNewsHandler({
    apiKey: 'server-only-key',
    fetchImpl: async () => { fetchCount += 1; return providerResponse({ results: [] }); },
  });
  const response = await call(handler, {
    action: 'search',
    category: 'news',
    query: 'music',
    fromDate: '2025-02-31',
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error.code, 'INVALID_DATE_RANGE');
  assert.equal(fetchCount, 0);
});

test('excludes editorially hidden stories from news feeds', async () => {
  const handler = createNewsHandler({
    apiKey: 'server-only-key',
    now: () => TEST_NOW,
    fetchImpl: async () => providerResponse({ total: 1, currentPage: 1, pageSize: 20, pages: 1, results: [story] }),
    getEditorialForIds: async ([articleId]) => [{ articleId, hidden: true }],
  });
  const response = await call(handler, { action: 'latest', category: 'news' });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.articles, []);
});

test('serves normalized live results without exposing the API key', async () => {
  let requestedUrl;
  const handler = createNewsHandler({
    apiKey: 'server-only-key',
    now: () => TEST_NOW,
    fetchImpl: async (url) => {
      requestedUrl = new URL(url);
      return providerResponse({ total: 1, currentPage: 1, pageSize: 20, pages: 1, results: [story] });
    },
  });
  const response = await call(handler, { action: 'latest', category: 'news' });

  assert.equal(response.statusCode, 200);
  assert.equal(requestedUrl.searchParams.get('api-key'), 'server-only-key');
  assert.equal(response.body.articles[0].title, 'A real music headline');
  assert.equal(response.body.articles[0].body.length, 0);
  assert.equal(JSON.stringify(response.body).includes('server-only-key'), false);
  assert.equal(response.body.pagination.total, 1);
});

test('limits current feeds to recent stories and excludes future dates', async () => {
  let requestedUrl;
  const olderStory = {
    ...story,
    id: 'music/2024/dec/30/older-story',
    webPublicationDate: '2024-12-30T12:00:00Z',
    webTitle: 'An older music headline',
    webUrl: 'https://www.theguardian.com/music/2024/dec/30/older-story',
  };
  const futureStory = {
    ...story,
    id: 'music/2025/jan/16/future-story',
    webPublicationDate: '2025-01-16T12:00:00Z',
    webTitle: 'A future music headline',
    webUrl: 'https://www.theguardian.com/music/2025/jan/16/future-story',
  };
  const handler = createNewsHandler({
    apiKey: 'server-only-key',
    now: () => TEST_NOW,
    fetchImpl: async (url) => {
      requestedUrl = new URL(url);
      return providerResponse({
        total: 3,
        currentPage: 1,
        pageSize: 20,
        pages: 1,
        results: [olderStory, story, futureStory],
      });
    },
  });
  const response = await call(handler, { action: 'latest', category: 'news' });
  const searchResponse = await call(handler, { action: 'search', category: 'news', query: 'music' });

  assert.equal(requestedUrl.searchParams.get('from-date'), '2025-01-08');
  assert.equal(requestedUrl.searchParams.get('to-date'), '2025-01-15');
  assert.deepEqual(response.body.articles.map((article) => article.title), ['A real music headline']);
  assert.deepEqual(searchResponse.body.articles.map((article) => article.title), ['A real music headline']);
});

test('allows an explicit historical date range in search', async () => {
  let requestedUrl;
  const olderStory = {
    ...story,
    id: 'music/2024/dec/15/older-story',
    webPublicationDate: '2024-12-15T12:00:00Z',
    webTitle: 'An older music headline',
    webUrl: 'https://www.theguardian.com/music/2024/dec/15/older-story',
  };
  const handler = createNewsHandler({
    apiKey: 'server-only-key',
    now: () => TEST_NOW,
    fetchImpl: async (url) => {
      requestedUrl = new URL(url);
      return providerResponse({
        total: 1,
        currentPage: 1,
        pageSize: 20,
        pages: 1,
        results: [olderStory],
      });
    },
  });
  const response = await call(handler, {
    action: 'search',
    category: 'news',
    query: 'music',
    fromDate: '2024-12-01',
    toDate: '2024-12-31',
  });

  assert.equal(requestedUrl.searchParams.get('from-date'), '2024-12-01');
  assert.equal(requestedUrl.searchParams.get('to-date'), '2024-12-31');
  assert.equal(response.body.articles[0].title, 'An older music headline');
});

test('uses stale cached results only when the provider fails', async () => {
  let now = TEST_NOW;
  let fail = false;
  const handler = createNewsHandler({
    apiKey: 'server-only-key',
    now: () => now,
    fetchImpl: async () => {
      if (fail) return { ok: false, status: 503, json: async () => ({}) };
      return providerResponse({ total: 1, currentPage: 1, pageSize: 20, pages: 1, results: [story] });
    },
  });
  const query = { action: 'latest', category: 'news' };
  const fresh = await call(handler, query);
  now += 5 * 60 * 1000 + 1;
  fail = true;
  const stale = await call(handler, query);

  assert.equal(fresh.body.cacheState, 'fresh');
  assert.equal(stale.statusCode, 200);
  assert.equal(stale.body.cacheState, 'stale');
  assert.match(stale.body.warning, /temporarily unavailable/i);
});

test('requires a valid App Check token when enabled', async () => {
  const handler = createNewsHandler({
    apiKey: 'server-only-key',
    requireAppCheck: true,
    verifyAppCheck: async (token) => token === 'valid-token',
    fetchImpl: async () => providerResponse({ results: [] }),
  });
  const missing = await call(handler, { action: 'latest', category: 'news' });
  const valid = await call(handler, { action: 'latest', category: 'news' }, { 'x-firebase-appcheck': 'valid-token' });

  assert.equal(missing.statusCode, 401);
  assert.equal(missing.body.error.code, 'APP_CHECK_REQUIRED');
  assert.equal(valid.statusCode, 200);
});

test('does not claim breaking-news support without a provider signal', async () => {
  const handler = createNewsHandler({ apiKey: 'server-only-key' });
  const response = await call(handler, { action: 'breaking', category: 'news' });

  assert.equal(response.statusCode, 501);
  assert.equal(response.body.error.code, 'BREAKING_NEWS_UNSUPPORTED');
});
