import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLatestNews, fetchTopStories } from '../services/news';

const REFRESH_MS = 5 * 60 * 1000;

export default function useLatestNews(section = 'news', {
  page = 1,
  pageSize = 30,
  enabled = true,
} = {}) {
  const [articles, setArticles] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const loadRef = useRef(null);

  const refresh = useCallback(() => loadRef.current?.(true), []);

  useEffect(() => {
    let mounted = true;
    let controller;
    setArticles([]);
    setPagination(null);
    setError('');

    if (!enabled) {
      setLoading(false);
      loadRef.current = null;
      return () => { mounted = false; };
    }

    const load = async (force = false) => {
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;
      setLoading(true);
      const applyLatest = (latest) => {
        if (!mounted) return;
        setArticles(latest.articles || []);
        setPagination(latest.pagination || null);
        setError(latest.warning || '');
      };
      const handleRefresh = (latest, reason) => {
        if (!mounted) return;
        if (reason) {
          setError(reason.message || 'Live headlines could not be refreshed.');
          return;
        }
        applyLatest(latest);
      };
      try {
        const fetcher = section === 'top-stories' ? fetchTopStories : fetchLatestNews;
        const latest = section === 'top-stories'
          ? await fetcher({ force, page, pageSize, signal: requestController.signal })
          : await fetcher(section, {
            force,
            page,
            pageSize,
            signal: requestController.signal,
            staleWhileRevalidate: true,
            onUpdate: handleRefresh,
          });
        applyLatest(latest);
      } catch (reason) {
        if (mounted && reason?.name !== 'AbortError') {
          setError(reason.message || 'Live headlines are temporarily unavailable. Please try again shortly.');
        }
      } finally {
        if (mounted && !requestController.signal.aborted) setLoading(false);
      }
    };

    loadRef.current = load;
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(true);
    }, REFRESH_MS);
    return () => {
      mounted = false;
      controller?.abort();
      window.clearInterval(timer);
      loadRef.current = null;
    };
  }, [enabled, section, page, pageSize]);

  return { articles, pagination, loading, error, refresh };
}
