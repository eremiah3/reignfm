import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, ExternalLink, Link as LinkIcon, Share2 } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import ArticleBody from '../components/ArticleBody';
import NewsModal from '../components/NewsModal';
import Photo from '../components/Photo';
import usePageMeta from '../hooks/usePageMeta';
import { articlePath, decodeArticlePath, fetchArticleDetails, fetchRelatedArticles, formatNewsDate } from '../services/news';

function RelatedCard({ story, onSelect }) {
  return (
    <article className="related-story">
      <Link
        to={articlePath(story.id)}
        className="related-story-link"
        onClick={(event) => {
          event.preventDefault();
          onSelect(story);
        }}
      >
        <Photo
          name="news-hero"
          src={story.image}
          alt=""
          className="related-story-photo"
          useStockFallback={false}
        />
        <span className="cat">{story.category || 'News'}</span>
        <h3>{story.title}</h3>
        {story.date && <time dateTime={story.date.toISOString()}>{formatNewsDate(story.date)}</time>}
      </Link>
    </article>
  );
}

export default function Article({ section = 'news' }) {
  const { slug } = useParams();
  const location = useLocation();
  const articleId = useMemo(() => decodeArticlePath(slug || ''), [slug]);
  const [selectedStory, setSelectedStory] = useState(null);
  const closeStory = useCallback(() => setSelectedStory(null), []);
  const [article, setArticle] = useState(() => (
    location.state?.article?.id === articleId ? location.state.article : null
  ));
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(Boolean(articleId));
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  usePageMeta(
    article ? `${article.title} | REIGNFM` : 'Story | REIGNFM',
    article?.summary || 'Read the latest music, culture and entertainment stories on REIGNFM.'
  );

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    if (!articleId) {
      setLoading(false);
      setArticle(null);
      setError('This story link is invalid.');
      return () => { active = false; controller.abort(); };
    }

    setArticle(location.state?.article?.id === articleId ? location.state.article : null);
    setLoading(true);
    setError('');
    fetchArticleDetails(articleId, { signal: controller.signal })
      .then((result) => {
        if (!active) return;
        if (!result.article) throw new Error('This story is no longer available.');
        setArticle(result.article);
        setError(result.warning || '');
      })
      .catch((reason) => {
        if (active && reason?.name !== 'AbortError') {
          setError(reason.message || 'This story is temporarily unavailable.');
        }
      })
      .finally(() => { if (active) setLoading(false); });

    return () => {
      active = false;
      controller.abort();
    };
  }, [articleId, location.state]);

  useEffect(() => {
    if (!articleId || !article) return undefined;
    let active = true;
    const controller = new AbortController();
    fetchRelatedArticles(articleId, { pageSize: 6, signal: controller.signal })
      .then((result) => { if (active) setRelated(result.articles || []); })
      .catch((reason) => {
        if (active && reason?.name !== 'AbortError') {
          setError((message) => message || reason.message || 'Related stories could not be loaded.');
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [articleId, article?.id]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setActionMessage('Story link copied.');
    } catch {
      setActionMessage('Could not copy the story link. Please copy it from your browser address bar.');
    }
  };

  const shareStory = async () => {
    try {
      if (!navigator.share) {
        await copyLink();
        return;
      }
      await navigator.share({ title: article.title, url: window.location.href });
      setActionMessage('Story shared.');
    } catch (reason) {
      if (reason?.name !== 'AbortError') setActionMessage('The story could not be shared from this browser.');
    }
  };

  if (!articleId) {
    return (
      <section className="page article-state">
        <p className="page-kicker">REIGNFM Newsroom</p>
        <h1>Story not found</h1>
        <p>{error}</p>
        <Link className="pill" to="/news"><ArrowLeft /> Back to news</Link>
      </section>
    );
  }

  if (loading && !article) {
    return <section className="page article-state" role="status">Loading this story…</section>;
  }

  if (!article) {
    return (
      <section className="page article-state">
        <p className="page-kicker">REIGNFM Newsroom</p>
        <h1>Story unavailable</h1>
        {error && <p className="notice" role="alert">{error}</p>}
        <Link className="pill" to="/news"><ArrowLeft /> Back to news</Link>
      </section>
    );
  }

  const categoryPath = article.categoryKey && article.categoryKey !== 'news'
    ? `/news/${article.categoryKey}`
    : section === 'entertainment' ? '/news/entertainment' : '/news';

  return (
    <div className="page article-page">
      <Link className="article-back" to={categoryPath}><ArrowLeft aria-hidden="true" /> Back to {article.category || 'news'}</Link>
      {error && <p className="notice" role="status">{error}</p>}
      <article className="article-reader">
        <div className="article-reader-copy">
          <Link className="article-category" to={categoryPath}>{article.category || 'News'}</Link>
          <h1>{article.title}</h1>
          {article.summary && <p className="article-standfirst">{article.summary}</p>}
          <div className="article-meta">
            {article.byline && <span>{article.byline}</span>}
            {article.date && (
              <time dateTime={article.date.toISOString()}>
                <CalendarDays aria-hidden="true" /> {formatNewsDate(article.date)}
              </time>
            )}
            {article.readingTimeMinutes > 0 && <span>{article.readingTimeMinutes} min read</span>}
          </div>
          {article.image && (
            <Photo
              name="news-hero"
              src={article.image}
              alt={article.imageCaption || ''}
              className="article-reader-photo"
              useStockFallback={false}
            />
          )}
          {article.imageCaption && <p className="article-image-caption">{article.imageCaption}</p>}
          <ArticleBody article={article} />
          <div className="article-actions">
            <a className="pill" href={article.url} target="_blank" rel="noopener noreferrer">
              Read the full story <ExternalLink aria-hidden="true" />
            </a>
            <button type="button" className="pill pill--outline" onClick={shareStory}>
              <Share2 aria-hidden="true" /> Share
            </button>
            <button type="button" className="pill pill--outline" onClick={copyLink}>
              <LinkIcon aria-hidden="true" /> Copy link
            </button>
          </div>
          {actionMessage && <p className="article-action-message" role="status">{actionMessage}</p>}
          {Array.isArray(article.tags) && article.tags.length > 0 && (
            <div className="article-tags" aria-label="Story topics">
              {article.tags.slice(0, 8).map((tag) => <span key={tag.id}>{tag.title}</span>)}
            </div>
          )}
        </div>
      </article>
      {related.length > 0 && (
        <section className="related-news" aria-labelledby="related-news-title">
          <div className="related-news-heading">
            <div><p className="page-kicker">Keep reading</p><h2 id="related-news-title">Related stories</h2></div>
            <Link to="/news" aria-label="Explore all stories"><ArrowRight aria-hidden="true" /></Link>
          </div>
          <div className="related-news-grid">{related.map((story) => <RelatedCard key={story.id} story={story} onSelect={setSelectedStory} />)}</div>
        </section>
      )}
      <NewsModal story={selectedStory} onClose={closeStory} />
    </div>
  );
}
