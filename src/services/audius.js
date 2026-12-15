import { CATEGORIES, FEATURED_CHANCE } from '../config/artists.js';

const API = 'https://discoveryprovider.audius.co/v1';
const BAD = /\b(?:type[\s-]?beat|instrumental|cover|remix|karaoke|bootleg|mashup|slowed|sped[\s-]?up|nightcore|a cappella|acapella|rework|flip|medley|compilation|playlist|non[\s-]?stop|mix|full\s+album)\b/i;
const BAD_UPLOADER = /\b(?:jvo\s*records?|trendy\s*beatz|naijaloaded|9jaflaver)\b/i;
const ARTIST_SEARCH_PAGE_SIZE = 50;
const pools = {};
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const nameOf = (a) => (typeof a === 'string' ? a : a?.name || '');
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const weightOf = (c, n) => CATEGORIES[c]?.find(([x]) => x === n)?.[1] || 1;
const shuffle = (l) => l.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
export const fingerprint = (t) => `${norm(t.title)}|${norm(t.artist)}`;
const MOOD_TERMS = {
  smooth: ['smooth', 'chill', 'slow', 'soul', 'acoustic', 'mellow', 'love'],
  classics: ['classic', 'old school', '80s', '90s', 'throwback', 'original'],
  trending: ['new', 'fresh', '2025', '2026', 'freestyle'],
  party: ['party', 'dance', 'club', 'upbeat', 'celebration'],
  peaceful: ['peace', 'worship', 'prayer', 'quiet', 'still'],
  praise: ['praise', 'worship', 'hallelujah', 'joy', 'glory'],
  contemporary: ['gospel', 'praise', 'worship', 'faith', 'jesus'],
  worship: ['worship', 'prayer', 'jesus', 'spirit', 'holy'],
  'slow-jams': ['slow', 'love', 'soul', 'r&b', 'romance'],
  'naija-classics': ['classic', 'old school', 'throwback', 'legend'],
  'rnb-soul': ['soul', 'r&b', 'love', 'smooth', 'slow'],
  throwback: ['throwback', 'classic', 'old school', 'retro'],
  'soft-pop': ['love', 'acoustic', 'slow', 'soft', 'heart'],
  'pop-classics': ['classic', 'throwback', 'hits', 'greatest'],
  'current-pop': ['new', '2025', '2026', 'single', 'fresh'],
  'pop-party': ['party', 'dance', 'club', 'upbeat'],
  'rnb-hip-hop': ['r&b', 'soul', 'love', 'smooth', 'slow'],
  'hip-hop-classics': ['classic', 'old school', 'throwback', 'legend'],
  'new-school': ['new', '2025', '2026', 'fresh', 'freestyle'],
  'hip-hop-party': ['party', 'dance', 'club', 'upbeat'],
  chill: ['chill', 'smooth', 'acoustic', 'mellow', 'slow'],
  hits: ['hit', 'single', 'popular', 'chart', 'radio'],
  'latin-dance-afropop': ['latin', 'dance', 'reggaeton', 'afropop', 'party'],
  'global-party': ['party', 'dance', 'club', 'upbeat'],
  inspirational: ['hope', 'faith', 'inspiration', 'jesus', 'worship'],
  'gospel-classics': ['classic', 'hymn', 'worship', 'praise'],
  reflection: ['reflection', 'prayer', 'worship', 'peace', 'quiet'],
};

