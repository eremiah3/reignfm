const API_ORIGIN = 'https://content.guardianapis.com';
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_STALE_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12000;
const MAX_CACHE_ENTRIES = 200;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMIT = 90;
const CURRENT_STORY_WINDOW_DAYS = 7;

const CATEGORIES = {
  'top-stories': {
    q: '(Nigeria OR Lagos OR Africa OR Afrobeats) AND (news OR politics OR world OR culture)',
    section: 'news|world|africa',
  },
  news: {
    q: '(Nigeria OR Lagos OR Afrobeats OR "African music" OR "Nigerian music") AND (music OR culture OR artist OR festival OR entertainment)',
    section: 'music|culture|world',
  },
  entertainment: {
    q: 'Afrobeats OR "Nigerian music" OR "African music" OR Burna Boy OR Wizkid OR Davido OR Tems OR Rema OR Asake',
    section: 'music|culture|film|tv-and-radio',
  },
  'culture-lifestyle': {
    q: 'African culture OR fashion OR food OR relationships OR traditions OR lifestyle OR heritage',
    section: 'culture|lifestyle|fashion|food|travel',
  },
  technology: {
    q: 'Africa technology OR Nigeria technology OR AI OR gadgets OR startups OR social media OR apps',
    section: 'technology',
  },
  'business-economy': {
    q: 'Nigeria business OR Africa business OR economy OR entrepreneurship OR markets OR finance OR jobs',
    section: 'business|money',
  },
  sports: {
    q: 'Nigeria sports OR Africa sports OR football OR basketball OR athletics OR Super Eagles',
    section: 'sport',
  },
  'people-society': {
    q: 'Nigeria education OR Africa community OR human interest OR social issues OR public health OR people',
    section: 'society|education|health',
  },
  'world-news': {
    q: 'international politics OR diplomacy OR global affairs OR world events',
    section: 'world|news',
  },
};

const SECTION_IDS = new Set([
  'africa', 'artanddesign', 'business', 'culture', 'education', 'environment',
  'fashion', 'film', 'football', 'food', 'lifeandstyle', 'media', 'money',
  'music', 'news', 'opinion', 'politics', 'science', 'society', 'sport',
  'technology', 'travel', 'tv-and-radio', 'world',
]);
const ORDER_BY = new Set(['newest', 'oldest', 'relevance']);
const CACHE = new Map();
const PENDING = new Map();
const RATE_BUCKETS = new Map();

class NewsApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, code) => {
      const radix = code[0].toLowerCase() === 'x' ? 16 : 10;
      const value = Number.parseInt(radix === 16 ? code.slice(1) : code, radix);
      return Number.isFinite(value) && value <= 0x10ffff ? String.fromCodePoint(value) : '';
    });
}

function plainText(value) {
  return decodeEntities(String(value || '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

// Inline text keeps its surrounding spaces so words next to links and <em>
// tags don't run together. Block ends and <br> become a single space.
function inlineText(value) {
  return decodeEntities(
    String(value || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(?:p|div|li|h\d)>/gi, ' ')
      .replace(/<[^>]*>/g, ''),
  ).replace(/\s+/g, ' ');
}

function parseSegments(html) {
  const raw = [];
  const links = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a\s*>/gi;
  const pushText = (text) => {
    if (text) raw.push({ type: 'text', text });
  };
  let position = 0;
  let link;
  while ((link = links.exec(html))) {
    pushText(inlineText(html.slice(position, link.index)));
    const linkedText = inlineText(link[2]);
    let href = '';
    try {
      const url = new URL(decodeEntities(link[1]));
      if (url.protocol === 'https:' || url.protocol === 'http:') href = url.href;
    } catch {
      href = '';
    }
    if (linkedText.trim()) {
      raw.push(href ? { type: 'link', text: linkedText, url: href } : { type: 'text', text: linkedText });
    }
    position = link.index + link[0].length;
  }
  pushText(inlineText(html.slice(position)));
  if (raw.length) {
    raw[0].text = raw[0].text.replace(/^\s+/, '');
    raw[raw.length - 1].text = raw[raw.length - 1].text.replace(/\s+$/, '');
  }
  return raw.filter((segment) => segment.text);
}

function parseFigure(inner) {
  const tag = String(inner || '').match(/<img\b[^>]*>/i);
  if (!tag) return null; // embeds, interactives and videos have no <img>
  const attr = (name) => tag[0].match(new RegExp(`\\s${name}=["']([^"']*)["']`, 'i'))?.[1] || '';
  const url = safeImageUrl(decodeEntities(attr('src')));
  if (!url) return null;
  const caption = plainText(String(inner).match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1]);
  return { type: 'image', url, alt: plainText(attr('alt')), caption, text: '', segments: [] };
}

function parseBody(value) {
  const blocks = [];
  const html = String(value || '');
  const matcher = /<(p|h2|h3|blockquote|aside|li|figure)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
  let match;
  while ((match = matcher.exec(html))) {
    const tag = match[1].toLowerCase();
    if (tag === 'figure') {
      const image = parseFigure(match[2]);
      if (image) blocks.push(image);
      continue;
    }
    const segments = parseSegments(match[2]);
    const text = segments.map((segment) => segment.text).join('').trim();
    if (!text) continue;
    blocks.push({
      type: tag === 'h2' || tag === 'h3' ? 'h' : tag === 'li' ? 'li' : (tag === 'blockquote' || tag === 'aside') ? 'quote' : 'p',
      text,
      segments,
    });
  }
  return blocks;
}

function safeGuardianUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !/(^|\.)theguardian\.com$/i.test(url.hostname)) return null;
    url.username = '';
    url.password = '';
    return url.href;
  } catch {
    return null;
  }
}

function safeImageUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function canonicalizeUrl(value) {
  const safeUrl = safeGuardianUrl(value);
  if (!safeUrl) return '';
  const url = new URL(safeUrl);
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^utm_/i.test(key) || ['ref', 'cmp'].includes(key.toLowerCase())) url.searchParams.delete(key);
  }
  return url.href.replace(/\/$/, '');
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function validCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function utcDate(now) {
  return new Date(now()).toISOString().slice(0, 10);
}

function daysAgo(now, days) {
  const date = new Date(now());
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function articleMatchesDateRange(article, fromDate, toDate) {
  const publishedAt = Date.parse(article.publicationDate || article.date || '');
  const rangeStart = Date.parse(`${fromDate}T00:00:00.000Z`);
  const rangeEnd = Date.parse(`${toDate}T23:59:59.999Z`);
  return Number.isFinite(publishedAt) && publishedAt >= rangeStart && publishedAt <= rangeEnd;
}

function sectionCategory(sectionId, sectionName) {
  const id = String(sectionId || '').toLowerCase();
  const bySection = {
    business: 'business-economy',
    money: 'business-economy',
    culture: 'culture-lifestyle',
    lifestyle: 'culture-lifestyle',
    fashion: 'culture-lifestyle',
    food: 'culture-lifestyle',
    travel: 'culture-lifestyle',
    technology: 'technology',
    sport: 'sports',
    society: 'people-society',
    education: 'people-society',
    health: 'people-society',
    world: 'world-news',
    africa: 'world-news',
    music: 'entertainment',
    film: 'entertainment',
    'tv-and-radio': 'entertainment',
  };
  return bySection[id] || (sectionName ? 'news' : 'news');
}

function geographicRelevance(text) {
  const normalized = String(text || '').toLowerCase();
  const count = (terms) => terms.reduce((total, term) => total + (normalized.includes(term) ? 1 : 0), 0);
  const nigeria = count(['nigeria', 'nigerian', 'lagos', 'abuja', 'naija']);
  const africa = count(['africa', 'african', 'ghana', 'kenya', 'senegal', 'south africa', 'ethiopia']);
  return {
    Nigeria: Math.min(1, nigeria / 3),
    Africa: Math.min(1, (africa + nigeria) / 4),
  };
}

function normalizeGuardianArticle(result, editorial = {}, includeLicensedBody = false) {
  if (!result || typeof result !== 'object') return null;
  const fields = result.fields || {};
  const url = safeGuardianUrl(result.webUrl);
  const title = plainText(fields.headline || result.webTitle);
  if (!url || !title || typeof result.id !== 'string') return null;

  const tags = Array.isArray(result.tags)
    ? result.tags.map((tag) => ({
      id: typeof tag.id === 'string' ? tag.id : '',
      type: typeof tag.type === 'string' ? tag.type : '',
      title: plainText(tag.webTitle),
    })).filter((tag) => tag.id && tag.title)
    : [];
  const summary = plainText(fields.trailText || fields.standfirst);
  const bodyAvailable = typeof fields.body === 'string' && fields.body.length > 0;
  const permissionVerified = editorial.republicationAllowed === true
    && ['rights-managed', 'full-access'].includes(editorial.licenseType)
    && editorial.republicationFormatVerified === true
    && editorial.externalLinksRetained === true
    && typeof editorial.permissionReference === 'string'
    && editorial.permissionReference.trim().length > 0
    && typeof editorial.verifiedBy === 'string'
    && editorial.verifiedBy.trim().length > 0;
  // The parser now keeps paragraphs, headings, lists, quotes, links and
  // images, and skips embeds. Only reject bodies that carry scripts.
  const bodyMarkupSupported = typeof fields.body === 'string' && !/<script\b/i.test(fields.body);
  const body = includeLicensedBody && permissionVerified && bodyMarkupSupported ? parseBody(fields.body) : [];
  const keywordTags = tags.filter((tag) => tag.type === 'keyword').map((tag) => tag.title);
  const editorialTags = Array.isArray(editorial.tags)
    ? editorial.tags.map((tag) => plainText(tag)).filter((tag) => tag && tag.length <= 60).slice(0, 12)
    : [];
  const categoryOverride = plainText(editorial.categoryOverride);
  const categoryOverrideKey = categoryOverride.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const categoryKey = Object.prototype.hasOwnProperty.call(CATEGORIES, categoryOverrideKey)
    ? categoryOverrideKey
    : sectionCategory(result.sectionId, result.sectionName);
  const geography = geographicRelevance(`${title} ${summary} ${result.sectionName || ''} ${keywordTags.join(' ')}`);
  const wordCount = body.length
    ? body.reduce((sum, block) => sum + block.text.split(/\s+/).filter(Boolean).length, 0)
    : summary.split(/\s+/).filter(Boolean).length;
  const date = parseDate(result.webPublicationDate);
  const updatedDate = parseDate(fields.lastModified);

  return {
    id: result.id,
    providerId: result.id,
    provider: 'guardian',
    title,
    summary,
    body,
    image: safeImageUrl(typeof fields.main === 'string' ? fields.main.match(/<img\b[^>]*?\bsrc=["']([^"']+)["']/i)?.[1] : '') || safeImageUrl(fields.thumbnail),
    thumbnail: safeImageUrl(fields.thumbnail),
    imageCaption: plainText(fields.caption || (typeof fields.main === 'string' ? fields.main.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1] : '')),
    url,
    canonicalUrl: canonicalizeUrl(url),
    source: 'The Guardian',
    publisher: { id: 'guardian', name: 'The Guardian' },
    byline: plainText(fields.byline),
    date,
    publicationDate: date,
    updatedDate,
    category: categoryOverride || plainText(result.sectionName || result.sectionId),
    categoryKey,
    section: {
      id: String(result.sectionId || ''),
      name: plainText(result.sectionName),
    },
    tags: [
      ...tags,
      ...editorialTags.map((tag) => ({ id: `editorial:${tag}`, type: 'editorial', title: tag })),
    ],
    keywords: [...new Set([...keywordTags, ...editorialTags])],
    geographicRelevance: geography,
    contentType: String(result.type || 'article'),
    featured: editorial.featured === true,
    pinned: editorial.pinned === true,
    editorialPriority: Number.isFinite(editorial.priority) ? editorial.priority : null,
    featuredStatus: editorial.featured === true ? 'editorial' : 'none',
    readingTimeMinutes: Math.max(1, Math.ceil(wordCount / 220)),
    bodyAvailable,
    contentAvailability: body.length ? 'licensed-full-text' : summary ? 'summary-only' : 'headline-only',
    republicationAllowed: permissionVerified,
    republicationPermission: permissionVerified ? 'verified' : 'not-verified',
    copyrightNotice: plainText(fields.copyright || (Array.isArray(result.rights)
      ? result.rights.map((right) => right && (right.description || right.name) || '').filter(Boolean).join(' ')
      : '')),
    rights: Array.isArray(result.rights) ? result.rights : [],
  };
}

