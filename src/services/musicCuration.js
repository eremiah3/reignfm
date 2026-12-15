export function diversifyByArtist(tracks, limit = 8) {
  const artists = new Map();
  tracks.forEach((track) => {
    const key = String(track.artistKey || track.artist || track.id).toLowerCase().trim();
    const group = artists.get(key) || [];
    group.push(track);
    artists.set(key, group);
  });

  const curated = [];
  while (curated.length < limit && artists.size) {
    for (const [artist, group] of artists) {
      if (curated.length >= limit) break;
      curated.push(group.shift());
      if (!group.length) artists.delete(artist);
    }
  }
  return curated;
}
