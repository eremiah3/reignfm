import { useEffect, useState } from 'react';

const STOCK = {
  hero: 'photo-1524368535928-5b5e00ddc76b',
  'power-of-music-in-our-culture': 'photo-1516280440614-37939bbacd81',
  about: 'photo-1598488035139-bdbb2231ce04',
  'genre-afrobeats': 'photo-1501386761578-eac5c94b800a',
  'genre-gospel': 'photo-1508997449629-303059a039c0',
  'genre-oldschool': 'photo-1461360228754-6e81c478b882',
  'genre-pop': 'photo-1524368535928-5b5e00ddc76b',
  'listen-hero': 'photo-1470225620780-dba8ba36b745',
  'discover-hero': 'photo-1516280440614-37939bbacd81',
  'news-hero': 'photo-1506157786151-b8491531f063',
  'entertainment-hero': 'photo-1483412033650-1015ddeb83d1',
  'top-stories-hero': 'photo-1504711439569-e337947aa5e6',
  'culture-lifestyle-hero': 'photo-1516280440614-37939bbacd81',
  'technology-hero': 'photo-1518770660439-4636190af475',
  'business-economy-hero': 'photo-1556761175-5973dc0f32e7',
  'sports-hero': 'photo-1461896836934-ffe608ba8e31',
  'people-society-hero': 'photo-1522202176988-66273c2fd55f',
  'world-news-hero': 'photo-1504198354777-68137e6ef3ee',
  'about-hero': 'photo-1598488035139-bdbb2231ce04',
  'community-hero': 'photo-1514525253161-7a46d19cd819',
  'advertise-hero': 'photo-1492684223066-81342ee5ff30',
  'contact-hero': 'photo-1516280440614-37939bbacd81',
};

const stockUrl = (name) => STOCK[name]
  ? `https://images.unsplash.com/${STOCK[name]}?auto=format&fit=crop&w=1800&q=85`
  : `https://images.unsplash.com/${STOCK['news-hero']}?auto=format&fit=crop&w=1800&q=85`;

export default function Photo({ name, alt = '', className = '', src, useStockFallback = true }) {
  const [fallback, setFallback] = useState(false);
  const [broken, setBroken] = useState(false);
  const source = typeof src === 'string' && (src.startsWith('https://') || src.startsWith('/images/')) ? src : null;
  const primary = source || `/images/${name}.jpg`;
  const backup = stockUrl(name);

  useEffect(() => {
    setFallback(false);
    setBroken(false);
  }, [name, src, useStockFallback]);

  const handleError = () => {
    if (!fallback && useStockFallback && backup && primary !== backup) setFallback(true);
    else setBroken(true);
  };

  return (
    <div className={`ph ${className}`}>
      {!broken && (fallback ? backup : primary) && (
        <img
          src={fallback ? backup : primary}
          alt={alt}
          loading={name.endsWith('-hero') || name === 'hero' ? 'eager' : 'lazy'}
          decoding="async"
          onError={handleError}
        />
      )}
    </div>
  );
}