function normalizeHeadline(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function dedupeArticles(articles) {
  const seenIds = new Set();
  const seenUrls = new Set();
  const seenHeadlines = new Set();
  const unique = [];

  for (const article of articles) {
    if (!article) continue;
    const id = `${article.provider || 'unknown'}:${article.providerId || article.id || ''}`;
    const url = canonicalizeUrl(article.canonicalUrl || article.url);
    const date = article.publicationDate || article.date || '';
    const day = date.slice(0, 10);
    const title = normalizeHeadline(article.title);
    const headlineKey = title && day ? `${article.categoryKey || ''}:${day}:${title}` : '';
    if ((id !== 'unknown:' && seenIds.has(id)) || (url && seenUrls.has(url)) || (headlineKey && seenHeadlines.has(headlineKey))) continue;
    if (id !== 'unknown:') seenIds.add(id);
    if (url) seenUrls.add(url);
    if (headlineKey) seenHeadlines.add(headlineKey);
    unique.push(article);
  }
  return unique;
}

function pagination(response, page, pageSize) {
  const total = Number.isFinite(response.total) ? response.total : null;
  const totalPages = Number.isFinite(response.pages) ? response.pages : null;
  return {
    page: Number.isFinite(response.currentPage) ? response.currentPage : page,
    pageSize: Number.isFinite(response.pageSize) ? response.pageSize : pageSize,
    total,
    totalPages,
    hasNextPage: totalPages === null ? null : page < totalPages,
    hasPreviousPage: page > 1,
  };
}

function apiUrl(path, params, apiKey) {
  const url = new URL(path, `${API_ORIGIN}/`);
  url.searchParams.set('api-key', apiKey);
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url;
}

function buildSearchParams(query, now = Date.now) {
  const category = query.category || 'news';
  const categoryConfig = CATEGORIES[category];
  if (!categoryConfig) throw new NewsApiError(400, 'INVALID_CATEGORY', 'Choose a supported news category.');

  const rawSearch = query.query || '';
  const author = query.author || '';
  if (rawSearch.length > 200 || author.length > 120 || /[\u0000-\u001f]/.test(`${rawSearch}${author}`)) {
    throw new NewsApiError(400, 'INVALID_SEARCH', 'Search text is invalid or too long.');
  }
  const section = query.section || '';
  if (section && !SECTION_IDS.has(section)) throw new NewsApiError(400, 'INVALID_SECTION', 'Choose a supported news section.');
  const fromDate = query.fromDate || daysAgo(now, CURRENT_STORY_WINDOW_DAYS);
  const toDate = query.toDate || utcDate(now);
  const validDate = (date) => !date || validCalendarDate(date);
  if (!validDate(fromDate) || !validDate(toDate) || (fromDate && toDate && fromDate > toDate)) {
    throw new NewsApiError(400, 'INVALID_DATE_RANGE', 'Use valid dates with the start date before the end date.');
  }

  const orderBy = query.orderBy || (rawSearch || author ? 'relevance' : 'newest');
  if (!ORDER_BY.has(orderBy)) throw new NewsApiError(400, 'INVALID_SORT', 'Choose newest, oldest, or relevance sorting.');
  const page = query.page || 1;
  const pageSize = query.pageSize || 20;
  if (!Number.isInteger(page) || page < 1 || page > 1000) throw new NewsApiError(400, 'INVALID_PAGE', 'Page must be between 1 and 1000.');
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) throw new NewsApiError(400, 'INVALID_PAGE_SIZE', 'Page size must be between 1 and 50.');

  const terms = [categoryConfig.q];
  if (rawSearch) terms.push(`(${rawSearch})`);
  if (author) terms.push(`(${author})`);

  return {
    category,
    author,
    page,
    pageSize,
    orderBy,
    fromDate,
    toDate,
    tag: query.tag || '',
    section: section || categoryConfig.section,
    q: terms.join(' AND '),
  };
}

