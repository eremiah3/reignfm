const BIG_DATA_CLOUD_REVERSE_GEOCODE = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

export async function requestApproximatePosition(geolocation = globalThis.navigator?.geolocation) {
  if (!geolocation?.getCurrentPosition) {
    throw new Error('LOCATION_UNAVAILABLE');
  }

  const position = await new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      maximumAge: 300000,
      timeout: 8000,
    });
  });
  const { latitude, longitude } = position.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('LOCATION_INVALID');
  }

  return {
    latitude: Number(latitude.toFixed(2)),
    longitude: Number(longitude.toFixed(2)),
  };
}

export async function reverseGeocode(position, fetcher = globalThis.fetch) {
  if (typeof fetcher !== 'function') throw new Error('GEOCODER_UNAVAILABLE');
  const url = new URL(BIG_DATA_CLOUD_REVERSE_GEOCODE);
  url.searchParams.set('latitude', String(position.latitude));
  url.searchParams.set('longitude', String(position.longitude));
  url.searchParams.set('localityLanguage', 'en');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetcher(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`GEOCODER_HTTP_${response.status}`);
    const result = await response.json();
    const city = result.city || result.locality || result.localityInfo?.administrative?.[0]?.name || '';
    const country = result.countryName || '';
    if (!city && !country) throw new Error('GEOCODER_EMPTY');
    return { city, country };
  } finally {
    clearTimeout(timeout);
  }
}

export function locationFallbackMessage(error) {
  if (error?.code === 1) return 'Location permission was declined. Lagos is shown as the station reference.';
  if (error?.code === 2 || error?.code === 3 || error?.message === 'LOCATION_UNAVAILABLE') {
    return 'Your location is unavailable. Lagos is shown as the station reference.';
  }
  return 'Your location could not be detected. Lagos is shown as the station reference.';
}
