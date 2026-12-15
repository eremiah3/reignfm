import { useEffect, useState } from 'react';
import { CATEGORIES } from '../config/artists';
import { DEFAULT_REGIONAL_COLLECTIONS } from '../config/regions';
import {
  firebaseReady,
  readAdminRegionalCatalog,
  writeRadioStation,
  writeRegionalCollection,
} from '../services/firebase';

const lines = (value) => value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
const slug = (value) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90);
const csv = (items = []) => items.join('\n');
const mergeCollections = (remote) => {
  const collections = new Map(DEFAULT_REGIONAL_COLLECTIONS.map((item) => [item.id, item]));
  remote.forEach((item) => collections.set(item.id, { ...collections.get(item.id), ...item }));
  return [...collections.values()];
};
const makeCollectionDraft = (item) => ({
  id: item?.id || '',
  city: item?.city || '',
  country: item?.country || '',
  longitude: item?.coordinates?.[0] ?? '',
  latitude: item?.coordinates?.[1] ?? '',
  category: item?.category || 'GLOBAL',
  genres: csv(item?.genres),
  artists: csv(item?.artists),
  description: item?.description || '',
  enabled: item?.enabled !== false,
});
const makeStationDraft = (item) => ({
  id: item?.id || '',
  name: item?.name || '',
  city: item?.city || '',
  country: item?.country || '',
  regionId: item?.regionId || '',
  longitude: item?.coordinates?.[0] ?? '',
  latitude: item?.coordinates?.[1] ?? '',
  streamUrl: item?.streamUrl || '',
  stationUrl: item?.stationUrl || '',
  genres: csv(item?.genres),
  verified: item?.verified === true,
  enabled: item?.enabled === true,
});

function coordinate(value, min, max) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}

function secureUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export default function AdminRegionalCatalog() {
  const [collections, setCollections] = useState(DEFAULT_REGIONAL_COLLECTIONS);
  const [stations, setStations] = useState([]);
  const [collectionDraft, setCollectionDraft] = useState(() => makeCollectionDraft(DEFAULT_REGIONAL_COLLECTIONS[0]));
  const [stationDraft, setStationDraft] = useState(() => makeStationDraft());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    readAdminRegionalCatalog().then((catalog) => {
      if (!active) return;
      const merged = mergeCollections(catalog.collections);
      setCollections(merged);
      setStations(catalog.stations);
      setCollectionDraft(makeCollectionDraft(merged[0]));
    }).catch((reason) => {
      if (active) setError(`Could not load the regional catalogue: ${reason.message || 'permission denied'}`);
    });
    return () => { active = false; };
  }, []);

  const saveCollection = async (event) => {
    event.preventDefault();
    const longitude = coordinate(collectionDraft.longitude, -180, 180);
    const latitude = coordinate(collectionDraft.latitude, -90, 90);
    if (!collectionDraft.city.trim() || !collectionDraft.country.trim() || longitude === null || latitude === null) {
      setError('Enter a city, country and valid longitude/latitude for this collection.');
      setNotice('');
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(CATEGORIES, collectionDraft.category)) {
      setError('Choose a supported music category.');
      setNotice('');
      return;
    }

    const id = collectionDraft.id || slug(`${collectionDraft.city}-${collectionDraft.country}`);
    if (!id) {
      setError('The city and country must produce a valid collection identifier.');
      setNotice('');
      return;
    }
    const record = {
      city: collectionDraft.city.trim(),
      country: collectionDraft.country.trim(),
      coordinates: [longitude, latitude],
      category: collectionDraft.category,
      genres: lines(collectionDraft.genres),
      artists: lines(collectionDraft.artists),
      description: collectionDraft.description.trim(),
      enabled: collectionDraft.enabled,
    };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await writeRegionalCollection(id, record);
      const saved = { id, ...record };
      setCollections((current) => mergeCollections([...current.filter((item) => item.id !== id), saved]));
      setCollectionDraft(makeCollectionDraft(saved));
      setNotice(`${saved.city}, ${saved.country} was saved. Disabled collections are omitted from public discovery.`);
    } catch (reason) {
      setError(`The collection could not be saved: ${reason.message || 'check Firebase permissions and try again'}`);
    } finally {
      setBusy(false);
    }
  };

  const saveStation = async (event) => {
    event.preventDefault();
    const longitude = coordinate(stationDraft.longitude, -180, 180);
    const latitude = coordinate(stationDraft.latitude, -90, 90);
    if (!stationDraft.name.trim() || !stationDraft.city.trim() || !stationDraft.country.trim() || !stationDraft.regionId
      || longitude === null || latitude === null) {
      setError('Enter the station name, related collection, location and valid coordinates.');
      setNotice('');
      return;
    }
    if (!secureUrl(stationDraft.streamUrl) || !secureUrl(stationDraft.stationUrl)) {
      setError('Station stream and website must use HTTPS.');
      setNotice('');
      return;
    }
    if (stationDraft.enabled && !stationDraft.verified) {
      setError('A station must be verified before it can appear publicly.');
      setNotice('');
      return;
    }

    const id = stationDraft.id || slug(`${stationDraft.city}-${stationDraft.name}`);
    if (!id) {
      setError('The city and station name must produce a valid station identifier.');
      setNotice('');
      return;
    }
    const record = {
      name: stationDraft.name.trim(),
      city: stationDraft.city.trim(),
      country: stationDraft.country.trim(),
      regionId: stationDraft.regionId,
      coordinates: [longitude, latitude],
      streamUrl: stationDraft.streamUrl.trim(),
      stationUrl: stationDraft.stationUrl.trim(),
      genres: lines(stationDraft.genres),
      verified: stationDraft.verified,
      enabled: stationDraft.verified && stationDraft.enabled,
    };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await writeRadioStation(id, record);
      const saved = { id, ...record };
      setStations((current) => [...current.filter((item) => item.id !== id), saved]);
      setStationDraft(makeStationDraft(saved));
      setNotice(`${saved.name} was saved${saved.enabled ? ' as a verified listing' : ' as an unpublished draft'}.`);
    } catch (reason) {
      setError(`The station could not be saved: ${reason.message || 'check Firebase permissions and try again'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!firebaseReady) {
    return (
      <section className="admin-catalog">
        <h2>Regional collections and stations</h2>
        <p>Configure Firebase before managing published regional content.</p>
      </section>
    );
  }

  return (
    <section className="admin-catalog">
      <div className="admin-catalog-heading">
        <div><p className="page-kicker">Global radio</p><h2>Regional collections & verified stations</h2></div>
        <p>Only publish stations after confirming their stream, ownership and permission to list and play it.</p>
      </div>
      {error && <p className="admin-message is-error" role="alert">{error}</p>}
      {notice && <p className="admin-message" role="status">{notice}</p>}

      <details className="admin-catalog-panel" open>
        <summary>Curated regional music collections</summary>
        <div className="admin-catalog-layout">
          <div className="admin-catalog-list" aria-label="Regional collections">
            {collections.map((item) => (
              <button
                type="button"
                key={item.id}
                className={collectionDraft.id === item.id ? 'is-selected' : ''}
                onClick={() => { setCollectionDraft(makeCollectionDraft(item)); setError(''); }}
              >
                {item.city}, {item.country}<small>{item.enabled === false ? 'Disabled' : 'Published'}</small>
              </button>
            ))}
            <button type="button" onClick={() => setCollectionDraft(makeCollectionDraft())}>Add a region</button>
          </div>
          <form className="admin-catalog-form" onSubmit={saveCollection}>
            <div className="admin-slot-fields">
              <label>City<input value={collectionDraft.city} onChange={(event) => setCollectionDraft({ ...collectionDraft, city: event.target.value })} required /></label>
              <label>Country<input value={collectionDraft.country} onChange={(event) => setCollectionDraft({ ...collectionDraft, country: event.target.value })} required /></label>
              <label>Longitude<input type="number" step="any" min="-180" max="180" value={collectionDraft.longitude} onChange={(event) => setCollectionDraft({ ...collectionDraft, longitude: event.target.value })} required /></label>
              <label>Latitude<input type="number" step="any" min="-90" max="90" value={collectionDraft.latitude} onChange={(event) => setCollectionDraft({ ...collectionDraft, latitude: event.target.value })} required /></label>
              <label>Music category<select value={collectionDraft.category} onChange={(event) => setCollectionDraft({ ...collectionDraft, category: event.target.value })}>{Object.keys(CATEGORIES).map((category) => <option key={category}>{category}</option>)}</select></label>
              <label>Genres (one per line)<textarea rows="3" value={collectionDraft.genres} onChange={(event) => setCollectionDraft({ ...collectionDraft, genres: event.target.value })} /></label>
              <label className="admin-wide">Featured artists (one per line)<textarea rows="3" value={collectionDraft.artists} onChange={(event) => setCollectionDraft({ ...collectionDraft, artists: event.target.value })} /></label>
              <label className="admin-wide">Description<textarea rows="3" maxLength="600" value={collectionDraft.description} onChange={(event) => setCollectionDraft({ ...collectionDraft, description: event.target.value })} /></label>
              <label className="admin-checkbox admin-wide"><input type="checkbox" checked={collectionDraft.enabled} onChange={(event) => setCollectionDraft({ ...collectionDraft, enabled: event.target.checked })} /> Publish this collection</label>
            </div>
            <button className="pill" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save collection'}</button>
          </form>
        </div>
      </details>

      <details className="admin-catalog-panel">
        <summary>Verified radio stations</summary>
        <div className="admin-catalog-layout">
          <div className="admin-catalog-list" aria-label="Radio stations">
            {stations.map((station) => (
              <button
                type="button"
                key={station.id}
                className={stationDraft.id === station.id ? 'is-selected' : ''}
                onClick={() => { setStationDraft(makeStationDraft(station)); setError(''); }}
              >
                {station.name}<small>{station.verified && station.enabled ? 'Verified & public' : 'Draft / disabled'}</small>
              </button>
            ))}
            <button type="button" onClick={() => setStationDraft(makeStationDraft())}>Add a station</button>
          </div>
          <form className="admin-catalog-form" onSubmit={saveStation}>
            <div className="admin-slot-fields">
              <label>Station name<input value={stationDraft.name} onChange={(event) => setStationDraft({ ...stationDraft, name: event.target.value })} required /></label>
              <label>City<input value={stationDraft.city} onChange={(event) => setStationDraft({ ...stationDraft, city: event.target.value })} required /></label>
              <label>Country<input value={stationDraft.country} onChange={(event) => setStationDraft({ ...stationDraft, country: event.target.value })} required /></label>
              <label>Related collection<select required value={stationDraft.regionId} onChange={(event) => {
                const region = collections.find((item) => item.id === event.target.value);
                setStationDraft({
                  ...stationDraft,
                  regionId: event.target.value,
                  city: region?.city || stationDraft.city,
                  country: region?.country || stationDraft.country,
                  longitude: region?.coordinates?.[0] ?? stationDraft.longitude,
                  latitude: region?.coordinates?.[1] ?? stationDraft.latitude,
                });
              }}><option value="">Choose a collection</option>{collections.map((region) => <option key={region.id} value={region.id}>{region.city}, {region.country}</option>)}</select></label>
              <label>Longitude<input type="number" step="any" min="-180" max="180" value={stationDraft.longitude} onChange={(event) => setStationDraft({ ...stationDraft, longitude: event.target.value })} required /></label>
              <label>Latitude<input type="number" step="any" min="-90" max="90" value={stationDraft.latitude} onChange={(event) => setStationDraft({ ...stationDraft, latitude: event.target.value })} required /></label>
              <label className="admin-wide">HTTPS stream URL<input type="url" value={stationDraft.streamUrl} onChange={(event) => setStationDraft({ ...stationDraft, streamUrl: event.target.value })} required /></label>
              <label className="admin-wide">Official station website<input type="url" value={stationDraft.stationUrl} onChange={(event) => setStationDraft({ ...stationDraft, stationUrl: event.target.value })} required /></label>
              <label className="admin-wide">Genres (one per line)<textarea rows="2" value={stationDraft.genres} onChange={(event) => setStationDraft({ ...stationDraft, genres: event.target.value })} /></label>
              <label className="admin-checkbox admin-wide"><input type="checkbox" checked={stationDraft.verified} onChange={(event) => setStationDraft({ ...stationDraft, verified: event.target.checked, enabled: event.target.checked && stationDraft.enabled })} /> I have confirmed the station owns or is authorized to share this stream and its listing.</label>
              <label className="admin-checkbox admin-wide"><input type="checkbox" checked={stationDraft.enabled} disabled={!stationDraft.verified} onChange={(event) => setStationDraft({ ...stationDraft, enabled: event.target.checked })} /> Publish this verified station</label>
            </div>
            <button className="pill" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save station'}</button>
          </form>
        </div>
      </details>
    </section>
  );
}
