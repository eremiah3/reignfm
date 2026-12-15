import { useEffect, useState } from 'react';
import { Check, ListPlus, Loader2, Play, Search } from 'lucide-react';
import { Art } from '../components/Player';
import PageHero, { Journey } from '../components/PageHero';
import { usePlayer } from '../context/PlayerContext';
import { CATEGORIES } from '../config/artists';
import { GENRES } from '../config/site';
import usePageMeta from '../hooks/usePageMeta';
import { browse, searchCatalog } from '../services/audius';

const START_WITH = {
  ...Object.fromEntries(Object.entries(CATEGORIES).map(([category, artists]) => {
    const featured = artists.filter(([, weight]) => weight >= 5).slice(0, 14);
    const familiar = artists.filter(([, weight]) => weight === 3).slice(0, 6);
    const deepCuts = artists.filter(([, weight]) => weight === 1).slice(0, 4);
    return [category, [...new Set([...featured, ...familiar, ...deepCuts].map(([name]) => name))]];
  })),
};

function dateValue(value) {
  const timestamp = Date.parse(value || '');
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function formatReleaseDate(value) {
  const timestamp = dateValue(value);
  return timestamp
    ? new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' }).format(timestamp)
    : '';
}

export default function Discover() {
  usePageMeta('Discover | REIGNFM', 'Browse genres, search for artists and songs, and build your queue.');
  const { playTrack, enqueue, queue } = usePlayer();
  const [cat, setCat] = useState('NAIJA');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [selectedArtist, setSelectedArtist] = useState('');
  const [artistSort, setArtistSort] = useState('newest');
  const [state, setState] = useState({ loading: true, tracks: [], error: '' });
  const suggestions = START_WITH[cat] || [];

  useEffect(() => {
    let live = true;
    setState({ loading: true, tracks: [], error: '' });
    const request = selectedArtist
      ? browse(cat, { artistRestrictions: [selectedArtist], includeAllArtistTracks: true })
      : query
        ? searchCatalog(query, cat)
        : browse(cat);
    request.then(
      (tracks) => live && setState({ loading: false, tracks: selectedArtist ? tracks : tracks.slice(0, 40), error: '' }),
      () => live && setState({ loading: false, tracks: [], error: 'Music could not load. Check your connection and try again.' })
    );
    return () => { live = false; };
  }, [cat, query, selectedArtist]);

  const run = (value) => { setSelectedArtist(''); setQ(value); setQuery(value.trim()); };
  const genreLabel = GENRES.find((g) => g.category === cat)?.label || cat;
  const label = query ? `Results for “${query}”` : selectedArtist ? `Songs by ${selectedArtist}` : genreLabel;
  const visibleTracks = selectedArtist
    ? [...state.tracks].sort((a, b) => artistSort === 'popular'
      ? b.plays - a.plays
      : dateValue(b.releaseDate) - dateValue(a.releaseDate))
    : state.tracks;

  return (
    <>
      <PageHero
        eyebrow="Listen beyond the familiar"
        title="Find your next favourite sound."
        description="Explore the songs that shaped us, then follow the sound into what comes next."
        image="discover-hero"
        alt="A singer performing live for a crowd"
      />
      <div className="page discover-page">
        <div className="tools">
          <div className="chips">{GENRES.map((g) => <button key={g.category} className="chip" aria-pressed={!query && cat === g.category} onClick={() => { setCat(g.category); run(''); }}>{g.label}</button>)}</div>
          <form className="search" onSubmit={(e) => { e.preventDefault(); run(q); }} role="search">
            <Search /><input type="search" placeholder="Search artists or songs" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search music" />
          </form>
        </div>
        <div className="starts">
          <span>{cat === 'GLOBAL' ? 'Explore global artists' : `Start with ${genreLabel} artists`}</span>
          {suggestions.map((name) => (
            <button
              key={name}
              className="chip"
              aria-pressed={selectedArtist === name}
              onClick={() => { setQ(''); setQuery(''); setArtistSort('newest'); setSelectedArtist(name); }}
            >
              {name}
            </button>
          ))}
        </div>

        <h2 className="sub">{label}</h2>
        {!query && !selectedArtist && <p className="muted">Popular tracks from the {genreLabel} catalog.</p>}
        {selectedArtist && !state.loading && !state.error && state.tracks.length > 0 && (
          <div className="artist-track-tools">
            <p>{state.tracks.length} matching tracks from the available catalog.</p>
            <label>
              Sort songs
              <select value={artistSort} onChange={(event) => setArtistSort(event.target.value)}>
                <option value="newest">Newest first</option>
                <option value="popular">Most played</option>
              </select>
            </label>
          </div>
        )}
        {state.loading && <p className="muted"><Loader2 className="spin" /> Loading tracks…</p>}
        {state.error && <p className="notice" role="alert">{state.error}</p>}
        {!state.loading && !state.error && !state.tracks.length && <div className="empty"><h3>No tracks found.</h3><p>Try a different name or spelling.</p></div>}
        <ol className="tracks">{visibleTracks.map((t) => {
          const queued = queue.some((x) => x.id === t.id);
          return (
            <li key={t.id}>
              <Art track={t} />
              <div className="trk"><strong>{t.title}</strong><span>{t.artist}</span>{selectedArtist && formatReleaseDate(t.releaseDate) && <small>{formatReleaseDate(t.releaseDate)}</small>}<small>{t.plays.toLocaleString()} plays</small></div>
              <button className="ib ib--red" onClick={() => playTrack(t, { continueArtist: Boolean(selectedArtist) })} aria-label={`Play ${t.title}`}><Play /></button>
              <button className="ib" onClick={() => enqueue(t)} disabled={queued} aria-label={queued ? `${t.title} is in your queue` : `Add ${t.title} to queue`}>{queued ? <Check /> : <ListPlus />}</button>
            </li>
          );
        })}</ol>
      </div>
      <Journey
        past="Explore the sounds and artists that have shaped the scene, from familiar favourites to lasting classics."
        future="Every search can lead somewhere new. Build a queue, press play and make room for tomorrow's favourites."
      />
    </>
  );
}
