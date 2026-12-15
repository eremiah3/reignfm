import test from 'node:test';
import assert from 'node:assert/strict';
import { locationFallbackMessage, requestApproximatePosition, reverseGeocode } from './location.js';

test('location requests use a low-precision position and round coordinates', async () => {
  let options;
  const geolocation = {
    getCurrentPosition(resolve, reject, requestOptions) {
      options = requestOptions;
      resolve({ coords: { latitude: 6.52437, longitude: 3.37921 } });
    },
  };

  assert.deepEqual(await requestApproximatePosition(geolocation), { latitude: 6.52, longitude: 3.38 });
  assert.equal(options.enableHighAccuracy, false);
  assert.equal(options.timeout, 8000);
});

test('location requests reject invalid coordinates and unavailable geolocation', async () => {
  await assert.rejects(
    requestApproximatePosition({ getCurrentPosition(resolve) { resolve({ coords: { latitude: NaN, longitude: 1 } }); } }),
    { message: 'LOCATION_INVALID' }
  );
  await assert.rejects(requestApproximatePosition(null), { message: 'LOCATION_UNAVAILABLE' });
  assert.match(locationFallbackMessage({ code: 1 }), /permission was declined/i);
});

test('reverse geocoding returns place names and surfaces HTTP errors', async () => {
  let requestUrl;
  const place = await reverseGeocode(
    { latitude: 6.52, longitude: 3.38 },
    async (url) => {
      requestUrl = url;
      return { ok: true, json: async () => ({ city: 'Lagos', countryName: 'Nigeria' }) };
    }
  );

  assert.deepEqual(place, { city: 'Lagos', country: 'Nigeria' });
  assert.equal(requestUrl.searchParams.get('latitude'), '6.52');
  assert.equal(requestUrl.searchParams.get('longitude'), '3.38');
  await assert.rejects(
    reverseGeocode({ latitude: 0, longitude: 0 }, async () => ({ ok: false, status: 503 })),
    { message: 'GEOCODER_HTTP_503' }
  );
});