function validateTag(tag) {
  if (!tag || tag.length > 200 || !/^[a-zA-Z0-9._/-]+$/.test(tag) || tag.includes('..')) {
    throw new NewsApiError(400, 'INVALID_TAG', 'A valid news tag is required.');
  }
  return tag;
}

function validateArticleId(id, allowRoot = false) {
  if (allowRoot && id === '/') return id;
  if (!id || id.length > 250 || !/^[a-zA-Z0-9._/-]+$/.test(id) || id.includes('..') || id.includes('//')) {
    throw new NewsApiError(400, 'INVALID_ARTICLE_ID', 'The article identifier is invalid.');
  }
  return id.replace(/^\/+|\/+$/g, '');
}

function validateQuery(req) {
  const allowed = new Set([
    'action', 'category', 'query', 'author', 'section', 'tag', 'fromDate', 'toDate',
    'orderBy', 'page', 'pageSize', 'id',
  ]);
  for (const key of Object.keys(req.query || {})) {
    if (!allowed.has(key) || typeof req.query[key] !== 'string') {
      throw new NewsApiError(400, 'INVALID_PARAMETER', 'The request contains an unsupported parameter.');
    }
  }
  const input = req.query || {};
  const intParam = (key, fallback) => {
    if (input[key] === undefined) return fallback;
    if (!/^\d+$/.test(input[key])) throw new NewsApiError(400, 'INVALID_PARAMETER', `${key} must be a whole number.`);
    return Number(input[key]);
  };
  const boundedString = (key, max) => {
    const value = String(input[key] || '').trim();
    if (value.length > max) throw new NewsApiError(400, 'INVALID_PARAMETER', `${key} is too long.`);
    return value;
  };
  return {
    action: boundedString('action', 30) || 'latest',
    category: boundedString('category', 40) || 'news',
    query: boundedString('query', 200),
    author: boundedString('author', 120),
    section: boundedString('section', 60),
    tag: boundedString('tag', 200),
    fromDate: boundedString('fromDate', 10),
    toDate: boundedString('toDate', 10),
    orderBy: boundedString('orderBy', 20),
    page: intParam('page', 1),
    pageSize: intParam('pageSize', 20),
    id: boundedString('id', 250),
  };
}

