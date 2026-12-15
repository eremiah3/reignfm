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

test('genre search recognizes artists in track titles despite different uploaders', async () => {
  await withCatalog([
    { ...track('uploaded-sinach-song', 2, 'Nuel'), title: 'sinach_new_song' },
    track('pop-song', 1, 'Rihanna'),
  ], async () => {
    const results = await searchCatalog('Sinach', 'GOSPEL');

    assert.equal(results.length, 1);
    assert.equal(results[0].artist, 'Sinach');
  });
});

test('artist browsing returns multiple matching tracks for one artist', async () => {
  const songs = Array.from({ length: 6 }, (_, index) => (
    track(`gospel-artist-song-${index + 1}`, 10 - index, 'Test Gospel Artist')
  ));

  await withCatalog(songs, async () => {
    const results = await browse('GOSPEL', { artistRestrictions: ['Test Gospel Artist'] });

    assert.equal(results.length, 6);
    assert.ok(results.every((song) => song.artist === 'Test Gospel Artist'));
  });
});

test('artist browsing paginates through every available track', async () => {
  const songs = Array.from({ length: 125 }, (_, index) => ({
    ...track(`artist-song-${index + 1}`, 125 - index, 'Test Artist'),
    release_date: new Date(Date.UTC(2020, 0, index + 1)).toISOString(),
  }));
  const previousFetch = globalThis.fetch;
  const offsets = [];
  globalThis.fetch = async (url) => {
    const params = new URL(url).searchParams;
    const offset = Number(params.get('offset'));
    const limit = Number(params.get('limit'));
    offsets.push(offset);
    return {
      ok: true,
      json: async () => ({ data: songs.slice(offset, offset + limit) }),
    };
  };

  try {
    const results = await browse('POP', {
      artistRestrictions: ['Test Artist'],
      includeAllArtistTracks: true,
    });

    assert.equal(results.length, 125);
    assert.equal(new Set(results.map(({ id }) => id)).size, 125);
    assert.deepEqual(offsets, [0, 50, 100]);
    assert.ok(results.every((song) => song.artist === 'Test Artist' && song.releaseDate));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('artist playback reuses the full catalog when it needs another track', async () => {
  const songs = [
    track('replay-song-a', 2, 'Replay Artist'),
    track('replay-song-b', 1, 'Replay Artist'),
  ];
  const previousFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    return { ok: true, json: async () => ({ data: songs }) };
  };

  try {
    const result = await pickTrack('POP', {
      ids: songs.map(({ id }) => id),
      keys: [],
    }, new Set(), {
      artistRestrictions: ['Replay Artist'],
      includeAllArtistTracks: true,
    });

    assert.equal(result.id, 'replay-song-a');
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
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
