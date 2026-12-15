import assert from 'node:assert/strict';
import test from 'node:test';

const now = Date.now();
const feedDate = new Date(now - 60_000).toUTCString();
const originalFetch = globalThis.fetch;

globalThis.fetch = async () => new Response(`
  <rss><channel><item>
    <title>A current music headline</title>
    <link>https://news.example/current-music-headline</link>
    <pubDate>${feedDate}</pubDate>
  </item></channel></rss>
`, { headers: { 'Content-Type': 'application/rss+xml' } });

const { default: handler } = await import('./news.js');
globalThis.fetch = originalFetch;

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('serves current headlines through the Vercel API handler', async () => {
  const response = createResponse();
  await handler({
    method: 'GET',
    query: { action: 'latest', category: 'news', pageSize: '3' },
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.articles.length, 3);
  assert.equal(response.body.articles[0].title, 'A current music headline');
});

test('rejects non-GET requests through the Vercel API handler', async () => {
  const response = createResponse();
  await handler({ method: 'POST', query: {} }, response);

  assert.equal(response.statusCode, 405);
  assert.equal(response.body.error.code, 'METHOD_NOT_ALLOWED');
});