async function search(name, limit, offset = 0) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const params = new URLSearchParams({
      query: name,
      limit: String(limit),
      offset: String(offset),
      sort_method: 'popular',
      app_name: 'REIGNFM',
    });
    const res = await fetch(`${API}/tracks/search?${params}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()).data || [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchAllArtistTracks(name) {
  const tracks = new Map();
  for (let offset = 0; ; offset += ARTIST_SEARCH_PAGE_SIZE) {
    const page = await search(name, ARTIST_SEARCH_PAGE_SIZE, offset);
    const previousCount = tracks.size;
    page.forEach((track) => {
      if (track?.id) tracks.set(String(track.id), track);
    });
    if (page.length < ARTIST_SEARCH_PAGE_SIZE || tracks.size === previousCount) break;
  }
  return [...tracks.values()];
}

function matches(t, name) {
  const key = norm(name);
  const primary = ` ${norm([t.user?.name, t.user?.handle, ...(t.artists || []).map(nameOf)].join(' '))} `;
  if (primary.includes(` ${key} `)) return true;
  if (key.length < 4) return false;
  const compact = key.replace(/ /g, '');
  if (compact.length >= 6 && primary.replace(/ /g, '').includes(compact)) return true;
  const title = norm(`${t.title} ${t.orig_filename}`);
  return ` ${title} `.includes(` ${key} `)
    || new RegExp(`(?:^| )${key}(?=\\d)`).test(title);
}

function eligible(t, name) {
  if (!t?.id || !String(t.title || '').trim() || !t.stream?.url) return false;
  if (t.is_available === false || t.is_streamable === false || t.is_stream_gated || t.is_unlisted || t.is_scheduled_release || t.is_delete) return false;
  if (t.access?.stream === false || (t.duration && (t.duration < 60 || t.duration > 1080))) return false;
  if (t.remix_of?.tracks?.length || t.cover_original_song_title || t.cover_original_artist) return false;
  const text = [t.title, t.description, t.genre, t.tags, t.orig_filename].join(' ');
  if (BAD.test(text) || BAD_UPLOADER.test(`${text} ${t.user?.name || ''} ${t.user?.handle || ''}`)) return false;
  return name === null || matches(t, name);
}

async function buildPool(category, force, options = {}) {
  const restrictions = Array.isArray(options.artistRestrictions)
    ? options.artistRestrictions.map((name) => String(name).trim()).filter(Boolean)
    : [];
  const allowed = restrictions.length > 0
    ? new Set(restrictions.map(norm))
    : null;
  const usedNames = new Set();
  const catalogTerms = CATEGORIES[category] || [];
  const requestedTerms = allowed
    ? restrictions.map((name) => [name, weightOf(category, name)])
    : [
      ...catalogTerms,
      ...(Array.isArray(options.featuredArtists) ? options.featuredArtists.map((name) => [String(name).trim(), 5]) : []),
    ];
  const terms = requestedTerms.filter(([name]) => {
    const key = norm(name);
    if ((allowed && !allowed.has(key)) || usedNames.has(key)) return false;
    usedNames.add(key);
    return true;
  });
  if (!terms.length) throw new Error('NO_ELIGIBLE_ARTISTS');
  const featuredKey = (Array.isArray(options.featuredArtists) ? options.featuredArtists : []).map(norm).sort().join('|');
  const includeAllArtistTracks = options.includeAllArtistTracks === true && Boolean(allowed);
  const cacheKey = `${category}:${includeAllArtistTracks ? 'all' : 'page'}:${[...(allowed || [])].sort().join('|')}:featured:${featuredKey}`;
  const hit = pools[cacheKey];
  if (!force && hit && Date.now() - hit.time < 600000) return hit.tracks;
  const chosen = force || allowed
    ? terms
    : [...terms.filter(([, w]) => w >= 5), ...shuffle(terms.filter(([, w]) => w < 5)).slice(0, 10)];
  const results = await Promise.all(chosen.map(([name, weight]) => (
    (includeAllArtistTracks
      ? searchAllArtistTracks(name)
      : search(name, allowed || weight > 1 ? 50 : 20))
      .then((data) => ({ ok: true, data, name }), () => ({ ok: false }))
  )));
  if (!results.some((r) => r.ok)) throw new Error('SEARCH_UNAVAILABLE');
  const seen = new Set();
  const tracks = [];
  results.forEach((r) => r.ok && r.data.forEach((t) => {
    if (seen.has(String(t.id)) || !eligible(t, r.name)) return;
    seen.add(String(t.id));
    tracks.push({
      id: String(t.id),
      title: String(t.title).replace(/\.(?:mp3|wav|flac|m4a)$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(),
      artist: (t.artists || []).map(nameOf).filter(Boolean).join(', ') || r.name,
      artistKey: r.name,
      art: t.artwork?.['480x480'] || t.artwork?.['150x150'] || null,
      url: t.stream.url,
      releaseDate: t.release_date || t.created_at || t.updated_at || null,
      category,
      plays: Number(t.play_count) || 0,
      moodText: [t.title, t.description, t.genre, t.tags].filter(Boolean).join(' '),
    });
  }));
  if (!tracks.length) throw new Error('EMPTY_POOL');
  tracks.sort((a, b) => b.plays - a.plays);
  pools[cacheKey] = { time: Date.now(), tracks };
  return tracks;
}

function moodScore(track, mood) {
  const terms = MOOD_TERMS[mood] || [];
  const text = norm(`${track.title} ${track.artist} ${track.moodText || ''}`);
  return terms.reduce((score, term) => score + (text.includes(norm(term)) ? 1 : 0), 0);
}

function choose(list, category, options = {}) {
  const ranked = [...list].sort((a, b) => moodScore(b, options.mood) - moodScore(a, options.mood));
  const featuredSongs = options.featuredSongs || [];
  const featured = ranked.filter((track) => featuredSongs.includes(track.id));
  if (featured.length && Math.random() < 0.35) return pick(featured);
  const featuredArtists = new Set((options.featuredArtists || []).map(norm));
  const featuredArtistTracks = ranked.filter((track) => featuredArtists.has(norm(track.artistKey)));
  if (featuredArtistTracks.length && Math.random() < 0.4) return pick(featuredArtistTracks.slice(0, 15));
  if (Math.random() < FEATURED_CHANCE) {
    const by = {};
    ranked.forEach((t) => (by[t.artistKey] ||= []).push(t));
    const bag = Object.keys(by).flatMap((n) => Array(weightOf(category, n)).fill(n));
    if (bag.length) return pick(by[pick(bag)].slice(0, 15));
  }
  return pick(ranked.slice(0, 20));
}

export async function pickTrack(category, seen, failed, options = {}) {
  let latestPool = [];
  const refreshPool = options.includeAllArtistTracks ? [false] : [false, true];
  for (const force of refreshPool) {
    const pool = await buildPool(category, force, options);
    latestPool = pool;
    const fresh = pool.filter((t) => !failed.has(t.id) && !seen.ids.includes(t.id) && !seen.keys.includes(fingerprint(t)));
    if (fresh.length) return choose(fresh, category, options);
  }

  const recentCount = Math.min(5, Math.max(0, latestPool.length - 1));
  const recent = new Set(recentCount ? seen.ids.slice(-recentCount) : []);
  const replayable = latestPool.filter((track) => !failed.has(track.id) && !recent.has(track.id));
  if (replayable.length) return choose(replayable, category, options);

  const playable = latestPool.filter((track) => !failed.has(track.id));
  if (playable.length) return choose(playable, category, options);
  throw new Error('NO_NEW_TRACKS');
}

export async function browse(category, options = {}) {
  const tracks = await buildPool(category, false, options);
  return [...tracks].sort((a, b) => moodScore(b, options.mood) - moodScore(a, options.mood));
}

function categoryArtist(track, category) {
  return (CATEGORIES[category] || [])
    .map(([name]) => name)
    .find((name) => matches(track, name)) || '';
}

export async function searchCatalog(query, category = null) {
  const seen = new Set();
  return (await search(query, 30))
    .filter((t) => eligible(t, null) && (!category || categoryArtist(t, category)) && !seen.has(t.id) && seen.add(t.id))
    .map((t) => {
      const artists = (t.artists || []).map(nameOf).filter(Boolean).join(', ');
      const matchedArtist = category ? categoryArtist(t, category) : '';
      return {
        id: String(t.id),
        title: String(t.title).replace(/\.(?:mp3|wav|flac|m4a)$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(),
        artist: artists || matchedArtist || t.user?.name || 'Unknown artist',
        artistKey: t.user?.name || matchedArtist,
        art: t.artwork?.['480x480'] || t.artwork?.['150x150'] || null,
        url: t.stream.url,
        releaseDate: t.release_date || t.created_at || t.updated_at || null,
        category: category || 'SEARCH',
        plays: Number(t.play_count) || 0,
      };
    });
}
