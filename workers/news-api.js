import { createMultiSourceNewsHandler } from '../functions/multi-source-news.mjs';

export function createNewsWorker(options = {}) {
  const cache = options.cache || new Map();
  const handler = createMultiSourceNewsHandler({
    cache,
    fetchImpl: options.fetchImpl || globalThis.fetch,
    now: options.now,
  });

  return {
    async fetch(request, env = {}) {
      const requestUrl = new URL(request.url);
      const origin = request.headers.get('Origin');
      const allowedOrigins = String(env.ALLOWED_ORIGINS || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      const corsAllowed = !origin || allowedOrigins.includes(origin);
      const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Referrer-Policy': 'no-referrer',
        'Vary': 'Origin',
        'X-Content-Type-Options': 'nosniff',
      });

      if (origin && corsAllowed) headers.set('Access-Control-Allow-Origin', origin);
      if (!corsAllowed) {
        return new Response(JSON.stringify({ error: { code: 'ORIGIN_NOT_ALLOWED', message: 'This origin is not allowed.' } }), {
          status: 403,
          headers,
        });
      }

      if (request.method === 'OPTIONS') {
        headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
        headers.set('Access-Control-Allow-Headers', 'Content-Type');
        headers.set('Access-Control-Max-Age', '86400');
        return new Response(null, { status: 204, headers });
      }

      if (requestUrl.pathname !== '/api/news') {
        return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'The requested endpoint was not found.' } }), {
          status: 404,
          headers,
        });
      }

      const result = { statusCode: 200, headers: {}, body: null };
      result.set = (name, value) => { result.headers[name] = value; return result; };
      result.status = (value) => { result.statusCode = value; return result; };
      result.json = (value) => { result.body = value; return result; };
      const requestHeaders = Object.fromEntries(request.headers.entries());
      await handler({
        method: request.method,
        query: Object.fromEntries(requestUrl.searchParams.entries()),
        ip: request.headers.get('CF-Connecting-IP') || 'unknown',
        headers: requestHeaders,
        get(name) { return request.headers.get(name); },
      }, result);

      for (const [name, value] of Object.entries(result.headers)) headers.set(name, value);
      headers.set('Content-Type', 'application/json; charset=utf-8');
      headers.set('Vary', 'Origin');
      if (origin) headers.set('Access-Control-Allow-Origin', origin);

      return new Response(JSON.stringify(result.body), {
        status: result.statusCode,
        headers,
      });
    },
  };
}

export default createNewsWorker();