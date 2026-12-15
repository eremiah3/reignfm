import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Loader2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useRadioSchedule } from '../context/RadioScheduleContext';

export const STATUS = { idle: 'Press play to listen live', loading: 'Connecting to live radio…', buffering: 'Buffering…', playing: 'Playing', paused: 'Paused', error: '' };

export function Art({ track, className = '' }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [track?.art]);
  return (
    <div className={`pl-art ${className}`}>
      {track?.art && !broken ? <img src={track.art} alt={`Artwork for ${track.title}`} onError={() => setBroken(true)} /> : <span aria-hidden="true">RFM</span>}
    </div>
  );
}

export function Bars({ on, n = 24, className = '' }) {
  return (
    <div className={`bars ${className}`} data-on={on} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <i key={i} style={{ '--h': `${6 + ((i * 7) % 11) * 2}px`, '--i': i }} />)}
    </div>
  );
}

export function PlayPause({ large }) {
  const { phase, toggle } = usePlayer();
  const playing = phase === 'playing' || phase === 'buffering';
  return (
    <button className={`pl-play${large ? ' pl-play--lg' : ''}`} onClick={toggle} disabled={phase === 'loading'} aria-label={playing ? 'Pause' : 'Play'}>
      {phase === 'loading' || phase === 'buffering' ? <Loader2 className="spin" /> : playing ? <Pause /> : <Play />}
    </button>
  );
}

function Volume() {
  const { volume, muted, setVolume, toggleMute } = usePlayer();
  const v = muted ? 0 : volume;
  return (
    <div className="pl-vol">
      <button onClick={toggleMute} aria-label={v === 0 ? 'Unmute' : 'Mute'}>{v === 0 ? <VolumeX /> : <Volume2 />}</button>
      <input type="range" min="0" max="1" step="0.01" value={v} aria-label="Volume" style={{ '--fill': `${v * 100}%` }} onChange={(e) => setVolume(Number(e.target.value))} />
    </div>
  );
}

export function MiniPlayer() {
  const { track, phase, message } = usePlayer();
  const { pathname } = useLocation();
  const playing = phase === 'playing' || phase === 'buffering';
  if (pathname === '/' || pathname === '/listen') return null;
  return (
    <aside className="pl-mini" aria-label="Music player">
      <Bars on={playing} n={22} />
      <div className="pl-mini-meta">
        <span className="state"><i className={playing ? 'on' : ''} />{playing ? 'Now playing' : 'Live radio'}</span>
        <strong>{track ? `${track.title}, ${track.artist}` : 'REIGNFM Radio'}</strong>
        {message && <span className="pl-mini-message" role="status">{message}</span>}
      </div>
      <em>Music. Culture. Inspiration.</em>
      <div className="pl-mini-controls">
        <PlayPause />
        <Link to="/listen" className="strip-cta" aria-label="Open full player"><ArrowRight /></Link>
      </div>
    </aside>
  );
}

export function ListenPanel() {
  const { track, phase, message, queue, removeFromQueue, playLive, playProgramme } = usePlayer();
  const { activeProgramme } = useRadioSchedule();
  const playing = phase === 'playing';
  return (
    <section className="pl-listen">
      <div className="pl-live">
        <Bars on={playing} n={32} />
        <div className="pl-stage">
          <p className="pl-kicker"><span className={`dot${playing ? ' on' : ''}`} />{playing ? 'Now playing' : activeProgramme?.slot.title || 'Live radio'}</p>
          <h1>{track?.title || 'REIGNFM Radio'}</h1>
          <p className="pl-artist">{track?.artist || 'Live broadcast.'}</p>
          {track?.mode === 'live' && activeProgramme && (
            <button className="pl-live-return" onClick={() => playProgramme(activeProgramme.day, activeProgramme.slot)}>
              Switch to scheduled music
            </button>
          )}
          {track && track.mode !== 'live' && <button className="pl-live-return" onClick={playLive}>Switch to live radio</button>}
        </div>
        <em>Music. Culture. Inspiration.</em>
        <Bars on={playing} n={20} className="pl-live-bars--right" />
        <div className="pl-live-controls">
          <PlayPause large />
          <Volume />
        </div>
      </div>
      <p className="pl-status" role="status">{message || STATUS[phase]}</p>
      {queue.length > 0 && (
        <aside className="pl-queue">
          <h2>Up next</h2>
          <ol>{queue.map((t, i) => (
            <li key={t.id}><Art track={t} /><div><strong>{t.title}</strong><span>{t.artist}</span></div>
              <button className="ib" onClick={() => removeFromQueue(i)} aria-label={`Remove ${t.title} from queue`}><X /></button></li>
          ))}</ol>
        </aside>
      )}
    </section>
  );
}
