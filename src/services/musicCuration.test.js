import test from 'node:test';
import assert from 'node:assert/strict';
import { diversifyByArtist } from './musicCuration.js';

test('regional curation rotates artists before repeating one', () => {
  const tracks = [
    { id: 'a1', artistKey: 'Artist A' },
    { id: 'a2', artistKey: 'Artist A' },
    { id: 'a3', artistKey: 'Artist A' },
    { id: 'b1', artistKey: 'Artist B' },
    { id: 'c1', artistKey: 'Artist C' },
  ];

  assert.deepEqual(diversifyByArtist(tracks, 4).map((track) => track.id), ['a1', 'b1', 'c1', 'a2']);
});

test('regional curation respects short pools and the requested limit', () => {
  const tracks = [{ id: 'a1', artist: 'Artist A' }, { id: 'b1', artist: 'Artist B' }];

  assert.deepEqual(diversifyByArtist(tracks, 8), tracks);
  assert.deepEqual(diversifyByArtist(tracks, 1), [tracks[0]]);
});