function cacheKey(action, query) {
  return `${action}:${JSON.stringify(query)}`;
}

function responseLists(response, action) {
  const content = response.content || {};
  const candidates = action === 'related'
    ? [response.relatedContent, content.relatedContent, response.related, content.related]
    : action === 'trending'
      ? [response.mostViewed, response.mostViewedContent, content.mostViewed, content.mostViewedContent]
      : [response.editorsPicks, response.editorsPicksContent, content.editorsPicks, content.editorsPicksContent];
  return candidates.find(Array.isArray) || [];
}

async function fetchGuardianJson(path, params, apiKey, fetchImpl, now) {
  const guardianKey = typeof apiKey === 'function' ? apiKey() : apiKey;
  if (!guardianKey) throw new NewsApiError(503, 'NEWS_NOT_CONFIGURED', 'News service is not configured.');
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetchImpl(apiUrl(path, params, guardianKey), { signal: controller.signal });
      if ((response.status === 429 || response.status >= 500) && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
        continue;
      }
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new NewsApiError(502, 'NEWS_PROVIDER_AUTH_FAILED', 'The news provider rejected the request.');
        }
        if (response.status === 429) throw new NewsApiError(503, 'NEWS_PROVIDER_LIMIT', 'The news provider is temporarily rate-limited.');
        throw new NewsApiError(502, 'NEWS_PROVIDER_FAILED', 'The news provider is temporarily unavailable.');
      }
      const payload = await response.json();
      if (!payload?.response || payload.response.status !== 'ok') {
        throw new NewsApiError(502, 'NEWS_PROVIDER_INVALID_RESPONSE', 'The news provider returned an invalid response.');
      }
      return payload.response;
    } catch (error) {
      lastError = error;
      if (error instanceof NewsApiError) {
        if (error.status < 500 || attempt > 0) throw error;
      } else if (error?.name === 'AbortError') {
        lastError = new NewsApiError(504, 'NEWS_PROVIDER_TIMEOUT', 'The news provider timed out.');
      }
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    } finally {
      clearTimeout(timeout);
    }
  }
  if (lastError instanceof NewsApiError) throw lastError;
  throw new NewsApiError(502, 'NEWS_PROVIDER_FAILED', 'The news provider is temporarily unavailable.');
}

async function searchGuardian(query, deps, overrides = {}) {
  const options = { ...buildSearchParams(query, deps.now), ...overrides };
  if (options.author && !options.tag) {
    const matches = await getGuardianTags(options.author, deps, { type: 'contributor', pageSize: 10 });
    const exactMatch = matches.tags.find((tag) => tag.type === 'contributor'
      && tag.title.toLocaleLowerCase() === options.author.toLocaleLowerCase());
    if (exactMatch) {
      options.tag = exactMatch.id;
      options.q = [CATEGORIES[options.category].q, query.query ? `(${query.query})` : ''].filter(Boolean).join(' AND ');
    }
  }
  const params = {
    q: options.q,
    section: options.section,
    tag: options.tag || undefined,
    'from-date': options.fromDate,
    'to-date': options.toDate,
    'order-by': options.orderBy,
    page: options.page,
    'page-size': options.pageSize,
    'show-fields': 'headline,trailText,standfirst,main,thumbnail,byline,lastModified,wordcount,score',
    'show-tags': 'contributor,keyword,series',
    'show-rights': 'all',
  };
  const result = await fetchGuardianJson('/search', params, deps.apiKey, deps.fetchImpl, deps.now);
  let articles = (await normalizeProviderResults(result.results, deps))
    .filter((article) => articleMatchesDateRange(article, options.fromDate, options.toDate));

  if (options.author && !options.tag) {
    const authorName = options.author.toLowerCase();
    articles = articles.filter((article) => article.byline.toLowerCase().includes(authorName));
  }

  return {
    articles,
    pagination: pagination(result, options.page, options.pageSize),
  };
}

