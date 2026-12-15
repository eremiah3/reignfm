import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fingerprint, pickTrack } from '../services/audius';
import { RADIO_STREAM_URL } from '../config/site';
import { useRadioSchedule } from './RadioScheduleContext';

const Ctx = createContext(null);
export const usePlayer = () => useContext(Ctx);
const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
const normalName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function PlayerProvider({ children }) {
  const { activeProgramme } = useRadioSchedule();
  const audioRef = useRef(null);
  if (!audioRef.current) { audioRef.current = new Audio(); audioRef.current.preload = 'none'; }
  const audio = audioRef.current;

  const [track, setTrack] = useState(() => {
    const saved = read('rfm:track', null);
    if (saved?.mode === 'scheduled') {
      write('rfm:track', null);
      return null;
    }
    return saved;
  });
  const [phase, setPhase] = useState('idle');
  const [message, setMessage] = useState('');
  const [volume, setVolumeState] = useState(() => read('rfm:volume', 1));
  const [muted, setMuted] = useState(() => read('rfm:muted', false));
  const [queue, setQueueState] = useState([]);
  const queueRef = useRef([]);
  const setQueue = useCallback((q) => { queueRef.current = q; setQueueState(q); }, []);

  const cur = useRef(track);
  const busy = useRef(false);
  const fails = useRef(0);
  const failed = useRef(new Set());
  const seen = useRef(read('rfm:seen', { ids: [], keys: [] }));
  const activeProgramRef = useRef(activeProgramme);
  const loadNextRef = useRef(null);
  const selectedProgrammeRef = useRef(null);
  activeProgramRef.current = activeProgramme;

  const show = useCallback((t) => { cur.current = t; setTrack(t); write('rfm:track', t); }, []);
  const play = useCallback(() => {
    audio.play().catch((e) => {
      if (e.name === 'AbortError') return;
      const blocked = e.name === 'NotAllowedError';
      setPhase(blocked ? 'paused' : 'error');
      setMessage(blocked ? 'Press play to start.' : 'Playback could not start. Press play to retry.');
    });
  }, [audio]);

  const playLive = useCallback(() => {
    if (busy.current) return;
    selectedProgrammeRef.current = null;
    const liveStream = {
      id: 'wazobia-fm-lagos-live',
      title: 'ReignFm',
      artist: 'Live radio',
      url: RADIO_STREAM_URL,
      mode: 'live',
    };
    show(liveStream);
    setPhase('loading');
    setMessage('Connecting to live radio…');
    audio.src = liveStream.url;
    audio.load();
    play();
  }, [audio, play, show]);

  const loadNext = useCallback(async (forced = null) => {
    if (busy.current) return;
    busy.current = true;
    setPhase('loading');
    setMessage('Finding your next track…');
    const active = activeProgramRef.current;
    const selectedProgramme = !forced ? selectedProgrammeRef.current : null;
    const plan = forced
      ? (typeof forced === 'string' ? { category: forced } : forced)
      : selectedProgramme || (active
        ? {
          category: active.category,
          mood: active.slot.mood,
          artistRestrictions: active.slot.artistRestrictions,
          featuredArtists: active.slot.featuredArtists,
          featuredSongs: active.slot.featuredSongs,
          programmeKey: active.programmeKey,
          programmeTitle: active.programmeTitle,
          slotTitle: active.slot.title,
        }
        : null);

    if (!plan) {
      busy.current = false;
      setPhase('error');
      setMessage('No programme is scheduled right now. Playback will be available when an enabled slot starts.');
      return;
    }

    const queued = queueRef.current;
    const matchesSchedule = (item) => {
      if (forced) return true;
      if (plan.artistRestrictions?.length) {
        const allowed = new Set(plan.artistRestrictions.map(normalName));
        return [item.artistKey, ...String(item.artist || '').split(',')]
          .some((artist) => allowed.has(normalName(artist)));
      }
      return item.category === plan.category;
    };
    const eligibleQueue = forced || selectedProgramme?.manual
      ? queued
      : queued.filter(matchesSchedule);
    let next = eligibleQueue[0] || null;
    const remainingQueue = eligibleQueue.slice(next ? 1 : 0);

    if (!next) {
      try {
        next = await pickTrack(plan.category, seen.current, failed.current, {
          mood: plan.mood,
          artistRestrictions: plan.artistRestrictions,
          includeAllArtistTracks: plan.includeAllArtistTracks,
          featuredArtists: plan.featuredArtists,
          featuredSongs: plan.featuredSongs,
        });
      } catch (e) {
        busy.current = false;
        const current = activeProgramRef.current;
        if (!forced && !selectedProgramme && current?.programmeKey !== plan.programmeKey) {
          setMessage('The programme changed while loading. Finding a track for the new slot…');
          return loadNextRef.current?.();
        }
        setPhase('error');
        setMessage(e.message === 'NO_NEW_TRACKS'
          ? `No fresh tracks are available for ${plan.slotTitle || plan.category} right now.`
          : e.message === 'NO_ELIGIBLE_ARTISTS'
            ? 'No eligible artists are configured for this programme slot.'
            : e.message === 'EMPTY_POOL'
              ? `No playable tracks were found for ${plan.slotTitle || plan.category}.`
              : 'Music could not load. Check your connection and press play to retry.');
        return;
      }
    }

    if (!forced && !selectedProgramme && activeProgramRef.current?.programmeKey !== plan.programmeKey) {
      busy.current = false;
      setMessage('The programme changed while loading. Finding a track for the new slot…');
      return loadNextRef.current?.();
    }
    if (eligibleQueue.length !== queued.length || next === queued[0]) setQueue(remainingQueue);
    seen.current = { ids: [...seen.current.ids, next.id].slice(-2000), keys: [...seen.current.keys, fingerprint(next)].slice(-2000) };
    write('rfm:seen', seen.current);
    const selected = {
      ...next,
      mode: forced || plan.manual ? 'manual' : 'scheduled',
      scheduleKey: forced || plan.manual ? null : plan.programmeKey,
      programmeTitle: forced || plan.manual ? '' : plan.programmeTitle,
      slotTitle: forced || plan.manual ? '' : plan.slotTitle,
    };
    show(selected);
    audio.src = selected.url;
    audio.load();
    busy.current = false;
    play();
  }, [audio, play, show, setQueue]);
  loadNextRef.current = loadNext;

  useEffect(() => {
    if (cur.current) audio.src = cur.current.url;
    return () => { audio.pause(); audio.removeAttribute('src'); audio.load(); };
  }, [audio]);

  useEffect(() => {
    audio.volume = volume;
    audio.muted = muted;
    write('rfm:volume', volume);
    write('rfm:muted', muted);
  }, [audio, volume, muted]);

  useEffect(() => {
    const on = {
      playing: () => { fails.current = 0; setPhase('playing'); setMessage(''); },
      pause: () => setPhase((p) => (p === 'loading' || p === 'error' ? p : 'paused')),
      waiting: () => setPhase('buffering'),
      ended: () => {
        if (cur.current?.mode === 'live') {
          setPhase('error');
          setMessage('The live stream ended. Press play to reconnect.');
          return;
        }
        loadNext();
      },
      error: () => {
        if (!cur.current || busy.current || !audio.getAttribute('src')) return;
        if (cur.current.mode === 'live') {
          setPhase('error');
          setMessage('The live stream could not be reached. Press play to retry.');
          return;
        }
        failed.current.add(cur.current.id);
        if (++fails.current > 4) { fails.current = 0; setPhase('error'); setMessage('Several tracks failed to load. Press play to try again.'); return; }
        setMessage('Skipping an unavailable track…');
        loadNext();
      },
    };
    Object.entries(on).forEach(([event, handler]) => audio.addEventListener(event, handler));
    return () => Object.entries(on).forEach(([event, handler]) => audio.removeEventListener(event, handler));
  }, [audio, loadNext]);

  const toggle = useCallback(() => {
    if (busy.current) return;
    if (!cur.current || !audio.getAttribute('src')) return playLive();
    if (audio.paused) { setMessage(''); play(); } else audio.pause();
  }, [audio, play, playLive]);

  const toggleLive = useCallback(() => {
    if (busy.current) return;
    if (cur.current?.mode !== 'live' || !audio.getAttribute('src')) return playLive();
    if (audio.paused) { setMessage(''); play(); } else audio.pause();
  }, [audio, play, playLive]);

  const playProgramme = useCallback((day, slot) => {
    if (busy.current || day?.enabled === false || slot?.enabled === false) return;
    selectedProgrammeRef.current = {
      category: slot.category || day.category,
      mood: slot.mood,
      artistRestrictions: slot.artistRestrictions,
      featuredArtists: slot.featuredArtists,
      featuredSongs: slot.featuredSongs,
      programmeKey: `${day.id}:${slot.id}`,
      programmeTitle: day.programmeTitle,
      slotTitle: slot.title,
    };
    loadNext();
  }, [loadNext]);

  const value = useMemo(() => ({
    track, phase, message, volume, muted, toggle, toggleLive, playLive, playProgramme,
    playCategory: (category, mood) => {
      selectedProgrammeRef.current = null;
      return loadNext(mood ? { category, mood } : category);
    },
    queue,
    playTrack: (item, { continueArtist = false } = {}) => {
      if (busy.current) return;
      const artistName = String(item.artistKey || item.artist || '').split(',')[0].trim();
      selectedProgrammeRef.current = continueArtist && artistName
        ? {
          category: item.category || 'GLOBAL',
          artistRestrictions: [artistName],
          includeAllArtistTracks: true,
          manual: true,
        }
        : null;
      const selected = { ...item, mode: 'manual', scheduleKey: null, programmeTitle: '', slotTitle: '' };
      seen.current = {
        ids: [...seen.current.ids, selected.id].slice(-2000),
        keys: [...seen.current.keys, fingerprint(selected)].slice(-2000),
      };
      write('rfm:seen', seen.current);
      show(selected);
      audio.src = selected.url;
      audio.load();
      play();
    },
    enqueue: (item) => { if (!queueRef.current.some((queuedItem) => queuedItem.id === item.id)) setQueue([...queueRef.current, item]); },
    removeFromQueue: (index) => setQueue(queueRef.current.filter((_, itemIndex) => itemIndex !== index)),
    setVolume: (nextVolume) => { setVolumeState(nextVolume); setMuted(nextVolume === 0); },
    toggleMute: () => { if (muted && volume === 0) setVolumeState(0.6); setMuted(!muted); },
  }), [track, phase, message, volume, muted, queue, toggle, toggleLive, playLive, playProgramme, loadNext, audio, show, play, setQueue]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
