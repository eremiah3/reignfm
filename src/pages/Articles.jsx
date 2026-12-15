import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import NewsHeadlineCard from '../components/NewsHeadlineCard';
import PageHero, { Journey } from '../components/PageHero';
import useLatestNews from '../hooks/useLatestNews';
import usePageMeta from '../hooks/usePageMeta';

const PAGE_SIZE = 12;

const CATEGORIES = [
  { key: 'top-stories', label: 'Top Stories' },
  { key: 'news', label: 'News' },
  { key: 'entertainment', label: 'Entertainment' },
  { key: 'culture-lifestyle', label: 'Culture & Lifestyle' },
  { key: 'technology', label: 'Technology' },
  { key: 'business-economy', label: 'Business & Economy' },
  { key: 'sports', label: 'Sports' },
  { key: 'people-society', label: 'People & Society' },
  { key: 'world-news', label: 'World News' },
];

const COPY = {
  'top-stories': {
    title: 'Top Stories',
    description: 'Major local and international headlines from multiple publishers.',
    hero: 'top-stories-hero',
    alt: 'Current news stories',
    past: 'News has always travelled by word of mouth, radio and community. We keep that connection to the stories that matter most.',
    future: 'A fast-moving world deserves a live view. We refresh this feed regularly so the biggest stories find their way to you.',
  },
  news: {
    title: 'News',
    description: 'Headlines from local and international news publishers.',
    hero: 'news-hero',
    alt: 'A live music festival crowd',
    past: 'Music news has always travelled by word of mouth, radio and community. We keep that connection to the stories behind the sound.',
    future: 'A changing music scene deserves a live view. We refresh this feed regularly so new stories can find their way to you.',
  },
  entertainment: {
    title: 'Entertainment',
    description: 'The latest stories from artists, music culture and the wider entertainment scene.',
    hero: 'entertainment-hero',
    alt: 'A singer on stage at a concert',
    past: 'From classic performances to the artists who shaped a generation, entertainment is part of how we remember our culture.',
    future: 'New voices, releases and live moments are changing the scene every day. Follow the stories as they unfold.',
  },
  'culture-lifestyle': {
    title: 'Culture & Lifestyle',
    description: 'African culture, fashion, food, relationships, social trends, traditions and everyday lifestyle.',
    hero: 'culture-lifestyle-hero',
    alt: 'African culture and lifestyle',
    past: 'From tradition to style, culture is how we remember who we are and how we live each day.',
    future: 'New trends, flavours and stories are reshaping everyday life across the continent.',
  },
  technology: {
    title: 'Technology',
    description: 'AI, gadgets, startups, social media, digital innovation, apps and developments shaping the tech world.',
    hero: 'technology-hero',
    alt: 'Technology and digital innovation',
    past: 'Technology has always been part of how the culture moves, from the radio to the smartphone.',
    future: 'AI, apps and digital innovation are opening new doors for creators and entrepreneurs.',
  },
  'business-economy': {
    title: 'Business & Economy',
    description: 'Entrepreneurship, business developments, markets, jobs, brands, finance and economic updates.',
    hero: 'business-economy-hero',
    alt: 'Business and economy',
    past: 'Entrepreneurship and trade have long driven African communities forward.',
    future: 'New brands, markets and ideas are shaping the economy of tomorrow.',
  },
  sports: {
    title: 'Sports',
    description: 'Football, basketball, athletics, international competitions, Nigerian sports and major sporting personalities.',
    hero: 'sports-hero',
    alt: 'Sports and athletics',
    past: 'Sport has always united communities, from the football pitch to the athletics track.',
    future: 'Nigerian and international sport keeps producing new heroes and unforgettable moments.',
  },
  'people-society': {
    title: 'People & Society',
    description: 'Education, community stories, human-interest features, social issues and public health developments.',
    hero: 'people-society-hero',
    alt: 'People and society',
    past: 'Community stories and human-interest features have always been at the heart of the culture.',
    future: 'Inspiring people and public health developments continue to move society forward.',
  },
  'world-news': {
    title: 'World News',
    description: 'International politics, diplomacy, global affairs, major world events and developments beyond Africa.',
    hero: 'world-news-hero',
    alt: 'World news and global affairs',
    past: 'Global affairs and diplomacy have long shaped how the world connects with Africa.',
    future: 'Major world events and international developments keep the culture in global conversation.',
  },
};

export default function Articles({ section = 'news' }) {
  const navigate = useNavigate();
  const meta = COPY[section] || COPY.news;
  const [page, setPage] = useState(1);
  const { articles, pagination, loading, error } = useLatestNews(section, {
    page,
    pageSize: PAGE_SIZE,
  });

  useEffect(() => {
    setPage(1);
  }, [section]);

  usePageMeta(`${meta.title} | REIGNFM`, meta.description);

  const changeCategory = (nextCategory) => {
    setPage(1);
    navigate(nextCategory === 'news' ? '/news' : `/news/${nextCategory}`);
  };
  const pageSummary = pagination?.total
    ? `Page ${pagination.page} of ${Math.max(1, pagination.totalPages)} · ${pagination.total} headlines`
    : '';

  return (
    <>
      <PageHero eyebrow="Stories from the culture" title={meta.title} description={meta.description} image={meta.hero} alt={meta.alt} />
      <div className="page live-news-page">
        <nav className="news-category-filter" aria-label="News categories">
          {CATEGORIES.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`chip${item.key === section ? ' chip--active' : ''}`}
              aria-current={item.key === section ? 'page' : undefined}
              onClick={() => changeCategory(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        {error && <p className="notice" role={articles.length ? 'status' : 'alert'}>{error}</p>}
        {loading && articles.length === 0 && <p className="muted" role="status">Loading headlines…</p>}
        {!loading && articles.length === 0 && (
          <div className="empty">
            <h2>No current headlines found.</h2>
            <p>Check back soon for more headlines.</p>
          </div>
        )}
        {articles.length > 0 && (
          <section className="news-results" aria-label={`${meta.title} headlines`}>
            <div className="news-headline-grid">
              {articles.map((story) => <NewsHeadlineCard key={story.id} story={story} />)}
            </div>
          </section>
        )}
        {pagination && articles.length > 0 && pagination.totalPages > 1 && (
          <nav className="news-pagination" aria-label="News pages">
            <button type="button" className="pill pill--outline" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>
              <ChevronLeft aria-hidden="true" /> Previous
            </button>
            <span aria-live="polite">{pageSummary}</span>
            <button type="button" className="pill pill--outline" disabled={!pagination.hasNextPage || loading} onClick={() => setPage((value) => value + 1)}>
              Next <ChevronRight aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
      <Journey past={meta.past} future={meta.future} />
    </>
  );
}