async function getGuardianContent(id, deps, flags = {}) {
  const safeId = validateArticleId(id, flags.allowRoot === true);
  const encodedId = safeId.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  const path = `/${encodedId}`;
  const result = await fetchGuardianJson(path, {
    'show-fields': flags.includeBody
      ? 'headline,trailText,standfirst,body,main,thumbnail,byline,lastModified,wordcount,score'
      : 'headline,trailText,standfirst,main,thumbnail,byline,lastModified,wordcount,score',
    'show-tags': 'contributor,keyword,series',
    'show-rights': 'all',
    'show-related': flags.showRelated ? 'true' : undefined,
    'show-editors-picks': flags.showEditorsPicks ? 'true' : undefined,
    'show-most-viewed': flags.showMostViewed ? 'true' : undefined,
  }, deps.apiKey, deps.fetchImpl, deps.now);
  return result;
}

async function normalizeProviderResults(results, deps) {
  const providerResults = Array.isArray(results) ? results : [];
  const ids = providerResults.map((item) => item?.id).filter((id) => typeof id === 'string');
  const editorialRecords = await deps.getEditorialForIds(ids);
  const editorialById = new Map((editorialRecords || []).map((record) => [record.articleId, record]));
  return dedupeArticles(providerResults
    .map((item) => normalizeGuardianArticle(item, editorialById.get(item?.id) || {}))
    .filter((article) => article && editorialById.get(article.id)?.hidden !== true));
}

async function getGuardianTags(query, deps, { type, page = 1, pageSize = 10 } = {}) {
  const params = {
    q: query,
    type,
    page,
    'page-size': pageSize,
  };
  const result = await fetchGuardianJson('/tags', params, deps.apiKey, deps.fetchImpl, deps.now);
  return {
    tags: Array.isArray(result.results) ? result.results.map((tag) => ({
      id: String(tag.id || ''),
      type: String(tag.type || ''),
      title: plainText(tag.webTitle),
      section: plainText(tag.sectionName),
      url: safeGuardianUrl(tag.webUrl),
    })).filter((tag) => tag.id && tag.title) : [],
    pagination: pagination(result, page, pageSize),
  };
}

async function listGuardianSections(query, deps) {
  const result = await fetchGuardianJson('/sections', { q: query }, deps.apiKey, deps.fetchImpl, deps.now);
  return {
    sections: Array.isArray(result.results) ? result.results.map((section) => ({
      id: String(section.id || ''),
      title: plainText(section.webTitle),
      url: safeGuardianUrl(section.webUrl),
    })).filter((section) => section.id && section.title) : [],
  };
}

function isPermissionVerified(record) {
  return Boolean(record
    && record.republicationAllowed === true
    && ['rights-managed', 'full-access'].includes(record.licenseType)
    && record.republicationFormatVerified === true
    && record.externalLinksRetained === true
    && typeof record.permissionReference === 'string'
    && record.permissionReference.trim()
    && typeof record.verifiedBy === 'string'
    && record.verifiedBy.trim());
}

// Site-wide full-text switch. It is only turned on by configuration
// (GUARDIAN_FULL_TEXT_LICENSED=true) when the operator has confirmed that
// their Guardian key and terms cover displaying article text. A per-article
// record with republicationAllowed === false still blocks that one story.
function withSiteLicense(editorial, deps) {
  if (!deps.fullTextLicensed || editorial?.republicationAllowed === false) return editorial;
  return {
    ...editorial,
    republicationAllowed: true,
    licenseType: editorial?.licenseType || 'full-access',
    republicationFormatVerified: true,
    externalLinksRetained: true,
    permissionReference: editorial?.permissionReference || 'site-configuration:GUARDIAN_FULL_TEXT_LICENSED',
    verifiedBy: editorial?.verifiedBy || 'site-configuration',
  };
}

async function articleForId(id, deps) {
  const safeId = validateArticleId(id);
  const editorial = withSiteLicense(await deps.getEditorialById(safeId), deps);
  const response = await getGuardianContent(safeId, deps, { includeBody: true });
  if (!response.content) throw new NewsApiError(404, 'ARTICLE_NOT_FOUND', 'The requested story was not found.');
  const article = normalizeGuardianArticle(response.content, editorial || {}, isPermissionVerified(editorial));
  if (!article) throw new NewsApiError(404, 'ARTICLE_NOT_FOUND', 'The requested story was not found.');
  return { article };
}

