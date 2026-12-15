import { useEffect, useRef, useState } from 'react';
import { browse } from '../services/audius';
import { CATEGORIES } from '../config/artists';
import { DEFAULT_WEEKLY_SCHEDULE } from '../config/radioSchedule';
import { useRadioSchedule } from '../context/RadioScheduleContext';
import { usePlayer } from '../context/PlayerContext';
import { isScheduleAdmin, signIn, signOut, watchAuth, writeRadioSchedule, firebaseReady } from '../services/firebase';
import { normalizeSchedule, validateSchedule } from '../services/radioSchedule';
import AdminRegionalCatalog from '../components/AdminRegionalCatalog';

const copy = (value) => JSON.parse(JSON.stringify(value));
const lines = (value) => value.map((item) => item.trim()).filter(Boolean).join('\n');
const parseLines = (value) => value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);

function friendlyError(error) {
  if (error?.message === 'NOT_CONFIGURED') return 'Firebase is not configured. Add the Firebase web app values to your environment before signing in.';
  if (error?.code?.startsWith('auth/')) return 'Sign-in failed. Check the email and password, then try again.';
  return error?.message || 'The request failed. Please try again.';
}

export default function AdminSchedule() {
  const { schedule, loading: scheduleLoading } = useRadioSchedule();
  const { playTrack } = usePlayer();
  const [user, setUser] = useState(null);
  const [authorized, setAuthorized] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [draft, setDraft] = useState(() => copy(DEFAULT_WEEKLY_SCHEDULE));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewingKey, setPreviewingKey] = useState('');
  const [previewResultKey, setPreviewResultKey] = useState('');
  const [previewTracks, setPreviewTracks] = useState([]);
  const initialized = useRef(false);

  useEffect(() => { document.title = 'Schedule admin | REIGNFM'; }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe;
    watchAuth(async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthorized(false);
      setAuthLoading(false);
      if (!nextUser) return;
      setCheckingAccess(true);
      try {
        const allowed = await isScheduleAdmin(nextUser);
        if (active) setAuthorized(allowed);
      } catch (reason) {
        if (active) setError(friendlyError(reason));
      } finally {
        if (active) setCheckingAccess(false);
      }
    }, (reason) => {
      if (!active) return;
      setAuthLoading(false);
      setError(friendlyError(reason));
    }).then((stop) => {
      if (active) unsubscribe = stop;
      else stop();
    }).catch((reason) => {
      if (active) {
        setAuthLoading(false);
        setError(friendlyError(reason));
      }
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!scheduleLoading && !initialized.current) {
      setDraft(copy(schedule));
      initialized.current = true;
    }
  }, [schedule, scheduleLoading]);

  const updateDay = (dayIndex, changes) => setDraft((current) => ({
    ...current,
    days: current.days.map((day, index) => index === dayIndex ? { ...day, ...changes } : day),
  }));
  const updateSlot = (dayIndex, slotIndex, changes) => setDraft((current) => ({
    ...current,
    days: current.days.map((day, index) => index !== dayIndex ? day : {
      ...day,
      slots: day.slots.map((slot, currentSlotIndex) => currentSlotIndex === slotIndex ? { ...slot, ...changes } : slot),
    }),
  }));

  const handleSignIn = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await signIn(email, password);
      setPassword('');
    } catch (reason) {
      setError(friendlyError(reason));
    }
  };

  const handleSave = async () => {
    const validationError = validateSchedule(draft);
    if (validationError) {
      setError(validationError);
      setNotice('');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await writeRadioSchedule(normalizeSchedule(draft));
      setNotice('The weekly lineup has been saved.');
    } catch (reason) {
      setError(friendlyError(reason));
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async (day, slot) => {
    const key = `${day.id}:${slot.id}`;
    setPreviewingKey(key);
    setPreviewResultKey('');
    setPreviewTracks([]);
    setError('');
    try {
      const tracks = await browse(slot.category, {
        mood: slot.mood,
        artistRestrictions: slot.artistRestrictions,
        featuredArtists: slot.featuredArtists,
      });
      setPreviewResultKey(key);
      setPreviewTracks(tracks.slice(0, 5));
      if (!tracks.length) setError(`No playable tracks were found for ${slot.title}.`);
    } catch (reason) {
      setError(reason.message === 'NO_ELIGIBLE_ARTISTS'
        ? `No eligible artists are configured for ${slot.title}.`
        : reason.message === 'EMPTY_POOL'
          ? `No playable tracks were found for ${slot.title}.`
          : 'Could not load a preview. Check the connection and try again.');
    } finally {
      setPreviewingKey('');
    }
  };

  const featureTrack = (dayIndex, slotIndex, track) => {
    const slot = draft.days[dayIndex].slots[slotIndex];
    if (slot.featuredSongs.includes(track.id)) return;
    updateSlot(dayIndex, slotIndex, { featuredSongs: [...slot.featuredSongs, track.id] });
  };

  if (authLoading || checkingAccess) {
    return <section className="page admin-page"><h1>Schedule administration</h1><p role="status">Checking access…</p></section>;
  }

  if (!user || !authorized) {
    return (
      <section className="page admin-page">
        <p className="page-kicker">REIGNFM operations</p>
        <h1>Schedule administration</h1>
        {error && <p className="admin-message is-error" role="alert">{error}</p>}
        {!user && (
          <form className="admin-login" onSubmit={handleSignIn}>
            <p>Sign in with an authorized station account to manage the weekly lineup.</p>
            {!firebaseReady && <p className="admin-message is-error">Firebase is not configured for this deployment.</p>}
            <label>Email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            <button className="pill" type="submit">Sign in</button>
          </form>
        )}
        {user && (
          <div className="admin-login">
            <p>This account does not have permission to change the schedule.</p>
            <button className="pill pill--outline" type="button" onClick={() => signOut().catch((reason) => setError(friendlyError(reason)))}>Sign out</button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="page admin-page">
      <div className="admin-header">
        <div><p className="page-kicker">REIGNFM operations</p><h1>Weekly schedule</h1><p>All times use Africa/Lagos (WAT). A new slot takes effect after the current track ends.</p></div>
        <div><span className="admin-user">{user.email}</span><button className="pill pill--outline" type="button" onClick={() => signOut().catch((reason) => setError(friendlyError(reason)))}>Sign out</button></div>
      </div>
      {error && <p className="admin-message is-error" role="alert">{error}</p>}
      {notice && <p className="admin-message" role="status">{notice}</p>}
      <div className="admin-actions">
        <button className="pill pill--outline" type="button" onClick={() => { setDraft(copy(DEFAULT_WEEKLY_SCHEDULE)); setError(''); setNotice('Default schedule restored in this editor. Save to publish it.'); }}>Restore default schedule</button>
        <button className="pill" type="button" disabled={saving || scheduleLoading} onClick={handleSave}>{saving ? 'Saving…' : 'Save weekly schedule'}</button>
      </div>
      <div className="admin-days">
        {draft.days.map((day, dayIndex) => (
          <details className="admin-day" key={day.id}>
            <summary>{day.name} <span>{day.programmeTitle}</span></summary>
            <div className="admin-day-fields">
              <label className="admin-checkbox"><input type="checkbox" checked={day.enabled !== false} onChange={(event) => updateDay(dayIndex, { enabled: event.target.checked })} /> Day is on air</label>
              <label>Programme title<input value={day.programmeTitle} onChange={(event) => updateDay(dayIndex, { programmeTitle: event.target.value })} /></label>
              <label>Description<input value={day.description} onChange={(event) => updateDay(dayIndex, { description: event.target.value })} /></label>
            </div>
            <div className="admin-slots">
              {day.slots.map((slot, slotIndex) => {
                const key = `${day.id}:${slot.id}`;
                const visibleTracks = previewResultKey === key ? previewTracks : [];
                return (
                  <article className="admin-slot" key={slot.id}>
                    <div className="admin-slot-heading"><h3>{slot.title}</h3><label className="admin-checkbox"><input type="checkbox" checked={slot.enabled !== false} onChange={(event) => updateSlot(dayIndex, slotIndex, { enabled: event.target.checked })} /> Enabled</label></div>
                    <div className="admin-slot-fields">
                      <label>Slot title<input value={slot.title} onChange={(event) => updateSlot(dayIndex, slotIndex, { title: event.target.value })} /></label>
                      <label>Start time (WAT)<input inputMode="numeric" placeholder="00:00" value={slot.startTime} onChange={(event) => updateSlot(dayIndex, slotIndex, { startTime: event.target.value })} /></label>
                      <label>End time (WAT)<input inputMode="numeric" placeholder="24:00" value={slot.endTime} onChange={(event) => updateSlot(dayIndex, slotIndex, { endTime: event.target.value })} /></label>
                      <label>Music category<select value={slot.category} onChange={(event) => updateSlot(dayIndex, slotIndex, { category: event.target.value })}>{Object.keys(CATEGORIES).map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
                      <label>Mood<input value={slot.mood} onChange={(event) => updateSlot(dayIndex, slotIndex, { mood: event.target.value })} /></label>
                      <label className="admin-wide">Artist restrictions (one name per line)<textarea rows="3" value={lines(slot.artistRestrictions)} onChange={(event) => updateSlot(dayIndex, slotIndex, { artistRestrictions: parseLines(event.target.value) })} /></label>
                    </div>
                    <details className="admin-featured">
                      <summary>Featured artists and songs</summary>
                      <div className="admin-slot-fields">
                        <label>Featured artists (one name per line)<textarea rows="2" value={lines(slot.featuredArtists)} onChange={(event) => updateSlot(dayIndex, slotIndex, { featuredArtists: parseLines(event.target.value) })} /></label>
                        <label>Featured Audius track IDs<textarea rows="2" value={lines(slot.featuredSongs)} onChange={(event) => updateSlot(dayIndex, slotIndex, { featuredSongs: parseLines(event.target.value) })} /></label>
                      </div>
                    </details>
                    <button className="pill pill--outline admin-preview-button" type="button" disabled={Boolean(previewingKey)} onClick={() => handlePreview(day, slot)}>{previewingKey === key ? 'Loading preview…' : 'Preview eligible tracks'}</button>
                    {visibleTracks.length > 0 && (
                      <ol className="admin-preview-list">
                        {visibleTracks.map((track) => (
                          <li key={track.id}><span><strong>{track.title}</strong><small>{track.artist}</small></span><button type="button" onClick={() => playTrack(track)}>Play preview</button><button type="button" disabled={slot.featuredSongs.includes(track.id)} onClick={() => featureTrack(dayIndex, slotIndex, track)}>{slot.featuredSongs.includes(track.id) ? 'Featured' : 'Feature song'}</button></li>
                        ))}
                      </ol>
                    )}
                  </article>
                );
              })}
            </div>
          </details>
        ))}
      </div>
      <AdminRegionalCatalog />
    </section>
  );
}
