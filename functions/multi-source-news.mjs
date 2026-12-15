const CACHE_MS = 5 * 60 * 1000;
const MAX_STALE_MS = 24 * 60 * 60 * 1000;
const FEED_TIMEOUT_MS = 8000;
const PAGE_SIZE_MAX = 50;

const FEEDS = [
  { id: 'bbc', url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml' },
  { id: 'al-jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  { id: 'channels-tv', url: 'https://www.channelstv.com/feed/' },
  { id: 'punch', url: 'https://punchng.com/feed/' },
  { id: 'premium-times', url: 'https://www.premiumtimesng.com/feed' },
  { id: 'vanguard', url: 'https://www.vanguardngr.com/feed/' },
];

const CATEGORY_LABELS = {
  news: 'News',
  entertainment: 'Entertainment',
  'culture-lifestyle': 'Culture & Lifestyle',
  technology: 'Technology',
  'business-economy': 'Business & Economy',
  sports: 'Sports',
  'people-society': 'People & Society',
  'world-news': 'World News',
};

function decodeEntities(value) {
  return String(value || '').replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, entity) => {
    const key = entity.toLowerCase();
    if (key === 'amp') return '&';
    if (key === 'lt') return '<';
    if (key === 'gt') return '>';
    if (key === 'quot') return '"';
    if (key === 'apos') return "'";
    if (key === 'nbsp') return ' ';
    const code = key.startsWith('#x')
      ? Number.parseInt(key.slice(2), 16)
      : Number.parseInt(key.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff
      ? String.fromCodePoint(code)
      : match;
  });
}

function plainText(value) {
  return decodeEntities(String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function tagContent(xml, tagNames) {
  for (const tagName of tagNames) {
    const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = xml.match(new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}\\s*>`, 'i'));
    if (match) return match[1];
  }
  return '';
}

function attributeValue(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = tag.match(new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
  return match ? decodeEntities(match[1] || match[2] || '') : '';
}

function secureUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'http:') url.protocol = 'https:';
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function categoryFor(title, tags) {
  const text = `${title} ${tags.join(' ')}`.toLowerCase();
  if (/\b(sports?|football|soccer|basketball|athletics|cricket|tennis)\b/.test(text)) return 'sports';
  if (/\b(technology|tech|artificial intelligence|software|cyber|digital)\b/.test(text)) return 'technology';
  if (/\b(business|economy|economic|market|finance|bank|company|companies|startup)\b/.test(text)) return 'business-economy';
  if (/\b(entertainment|music|artist|album|concert|film|movie|actor|actress|celebrity|television)\b/.test(text)) return 'entertainment';
  if (/\b(culture|lifestyle|fashion|food|relationship|travel|tradition)\b/.test(text)) return 'culture-lifestyle';
  if (/\b(education|health|community|society|school|hospital|people)\b/.test(text)) return 'people-society';
  if (/\b(world|international|global|africa|african|foreign|diplomacy)\b/.test(text)) return 'world-news';
  return 'news';
}

function extractImage(item) {
  const imageTags = item.match(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*>/gi) || [];
  for (const tag of imageTags) {
    const url = secureUrl(attributeValue(tag, 'url'));
    if (url) return url;
  }
  const html = tagContent(item, ['content:encoded', 'description', 'summary']);
  const image = html.match(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  return image ? secureUrl(image[1] || image[2] || image[3]) : '';
}

function extractLink(item) {
  const rawLink = tagContent(item, ['link']).trim();
  if (rawLink) return secureUrl(plainText(rawLink));
  const linkTag = item.match(/<link\b[^>]*>/i);
  return linkTag ? secureUrl(attributeValue(linkTag[0], 'href')) : '';
}

function parseFeed(xml, feed, now) {
  const items = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)\s*>/gi) || [];
  const articles = [];
  for (const item of items) {
    const title = plainText(tagContent(item, ['title']));
    const link = extractLink(item);
    const dateText = plainText(tagContent(item, ['pubDate', 'published', 'updated', 'dc:date']));
    const parsedDate = dateText ? new Date(dateText) : null;
    const date = parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate : null;
    if (!title || !link || !date || date.getTime() > now || now - date.getTime() > 7 * 24 * 60 * 60 * 1000) continue;

    const tags = [...item.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category\s*>/gi)]
      .map((match) => plainText(match[1]))
      .filter(Boolean);
    const categoryKey = categoryFor(title, tags);
    articles.push({
      id: `${feed.id}:${link}`,
      title,
      image: extractImage(item),
      category: CATEGORY_LABELS[categoryKey],
      categoryKey,
      date,
      url: link,
    });
  }
  return articles;
}

async function fetchFeed(feed, fetchImpl, now) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FEED_TIMEOUT_MS);
  try {
    const response = await fetchImpl(feed.url, {
      headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`News feed returned ${response.status}.`);
    return parseFeed((await response.text()).slice(0, 1_000_000), feed, now());
  } finally {
    clearTimeout(timeout);
  }
}

function pagination(total, page, pageSize) {
  const totalPages = Math.ceil(total / pageSize);
  return {
    page,
    pageSize,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

export function createMultiSourceNewsHandler(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const now = options.now || Date.now;
  const cache = options.cache || new Map();
  let pending;

  const loadFeeds = async () => {
    const cached = cache.get('all');
    if (cached && now() - cached.time < CACHE_MS) return cached;
    if (pending) return pending;

    pending = Promise.all(FEEDS.map(async (feed) => {
      try {
        return { articles: await fetchFeed(feed, fetchImpl, now), error: null };
      } catch (error) {
        return { articles: [], error };
      }
    })).then((results) => {
      const articles = results.flatMap((result) => result.articles)
        .sort((a, b) => b.date - a.date);
      if (!articles.length) {
        const stale = cache.get('all');
        if (stale && now() - stale.time < MAX_STALE_MS) {
          return {
            ...stale,
            stale: true,
            warning: 'News sources are temporarily unavailable; showing recent headlines.',
          };
        }
        throw new Error('News sources are temporarily unavailable.');
      }
      const failedCount = results.filter((result) => result.error).length;
      const value = {
        time: now(),
        articles,
        stale: false,
        warning: failedCount ? `${failedCount} news source${failedCount === 1 ? ' is' : 's are'} temporarily unavailable.` : '',
      };
      cache.set('all', value);
      return value;
    }).finally(() => {
      pending = null;
    });
    return pending;
  };

  return async function handleNews(req, res) {
    try {
      if (req.method !== 'GET') {
        res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET for headline requests.' } });
        return;
      }
      const query = req.query || {};
      if (query.action && !['latest', 'top'].includes(query.action)) {
        res.status(400).json({ error: { code: 'INVALID_ACTION', message: 'Only headline feeds are available.' } });
        return;
      }

      const page = Number(query.page || 1);
      const pageSize = Number(query.pageSize || 12);
      if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > PAGE_SIZE_MAX) {
        res.status(400).json({ error: { code: 'INVALID_PAGINATION', message: 'Choose a valid headline page and page size.' } });
        return;
      }

      const category = String(query.category || 'news');
      const cached = await loadFeeds();
      const filtered = ['news', 'top-stories'].includes(category)
        ? cached.articles
        : cached.articles.filter((article) => article.categoryKey === category);
      const start = (page - 1) * pageSize;
      res.json({
        articles: filtered.slice(start, start + pageSize),
        pagination: pagination(filtered.length, page, pageSize),
        cacheState: cached.stale ? 'stale' : 'fresh',
        ...(cached.warning ? { warning: cached.warning } : {}),
      });
    } catch (error) {
      res.status(503).json({
        error: {
          code: 'NEWS_SOURCES_UNAVAILABLE',
          message: error.message || 'News sources are temporarily unavailable.',
        },
      });
    }
  };
}