async function relatedForId(id, deps, query) {
  const response = await getGuardianContent(id, deps, { showRelated: true });
  const related = (await normalizeProviderResults(responseLists(response, 'related'), deps))
    .filter((article) => article && article.id !== id);
  const articles = dedupeArticles(related).slice(0, query.pageSize);
  return {
    articles,
    pagination: { page: 1, pageSize: query.pageSize, total: articles.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
  };
}

async function editorialFeatured(deps, query) {
  const currentFromDate = daysAgo(deps.now, CURRENT_STORY_WINDOW_DAYS);
  const currentToDate = utcDate(deps.now);
  const selected = await deps.getFeaturedEditorial();
  const records = Array.isArray(selected)
    ? selected.filter((item) => item?.featured === true && item?.hidden !== true && typeof item.articleId === 'string')
      .sort((a, b) => (Number(a.priority) || 0) - (Number(b.priority) || 0))
      .slice(0, query.pageSize)
    : [];
  if (records.length) {
    const articles = await Promise.all(records.map(async (record) => {
      const response = await getGuardianContent(record.articleId, deps, { includeBody: false });
      if (!response.content) return null;
      return normalizeGuardianArticle(response.content, record);
    }));
    const currentArticles = dedupeArticles(articles.filter(Boolean))
      .filter((article) => articleMatchesDateRange(article, currentFromDate, currentToDate));
    if (currentArticles.length) {
      return {
        articles: currentArticles.map((article) => ({ ...article, featured: true, featuredStatus: 'editorial' })),
        pagination: { page: 1, pageSize: query.pageSize, total: currentArticles.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
      };
    }
  }

  const response = await getGuardianContent('/', deps, { allowRoot: true, showEditorsPicks: true });
  const picks = (await normalizeProviderResults(responseLists(response, 'featured'), deps))
    .filter((article) => articleMatchesDateRange(article, currentFromDate, currentToDate));
  if (picks.length) {
    return {
      articles: dedupeArticles(picks).slice(0, query.pageSize).map((article) => ({ ...article, featured: true, featuredStatus: 'guardian-editorial' })),
      pagination: { page: 1, pageSize: query.pageSize, total: picks.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    };
  }

  const fallback = await searchGuardian({ ...query, category: 'top-stories', orderBy: 'relevance' }, deps);
  return {
    ...fallback,
    articles: fallback.articles.map((article) => ({ ...article, featured: false, featuredStatus: 'automatic-fallback' })),
  };
}

async function trendingStories(deps, query) {
  const response = await getGuardianContent('/', deps, { allowRoot: true, showMostViewed: true });
  const currentFromDate = daysAgo(deps.now, CURRENT_STORY_WINDOW_DAYS);
  const currentToDate = utcDate(deps.now);
  const stories = (await normalizeProviderResults(responseLists(response, 'trending'), deps))
    .filter((article) => articleMatchesDateRange(article, currentFromDate, currentToDate));
  const start = (query.page - 1) * query.pageSize;
  const articles = dedupeArticles(stories).slice(start, start + query.pageSize)
    .map((article, index) => ({ ...article, trendingRank: start + index + 1, trendingSignal: 'guardian-most-viewed' }));
  const total = stories.length;
  const pages = Math.ceil(total / query.pageSize);
  return {
    articles,
    pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: pages, hasNextPage: query.page < pages, hasPreviousPage: query.page > 1 },
  };
}

async function loadAction(query, deps) {
  switch (query.action) {
    case 'latest':
    case 'search':
      return searchGuardian(query, deps);
    case 'article':
      return articleForId(query.id, deps);
    case 'related':
      return relatedForId(query.id, deps, query);
    case 'tag': {
      const tag = validateTag(query.tag);
      return searchGuardian({ ...query, tag }, deps);
    }
    case 'sections':
      return listGuardianSections(query.query, deps);
    case 'tags':
      return getGuardianTags(query.query, deps, { page: query.page, pageSize: query.pageSize });
    case 'top': {
      const result = await editorialFeatured(deps, { ...query, pageSize: Math.min(query.pageSize, 50) });
      return {
        ...result,
        articles: result.articles.map((article) => ({ ...article, featuredStatus: article.featuredStatus || 'guardian-editorial' })),
      };
    }
    case 'featured':
      return editorialFeatured(deps, query);
    case 'trending':
      return trendingStories(deps, query);
    case 'breaking':
      throw new NewsApiError(501, 'BREAKING_NEWS_UNSUPPORTED', 'This provider does not supply a verified breaking-news signal.');
    default:
      throw new NewsApiError(400, 'INVALID_ACTION', 'Choose a supported news operation.');
  }
}

function createNewsHandler(options = {}) {
  const deps = {
    apiKey: options.apiKey || '',
    fetchImpl: options.fetchImpl || global.fetch,
    now: options.now || Date.now,
    cache: options.cache || new Map(),
    pending: options.pending || new Map(),
    rateBuckets: options.rateBuckets || new Map(),
    getEditorialById: options.getEditorialById || (async () => null),
    getEditorialForIds: options.getEditorialForIds || (async () => []),
    getFeaturedEditorial: options.getFeaturedEditorial || (async () => []),
    verifyAppCheck: options.verifyAppCheck || (async () => false),
    requireAppCheck: options.requireAppCheck === true,
    isEmulator: options.isEmulator === true,
    fullTextLicensed: options.fullTextLicensed === true,
  };

  const getCached = async (key, loader) => {
    for (const [cacheKey, entry] of deps.cache) {
      if (deps.now() - entry.savedAt >= MAX_STALE_MS) deps.cache.delete(cacheKey);
    }
    const previous = deps.cache.get(key);
    const age = previous ? deps.now() - previous.savedAt : Infinity;
    if (previous && age < CACHE_TTL_MS) return { ...previous.value, cacheState: 'fresh' };
    if (deps.pending.has(key)) return deps.pending.get(key);

    const request = (async () => {
      try {
        const value = await loader();
        deps.cache.set(key, { value, savedAt: deps.now() });
        if (deps.cache.size > MAX_CACHE_ENTRIES) {
          const oldest = [...deps.cache.entries()].sort((a, b) => a[1].savedAt - b[1].savedAt)[0];
          if (oldest) deps.cache.delete(oldest[0]);
        }
        return { ...value, cacheState: 'fresh' };
      } catch (error) {
        if (previous && age < MAX_STALE_MS) {
          return {
            ...previous.value,
            cacheState: 'stale',
            warning: 'The news provider is temporarily unavailable; showing recently saved stories.',
          };
        }
        throw error;
      }
    })().finally(() => deps.pending.delete(key));
    deps.pending.set(key, request);
    return request;
  };

  return async function newsHandler(req, res) {
    res.set('Cache-Control', deps.requireAppCheck
      ? 'private, max-age=60'
      : 'public, max-age=60, s-maxage=300, stale-if-error=3600');
    res.set('Vary', 'X-Firebase-AppCheck');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');

    try {
      if (req.method !== 'GET') throw new NewsApiError(405, 'METHOD_NOT_ALLOWED', 'Only GET requests are supported.');
      if (deps.requireAppCheck && !deps.isEmulator) {
        const token = req.get?.('X-Firebase-AppCheck') || req.headers?.['x-firebase-appcheck'];
        if (!token || !(await deps.verifyAppCheck(token))) {
          throw new NewsApiError(401, 'APP_CHECK_REQUIRED', 'This request could not be verified.');
        }
      }

      const ip = String(req.ip || req.get?.('x-forwarded-for') || 'unknown').split(',')[0].trim();
      const bucket = deps.rateBuckets.get(ip);
      if (!bucket || deps.now() - bucket.startedAt >= RATE_WINDOW_MS) {
        deps.rateBuckets.set(ip, { startedAt: deps.now(), count: 1 });
      } else if (bucket.count >= RATE_LIMIT) {
        res.set('Retry-After', '60');
        throw new NewsApiError(429, 'RATE_LIMITED', 'Too many news requests. Please retry shortly.');
      } else {
        bucket.count += 1;
      }

      const query = validateQuery(req);
      const key = cacheKey(query.action, query);
      const data = await getCached(key, () => loadAction(query, deps));
      return res.status(200).json(data);
    } catch (error) {
      const status = error instanceof NewsApiError ? error.status : 500;
      const code = error instanceof NewsApiError ? error.code : 'NEWS_REQUEST_FAILED';
      const message = error instanceof NewsApiError ? error.message : 'The news request could not be completed.';
      return res.status(status).json({ error: { code, message } });
    }
  };
}

module.exports = {
  CATEGORIES,
  NewsApiError,
  createNewsHandler,
  dedupeArticles,
  normalizeGuardianArticle,
  parseBody,
  validateArticleId,
};