import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import '../styles/globe.css';

const MAPTILER_KEY = import.meta.env.VITE_MAPTILER_KEY?.trim() || '';
const MAPTILER_STYLE = MAPTILER_KEY
  ? `https://api.maptiler.com/maps/satellite/style.json?key=${encodeURIComponent(MAPTILER_KEY)}`
  : '';
const FALLBACK_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

function collection(locations, visitorLocation, stations) {
  const features = locations
    .filter((location) => location.enabled !== false)
    .map((location) => ({
      type: 'Feature',
      properties: { id: location.id, name: location.city, kind: 'region' },
      geometry: { type: 'Point', coordinates: location.coordinates },
    }));

  stations
    .filter((station) => station.verified && station.enabled)
    .forEach((station) => {
      features.push({
        type: 'Feature',
        properties: { id: station.id, regionId: station.regionId, name: station.name, kind: 'station' },
        geometry: { type: 'Point', coordinates: station.coordinates },
      });
    });

  if (visitorLocation) {
    features.push({
      type: 'Feature',
      properties: { id: 'visitor-location', name: 'You', kind: 'visitor' },
      geometry: {
        type: 'Point',
        coordinates: [visitorLocation.longitude, visitorLocation.latitude],
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

export default function GlobeMap({
  className = '',
  locations = [],
  stations = [],
  selectedId = '',
  visitorLocation = null,
  interactive = false,
  intro = false,
  onSelect,
  onReady,
  onStatus,
  globeScale = 1,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const locationsRef = useRef(locations);
  const stationsRef = useRef(stations);
  const visitorRef = useRef(visitorLocation);
  const onSelectRef = useRef(onSelect);
  const onReadyRef = useRef(onReady);
  const onStatusRef = useRef(onStatus);
  const [status, setStatus] = useState('loading');
  const [mapStyle, setMapStyle] = useState(MAPTILER_KEY ? 'satellite' : 'streets');

  locationsRef.current = locations;
  stationsRef.current = stations;
  visitorRef.current = visitorLocation;
  onSelectRef.current = onSelect;
  onReadyRef.current = onReady;
  onStatusRef.current = onStatus;

  useEffect(() => {
    onStatusRef.current?.(status, mapStyle);
  }, [status, mapStyle]);

  useEffect(() => {
    if (!containerRef.current || typeof window === 'undefined') {
      setStatus('unavailable');
      return undefined;
    }

    let disposed = false;
    let styleLoaded = false;
    let fallbackStarted = false;
    let map;
    const loadingTimeout = window.setTimeout(() => {
      if (!styleLoaded) setStatus('unavailable');
    }, 14000);

    let resizeObserver;
    let resizeFrame;

    import('maplibre-gl').then(({ Map: MapLibreMap, NavigationControl, setWorkerUrl }) => {
      if (disposed || !containerRef.current) return;

      try {
        setWorkerUrl(maplibreWorkerUrl);
        const adjustedZoom = (intro ? 0.75 : 1.1) * globeScale;

        map = new MapLibreMap({
          container: containerRef.current,
          style: MAPTILER_STYLE || FALLBACK_STYLE,
          center: intro ? [10, 14] : [15, 20],
          zoom: adjustedZoom,
          minZoom: 0.6,
          maxZoom: 8,
          pitch: 0,
          projection: { type: 'globe' },
          interactive,
          scrollZoom: false,
          attributionControl: true,
          renderWorldCopies: false,
        });
      } catch (error) {
        console.error('The REIGNFM globe could not initialize.', error);
        window.clearTimeout(loadingTimeout);
        setStatus('unavailable');
        return;
      }

      mapRef.current = map;
      onReadyRef.current?.(map);

      const addRegionalLayers = () => {
        if (!map.getSource('reignfm-regions')) {
          map.addSource('reignfm-regions', {
            type: 'geojson',
            data: collection(locationsRef.current, visitorRef.current, stationsRef.current),
          });
        } else {
          map.getSource('reignfm-regions').setData(collection(locationsRef.current, visitorRef.current, stationsRef.current));
        }

        if (!map.getLayer('reignfm-region-points')) {
          map.addLayer({
            id: 'reignfm-region-points',
            type: 'circle',
            source: 'reignfm-regions',
            paint: {
              'circle-color': [
                'case',
                ['==', ['get', 'kind'], 'visitor'],
                '#f3d37a',
                ['==', ['get', 'kind'], 'station'],
                '#5eead4',
                '#e52b36',
              ],
              'circle-radius': [
                'case',
                ['==', ['get', 'id'], selectedId || ''],
                8,
                ['==', ['get', 'regionId'], selectedId || ''],
                7,
                ['==', ['get', 'kind'], 'visitor'],
                7,
                ['==', ['get', 'kind'], 'station'],
                6,
                5,
              ],
              'circle-stroke-color': '#fff5e9',
              'circle-stroke-width': 2,
              'circle-blur': 0.2,
            },
          });
        }

        if (!map.getLayer('reignfm-region-labels')) {
          map.addLayer({
            id: 'reignfm-region-labels',
            type: 'symbol',
            source: 'reignfm-regions',
            layout: {
              'text-field': ['get', 'name'],
              'text-font': ['Noto Sans Regular'],
              'text-size': 11,
              'text-offset': [0, 1.4],
              'text-allow-overlap': false,
            },
            paint: {
              'text-color': '#fff8ef',
              'text-halo-color': 'rgba(14, 18, 27, 0.9)',
              'text-halo-width': 1.5,
            },
          });
        }
      };

      const onStyleLoad = () => {
        styleLoaded = true;
        window.clearTimeout(loadingTimeout);
        map.setProjection({ type: 'globe' });
        addRegionalLayers();
        setMapStyle(MAPTILER_KEY && !fallbackStarted ? 'satellite' : 'streets');
        setStatus('ready');
        if (intro && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
          map.easeTo({ bearing: 18, duration: 24000 });
        }
      };

      const onError = () => {
        if (MAPTILER_KEY && !fallbackStarted && !styleLoaded) {
          fallbackStarted = true;
          setMapStyle('fallback');
          setStatus('loading-fallback');
          map.setStyle(FALLBACK_STYLE);
        } else if (styleLoaded && !MAPTILER_KEY) {
          setStatus('degraded');
        } else if (!styleLoaded && !MAPTILER_KEY) {
          setStatus('unavailable');
        }
      };

      const onMapClick = (event) => {
        if (!map.getLayer('reignfm-region-points')) return;
        const feature = map.queryRenderedFeatures(event.point, { layers: ['reignfm-region-points'] })[0];
        if (!feature || !['region', 'station'].includes(feature.properties?.kind)) return;
        const regionId = feature.properties.kind === 'station' ? feature.properties.regionId : feature.properties.id;
        const location = locationsRef.current.find((item) => item.id === regionId);
        if (location) onSelectRef.current?.(location);
      };

      const onPointerMove = (event) => {
        if (!map.getLayer('reignfm-region-points')) return;
        const feature = map.queryRenderedFeatures(event.point, { layers: ['reignfm-region-points'] })[0];
        map.getCanvas().style.cursor = ['region', 'station'].includes(feature?.properties?.kind) ? 'pointer' : '';
      };

      map.on('style.load', onStyleLoad);
      map.on('error', onError);
      map.on('click', onMapClick);
      map.on('mousemove', onPointerMove);
      if (interactive) map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

      resizeObserver = typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => map.resize());
      resizeObserver?.observe(containerRef.current);
      resizeFrame = requestAnimationFrame(() => map.resize());
    }).catch((error) => {
      if (disposed) return;
      console.error('MapLibre GL JS could not be loaded.', error);
      window.clearTimeout(loadingTimeout);
      setStatus('unavailable');
    });

    return () => {
      disposed = true;
      window.clearTimeout(loadingTimeout);
      resizeObserver?.disconnect();
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      map?.remove();
      mapRef.current = null;
    };
  }, [interactive, intro]);

  useEffect(() => {
    if (intro && status === 'ready') mapRef.current?.setZoom(0.75 * globeScale);
  }, [globeScale, intro, status]);

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource('reignfm-regions');
    if (source) source.setData(collection(locations, visitorLocation, stations));
    if (map?.getLayer('reignfm-region-points')) {
      map.setPaintProperty('reignfm-region-points', 'circle-radius', [
        'case',
        ['==', ['get', 'id'], selectedId || ''],
        8,
        ['==', ['get', 'regionId'], selectedId || ''],
        7,
        ['==', ['get', 'kind'], 'visitor'],
        7,
        ['==', ['get', 'kind'], 'station'],
        6,
        5,
      ]);
    }
  }, [locations, stations, visitorLocation, selectedId, status]);

  return (
    <div className={`globe-map${className ? ` ${className}` : ''}`} data-status={status}>
      <div
        ref={containerRef}
        className="globe-map-canvas"
        role={interactive ? 'application' : 'img'}
        aria-label={interactive ? 'Interactive 3D globe with regional music collections' : '3D globe showing the world'}
      />
      {status !== 'ready' && (
        <div className="globe-map-status" role="status">
          {status === 'unavailable'
            ? 'The 3D globe is unavailable here. Choose a location from the list.'
            : status === 'degraded'
              ? 'Map imagery is temporarily unavailable. Choose a location from the list.'
            : status === 'loading-fallback'
              ? 'Satellite imagery is unavailable. Loading the accessible map view…'
              : 'Connecting to the REIGNFM globe…'}
        </div>
      )}
      <span className="globe-map-credit" aria-live="polite">
        {mapStyle === 'satellite' ? 'Satellite imagery · MapTiler' : 'Map data · OpenFreeMap / OpenStreetMap'}
      </span>
    </div>
  );
}
