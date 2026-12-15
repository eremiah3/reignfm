import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_WEEKLY_SCHEDULE } from '../config/radioSchedule';
import { watchRadioSchedule } from '../services/firebase';
import { getActiveProgramme, getNextProgramme, normalizeSchedule } from '../services/radioSchedule';

const RadioScheduleContext = createContext(null);

export function useRadioSchedule() {
  const context = useContext(RadioScheduleContext);
  if (!context) throw new Error('useRadioSchedule must be used inside RadioScheduleProvider.');
  return context;
}

export function RadioScheduleProvider({ children }) {
  const [schedule, setSchedule] = useState(DEFAULT_WEEKLY_SCHEDULE);
  const [now, setNow] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let unsubscribe;
    watchRadioSchedule(
      (remoteSchedule) => {
        if (!active) return;
        setSchedule(normalizeSchedule(remoteSchedule || DEFAULT_WEEKLY_SCHEDULE));
        setLoading(false);
        setError('');
      },
      () => {
        if (!active) return;
        setSchedule(DEFAULT_WEEKLY_SCHEDULE);
        setLoading(false);
        setError('Using the default weekly schedule because the saved schedule is unavailable.');
      }
    ).then((stop) => {
      if (active) unsubscribe = stop;
      else stop();
    }).catch(() => {
      if (!active) return;
      setSchedule(DEFAULT_WEEKLY_SCHEDULE);
      setLoading(false);
      setError('Using the default weekly schedule because the saved schedule is unavailable.');
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    const updateTime = () => setNow(new Date());
    const timer = window.setInterval(updateTime, 15000);
    document.addEventListener('visibilitychange', updateTime);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateTime);
    };
  }, []);

  const activeProgramme = useMemo(() => getActiveProgramme(now, schedule), [now, schedule]);
  const nextProgramme = useMemo(() => getNextProgramme(now, schedule), [now, schedule]);
  const value = useMemo(() => ({
    schedule,
    now,
    loading,
    error,
    activeProgramme,
    nextProgramme,
  }), [schedule, now, loading, error, activeProgramme, nextProgramme]);

  return <RadioScheduleContext.Provider value={value}>{children}</RadioScheduleContext.Provider>;
}
