import { useCallback, useEffect, useRef, useState } from 'react';
import { Globe2, LocateFixed, MapPin, Play, Radio, RotateCcw } from 'lucide-react';
import { DEFAULT_REGIONAL_COLLECTIONS, VERIFIED_RADIO_STATIONS } from '../config/regions';
import { usePlayer } from '../context/PlayerContext';
import { browse } from '../services/audius';
import { diversifyByArtist } from '../services/musicCuration';
import { locationFallbackMessage, requestApproximatePosition, reverseGeocode } from '../services/location';
import { watchRegionalCatalog } from '../services/firebase';
import GlobeMap from './GlobeMap';
import { Art } from './Player';

export default function GlobalRadioExplorer() {
  const mapRef = useRef(null);
  const [locations, setLocations] = useState(DEFAULT_REGIONAL_COLLECTIONS);
  const [stations, setStations] = useState(VERIFIED_RADIO_STATIONS);
  const [selected, setSelected] = useState(DEFAULT_REGIONAL_COLLECTIONS[0]);
  const [visitorLocation, setVisitorLocation] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [tracksError, setTracksError] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');
  const { playTrack, phase, track } = usePlayer();

  useEffect(() => {
    let active = true;
    let unsubscribe;
    watchRegionalCatalog(
      (catalog) => {
        if (!active) return;
        const merged = new Map(DEFAULT_REGIONAL_COLLECTIONS.map((location) => [location.id, location]));
        catalog.collections.forEach((location) => {
          merged.set(location.id, { ...merged.get(location.id), ...location });
        });
        const published = [...merged.values()].filter((location) => location.enabled !== false);
        const publishedIds = new Set(published.map((location) => location.id));
        setLocations(published);
        setStations(catalog.stations.filter((station) => (
          station.verified && station.enabled && publishedIds.has(station.regionId)
        )));
        setSelected((current) => published.find((location) => location.id === current?.id) || published[0] || null);
      },
      () => {
        if (active) setTracksError('Regional listings are temporarily unavailable. Built-in curated collections remain available.');
      }
    ).then((stop) => {
      if (active) unsubscribe = stop;
      else stop();
    }).catch(() => {
      if (active) setTracksError('Regional listings are temporarily unavailable. Built-in curated collections remain available.');
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const handleSelect = useCallback((location) => {
    setSelected(location);
    setTracks([]);
    setTracksError('');
    mapRef.current?.flyTo({
      center: location.coordinates,
      zoom: 1.8,
      duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 900,
    });
  }, []);

  const exploreCollection = async () => {
    setLoadingTracks(true);
    setTracksError('');
    try {
      const results = await browse(selected.category, {
        mood: 'hits',
        artistRestrictions: selected.artists,
      });
      setTracks(diversifyByArtist(results, 8));
      if (!results.length) setTracksError(`No playable catalog tracks were found for ${selected.city} yet.`);
    } catch (error) {
      setTracksError(error.message === 'NO_ELIGIBLE_ARTISTS' || error.message === 'EMPTY_POOL'
        ? `No playable catalog tracks were found for ${selected.city} yet.`
        : 'The regional collection could not load. Check your connection and try again.');
    } finally {
      setLoadingTracks(false);
    }
  };

  const locateListener = async () => {
    setLocating(true);
    setLocationNotice('');
    try {
      const position = await requestApproximatePosition();
      setVisitorLocation(position);
      mapRef.current?.flyTo({
        center: [position.longitude, position.latitude],
        zoom: 2,
        duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 1100,
      });
      try {
        const place = await reverseGeocode(position);
        setLocationNotice(`Your approximate location: ${[place.city, place.country].filter(Boolean).join(', ')}. Coordinates are not saved.`);
      } catch {
        setLocationNotice('Your approximate location is shown on the globe. City lookup failed; coordinates are not saved.');
      }
    } catch (error) {
      setLocationNotice(locationFallbackMessage(error));
    } finally {
      setLocating(false);
    }
  };

  const returnToGlobe = () => {
    setSelected(null);
    setTracks([]);
    setTracksError('');
    mapRef.current?.flyTo({
      center: [15, 20],
      zoom: 1.1,
      duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 900,
    });
  };

  const selectedStations = selected
    ? stations.filter((station) => station.regionId === selected.id && station.verified && station.enabled)
    : [];

  return (
    <section className="global-radio" id="global-radio" aria-labelledby="global-radio-title">
      <header className="global-radio-heading">
        <p className="global-radio-kicker"><Globe2 aria-hidden="true" /> THE WORLD HAS A SOUND</p>
        <h2 id="global-radio-title">Discover yours on <span>REIGNFM.</span></h2>
        <p>Explore curated regional music collections. Each destination is a collection, not a claim that a local live broadcast is available.</p>
      </header>

      <div className="global-radio-layout">
        <div className="global-radio-map-panel">
          <div className="global-radio-map-toolbar">
            <span><i className="global-radio-live-dot" /> Global sound map</span>
            <button type="button" className="global-radio-locate" onClick={locateListener} disabled={locating}>
              <LocateFixed aria-hidden="true" /> {locating ? 'Finding location…' : 'Locate me'}
            </button>
          </div>
          <GlobeMap
            className="global-radio-map"
            locations={locations}
            stations={stations}
            selectedId={selected?.id || ''}
            visitorLocation={visitorLocation}
            interactive
            onSelect={handleSelect}
            onReady={(map) => { mapRef.current = map; }}
          />
          {locationNotice && <p className="global-radio-location-note" role="status">{locationNotice}</p>}
          <div className="global-radio-location-list" aria-label="Available regional collections">
            {locations.map((location) => (
              <button
                type="button"
                key={location.id}
                className={selected?.id === location.id ? 'is-selected' : ''}
                aria-pressed={selected?.id === location.id}
                onClick={() => handleSelect(location)}
              >
                <MapPin aria-hidden="true" />
                <span>{location.city}<small>{location.country}</small></span>
              </button>
            ))}
          </div>
        </div>

        <aside className="global-radio-detail" aria-live="polite">
          {selected ? (
            <>
              <p className="global-radio-kicker"><MapPin aria-hidden="true" /> REGIONAL SOUND COLLECTION</p>
              <h3>{selected.city}<span>, {selected.country}</span></h3>
              <p className="global-radio-description">{selected.description}</p>
              <div className="global-radio-genres">
                {selected.genres.map((genre) => <span key={genre}>{genre}</span>)}
              </div>
              <div className="global-radio-artists">
                <strong>Featured artists</strong>
                <p>{selected.artists.join(' · ')}</p>
              </div>
              <div className="global-radio-station">
                <Radio aria-hidden="true" />
                <div>
                  {selectedStations.length > 0 ? (
                    <>
                      <strong>Verified live radio</strong>
                      <p>Stations reviewed by REIGNFM for this location:</p>
                      {selectedStations.map((station) => {
                        const connected = track?.id === station.id && phase === 'playing';
                        const connecting = track?.id === station.id && ['loading', 'buffering'].includes(phase);
                        return (
                          <div className="global-radio-station-item" key={station.id}>
                            <span>{station.name}</span>
                            <button
                              type="button"
                              onClick={() => playTrack({
                                id: station.id,
                                title: station.name,
                                artist: `${station.city}, ${station.country}`,
                                url: station.streamUrl,
                                category: 'LIVE',
                              })}
                            >
                              {connected ? 'Connected' : connecting ? 'Connecting…' : 'Listen live'}
                            </button>
                            <a href={station.stationUrl} target="_blank" rel="noreferrer">Station site</a>
                          </div>
                        );
                      })}
                    </>
                  ) : (
                    <>
                      <strong>No verified live station listed</strong>
                      <p>This is a curated music collection, not a verified local radio broadcast.</p>
                    </>
                  )}
                </div>
              </div>
              <div className="global-radio-actions">
                <button className="global-radio-play" type="button" onClick={exploreCollection} disabled={loadingTracks}>
                  {loadingTracks ? 'Loading collection…' : 'Explore this collection'} <Play aria-hidden="true" />
                </button>
                <button className="global-radio-reset" type="button" onClick={returnToGlobe}>
                  <RotateCcw aria-hidden="true" /> Return to globe
                </button>
              </div>
              {tracksError && <p className="global-radio-error" role="alert">{tracksError}</p>}
              {tracks.length > 0 && (
                <ol className="global-radio-tracks">
                  {tracks.map((item) => {
                    const isPlaying = track?.id === item.id && phase === 'playing';
                    return (
                      <li key={item.id}>
                        <Art track={item} />
                        <span><strong>{item.title}</strong><small>{item.artist}</small></span>
                        <button type="button" onClick={() => playTrack(item)} aria-label={`${isPlaying ? 'Play' : 'Play'} ${item.title}`}>
                          <Play aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </>
          ) : (
            <div className="global-radio-empty">
              <Globe2 aria-hidden="true" />
              <p className="global-radio-kicker">GLOBAL RADIO</p>
              <h3>Choose a place.<br />Find a sound.</h3>
              <p>Use a map marker or the location list to open a regional collection.</p>
            </div>
          )}
        </aside>
      </div>
      <p className="global-radio-legal">Regional collections are curated music selections. REIGNFM does not list a location as a live station unless the station and its stream have been verified.</p>
    </section>
  );
}
