import test from 'node:test';
import assert from 'node:assert/strict';
import { browse, pickTrack, searchCatalog } from './audius.js';

const track = (id, playCount, artist = 'Test Artist') => ({
  id,
  title: `Test song ${id}`,
  duration: 180,
  play_count: playCount,
  user: { name: artist },
  stream: { url: `https://example.test/${id}` },
});

async function withCatalog(tracks, run) {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const query = new URL(url).searchParams.get('query').toLowerCase();
    return {
      ok: true,
      json: async () => ({
        data: tracks.filter((item) => `${item.title} ${item.user?.name || ''}`.toLowerCase().includes(query)),
      }),
    };
  };
  try {
    await run();
  } finally {
    globalThis.fetch = previousFetch;
  }
}

test('track rotation replays a non-recent track after the pool is exhausted', async () => {
  await withCatalog([track('song-a', 2), track('song-b', 1)], async () => {
    const result = await pickTrack('POP', {
      ids: ['song-a', 'song-b'],
      keys: [],
    }, new Set(), { artistRestrictions: ['Test Artist'] });

    assert.equal(result.id, 'song-a');
  });
});

test('track rotation can replay a single-track pool instead of stopping', async () => {
  await withCatalog([track('only-song', 1, 'Solo Test Artist')], async () => {
    const result = await pickTrack('POP', {
      ids: ['only-song'],
      keys: [],
    }, new Set(), { artistRestrictions: ['Solo Test Artist'] });

    assert.equal(result.id, 'only-song');
  });
});

test('catalog searches stay within the selected genre', async () => {
  await withCatalog([
    track('gospel-song', 2, 'Sinach'),
    track('pop-song', 1, 'Rihanna'),
  ], async () => {
    const gospelTracks = await searchCatalog('test', 'GOSPEL');

    assert.deepEqual(gospelTracks.map(({ id }) => id), ['gospel-song']);
    assert.equal(gospelTracks[0].category, 'GOSPEL');
  });
});

test('genre search recognizes featured artists in track titles despite different uploaders', async () => {
  await withCatalog([
    { ...track('uploaded-sunmisola-song', 2, 'Nuel'), title: 'sunmisola_agbebi1661472395967' },
    track('pop-song', 1, 'Rihanna'),
  ], async () => {
    const results = await searchCatalog('Sunmisola', 'GOSPEL');

    assert.equal(results.length, 1);
    assert.equal(results[0].artist, 'Sunmisola Agbebi');
  });
});

test('artist browsing returns multiple matching tracks for one artist', async () => {
  const songs = Array.from({ length: 6 }, (_, index) => (
    track(`sunmisola-song-${index + 1}`, 10 - index, 'Sunmisola Agbebi')
  ));

  await withCatalog(songs, async () => {
    const results = await browse('GOSPEL', { artistRestrictions: ['Sunmisola Agbebi'] });

    assert.equal(results.length, 6);
    assert.ok(results.every((song) => song.artist === 'Sunmisola Agbebi'));
  });
});

test('scheduled artist restrictions are all searched instead of being randomly capped', async () => {
  const artists = Array.from({ length: 12 }, (_, index) => `Scheduled Gospel Artist ${index + 1}`);
  const songs = artists.map((artist, index) => track(`scheduled-song-${index + 1}`, index, artist));
  const previousFetch = globalThis.fetch;
  const searchedArtists = [];
  globalThis.fetch = async (url) => {
    searchedArtists.push(new URL(url).searchParams.get('query'));
    return { ok: true, json: async () => ({ data: songs }) };
  };

  try {
    await browse('GOSPEL', { artistRestrictions: artists });
  } finally {
    globalThis.fetch = previousFetch;
  }

  assert.deepEqual(searchedArtists.sort(), [...artists].sort());
});
