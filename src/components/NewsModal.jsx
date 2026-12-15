import { useEffect, useRef, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import Photo from './Photo';
import ArticleBody from './ArticleBody';
import { fetchArticleDetails, formatNewsDate } from '../services/news';

export default function NewsModal({ story, onClose }) {
  const closeRef = useRef(null);
  const [article, setArticle] = useState(story);
  const [loading, setLoading] = useState(Boolean(story));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!story) {
      setArticle(null);
      setLoading(false);
      setError('');
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setArticle(story);
    setLoading(true);
    setError('');

    fetchArticleDetails(story.id, { signal: controller.signal })
      .then((result) => {
        if (!active) return;
        if (!result.article) throw new Error('This story is no longer available.');
        setArticle({ ...story, ...result.article });
        setError(result.warning || '');
      })
      .catch((reason) => {
        if (active && reason?.name !== 'AbortError') {
          setError(reason.message || 'This story could not be loaded.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [story]);

  useEffect(() => {
    if (!story) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const focusable = [...document.querySelectorAll(
        '.news-modal a[href], .news-modal button:not([disabled]), .news-modal [tabindex]:not([tabindex="-1"])',
      )];
      if (!focusable.length) return;
      if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        focusable[focusable.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
        event.preventDefault();
        focusable[0].focus();
      }
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus?.();
    };
  }, [story, onClose]);

  if (!story) return null;

  const currentArticle = article || story;
  const closeOnBackdrop = (event) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <div className="news-modal-backdrop" onMouseDown={closeOnBackdrop}>
      <section className="news-modal" role="dialog" aria-modal="true" aria-labelledby="news-modal-title" aria-describedby="news-modal-summary">
        <header className="news-modal-header">
          <button ref={closeRef} type="button" className="news-modal-icon" onClick={onClose} aria-label="Close story"><X /></button>
        </header>
        <div className="news-modal-content">
          <span className="cat">{currentArticle.category || 'News'}</span>
          <h2 id="news-modal-title">{currentArticle.title}</h2>
          <div className="article-meta">
            {currentArticle.byline && <span>{currentArticle.byline}</span>}
            {currentArticle.date && (
              <time dateTime={currentArticle.date.toISOString()}>
                <CalendarDays aria-hidden="true" /> {formatNewsDate(currentArticle.date)}
              </time>
            )}
          </div>
          <Photo
            name="news-hero"
            src={currentArticle.image}
            alt={`${currentArticle.title} article image`}
            className="news-modal-photo"
          />
          {error && <p className="notice" role="status">{error}</p>}
          {loading
            ? <p id="news-modal-summary" role="status">Loading the full story…</p>
            : <ArticleBody article={currentArticle} />}
        </div>
        <footer className="news-modal-footer">
          <button type="button" className="pill pill--sm" onClick={onClose}>Cancel</button>
        </footer>
      </section>
    </div>
  );
}
