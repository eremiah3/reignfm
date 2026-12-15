import assert from 'node:assert/strict';
import test from 'node:test';
import { createNewsWorker } from './news-api.js';

const TEST_NOW = Date.parse('2025-01-15T12:00:00Z');

function rssResponse(host, category = 'World News') {
  const date = new Date(TEST_NOW - 60_000).toUTCString();
  const slug = host.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  return new Response(`
    <rss><channel><item>
      <title>${host} shares a current headline</title>
      <link>https://news.example/${slug}</link>
      <category>${category}</category>
      <pubDate>${date}</pubDate>
      <enclosure url="https://images.example/${slug}.jpg" type="image/jpeg" />
    </item></channel></rss>
  `, { headers: { 'Content-Type': 'application/rss+xml' } });
}

test('combines current headlines and images from multiple publishers', async () => {
  const requestedSources = [];
  const worker = createNewsWorker({
    now: () => TEST_NOW,
    fetchImpl: async (url) => {
      requestedSources.push(new URL(url).hostname);
      return rssResponse(new URL(url).hostname);
    },
  });
  const response = await worker.fetch(new Request(
    'https://reignfm-news-api.test/api/news?action=latest&category=news&pageSize=12',
    { headers: { Origin: 'https://reignfm.web.app' } }
  ), { ALLOWED_ORIGINS: 'https://reignfm.web.app' });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://reignfm.web.app');
  assert.equal(requestedSources.length, 6);
  assert.equal(body.articles.length, 6);
  assert.equal(body.articles[0].title.includes('current headline'), true);
  assert.equal(body.articles[0].category, 'World News');
  assert.match(body.articles[0].image, /^https:\/\/images\.example\//);
  assert.equal('summary' in body.articles[0], false);
  assert.equal('byline' in body.articles[0], false);
});

test('filters headlines by category', async () => {
  const worker = createNewsWorker({
    now: () => TEST_NOW,
    fetchImpl: async (url) => rssResponse(new URL(url).hostname, 'Sports'),
  });
  const response = await worker.fetch(new Request(
    'https://reignfm-news-api.test/api/news?action=latest&category=sports',
  ));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.articles.length, 6);
  assert.equal(body.articles[0].category, 'Sports');
  assert.equal(body.articles[0].categoryKey, 'sports');
});

test('does not serve article-reader requests', async () => {
  let fetchCount = 0;
  const worker = createNewsWorker({
    fetchImpl: async () => {
      fetchCount += 1;
      return rssResponse('example.com');
    },
  });
  const response = await worker.fetch(new Request(
    'https://reignfm-news-api.test/api/news?action=article&id=example',
  ));
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'INVALID_ACTION');
  assert.equal(fetchCount, 0);
});

test('rejects unapproved browser origins before fetching sources', async () => {
  let fetchCount = 0;
  const worker = createNewsWorker({
    fetchImpl: async () => {
      fetchCount += 1;
      return rssResponse('example.com');
    },
  });
  const response = await worker.fetch(new Request(
    'https://reignfm-news-api.test/api/news?action=latest',
    { headers: { Origin: 'https://unapproved.example' } }
  ), { ALLOWED_ORIGINS: 'https://reignfm.web.app' });

  assert.equal(response.status, 403);
  assert.equal(fetchCount, 0);
});

test('handles browser preflight requests', async () => {
  const worker = createNewsWorker();
  const response = await worker.fetch(new Request(
    'https://reignfm-news-api.test/api/news',
    { method: 'OPTIONS', headers: { Origin: 'https://reignfm.web.app' } }
  ), { ALLOWED_ORIGINS: 'https://reignfm.web.app' });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Methods'), 'GET, OPTIONS');
});
