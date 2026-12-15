import { useState } from 'react';
import { useRadioSchedule } from '../context/RadioScheduleContext';
import { usePlayer } from '../context/PlayerContext';
import { formatStationDay, formatStationTime, getStationTime, parseClock } from '../services/radioSchedule';

export default function WeeklyLineup() {
  const { schedule, now, error, activeProgramme, nextProgramme } = useRadioSchedule();
  const { playProgramme, phase } = usePlayer();
  const stationTime = getStationTime(now);
  const [selectedDay, setSelectedDay] = useState(null);
  const displayedDay = selectedDay || stationTime.dayId;
  const day = schedule.days.find((item) => item.id === displayedDay);

  const selectDay = (item) => {
    setSelectedDay(item.id);
    if (item.enabled === false) return;
    const slot = item.slots.find((candidate) => (
      candidate.enabled !== false
      && stationTime.minuteOfDay >= parseClock(candidate.startTime)
      && stationTime.minuteOfDay < parseClock(candidate.endTime)
    )) || item.slots.find((candidate) => candidate.enabled !== false);
    if (slot) playProgramme(item, slot);
  };

  return (
    <section className="weekly-lineup" aria-labelledby="weekly-lineup-title">
      <div className="weekly-lineup-heading">
        <div>
          <p className="weekly-lineup-kicker">The REIGNFM dial</p>
          <h2 id="weekly-lineup-title">This week on air</h2>
          <p>Times are West Africa Time (WAT). Choose a day to play its matching time slot.</p>
        </div>
        <p className="weekly-lineup-clock"><strong>{formatStationTime(now)} WAT</strong><span>{formatStationDay(now)}</span></p>
      </div>
      {error && <p className="weekly-lineup-error" role="status">{error}</p>}
      <div className="weekly-day-tabs" role="group" aria-label="Choose a day to view the lineup">
        {schedule.days.map((item) => (
          <button
            type="button"
            key={item.id}
            className={displayedDay === item.id ? 'is-selected' : ''}
            aria-pressed={displayedDay === item.id}
            disabled={phase === 'loading'}
            onClick={() => selectDay(item)}
          >{item.name.slice(0, 3)}</button>
        ))}
      </div>
      {day && (
        <div className="weekly-day-content">
          <div className="weekly-day-title">
            <div><h3>{day.programmeTitle}</h3><p>{day.description}</p></div>
            <span>{day.enabled === false ? 'Off air' : 'Four programmes'}</span>
          </div>
          <ol className="weekly-slots">
            {day.slots.map((slot) => {
              const isOnAir = activeProgramme?.dayId === day.id && activeProgramme.slot.id === slot.id;
              return (
                <li key={slot.id} className={`${isOnAir ? 'is-on-air' : ''}${slot.enabled === false ? ' is-disabled' : ''}`}>
                  <span className="weekly-slot-time">{slot.startTime} – {slot.endTime} <small>WAT</small></span>
                  <div className="weekly-slot-copy">
                    <strong>{slot.title}</strong>
                    <span>{slot.mood} · {slot.category}</span>
                  </div>
                  {isOnAir && <span className="weekly-on-air">On air now</span>}
                  {slot.enabled === false && <span className="weekly-off-air">Off air</span>}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {nextProgramme && (
        <p className="weekly-next" role="status">
          <strong>Up next:</strong> {nextProgramme.slot.title} · {nextProgramme.day.name}, {formatStationTime(nextProgramme.at)} WAT
        </p>
      )}
    </section>
  );
}
