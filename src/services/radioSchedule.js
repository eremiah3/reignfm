import { DEFAULT_WEEKLY_SCHEDULE } from '../config/radioSchedule.js';

export const STATION_TIMEZONE = 'Africa/Lagos';
const DAY_IDS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEKDAY_INDEX = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

export function parseClock(value) {
  const match = /^([01]\d|2[0-4]):([0-5]\d)$/.exec(String(value || ''));
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour === 24 && minute !== 0) return null;
  return hour * 60 + minute;
}

function stringList(value, fallback = []) {
  return Array.isArray(value)
    ? value.map((item) => String(item).trim()).filter(Boolean)
    : fallback;
}

export function normalizeSchedule(value) {
  const suppliedDays = Array.isArray(value?.days) ? value.days : [];
  const days = DEFAULT_WEEKLY_SCHEDULE.days.map((baseDay) => {
    const suppliedDay = suppliedDays.find((item) => item?.id === baseDay.id);
    if (!suppliedDay) return baseDay;
    const suppliedSlots = Array.isArray(suppliedDay.slots) ? suppliedDay.slots : [];
    const slots = baseDay.slots.map((baseSlot, index) => {
      const suppliedSlot = suppliedSlots.find((item) => item?.id === baseSlot.id) || suppliedSlots[index];
      if (!suppliedSlot) return baseSlot;
      return {
        ...baseSlot,
        ...suppliedSlot,
        title: typeof suppliedSlot.title === 'string' && suppliedSlot.title.trim() ? suppliedSlot.title : baseSlot.title,
        startTime: parseClock(suppliedSlot.startTime) === null ? baseSlot.startTime : suppliedSlot.startTime,
        endTime: parseClock(suppliedSlot.endTime) === null ? baseSlot.endTime : suppliedSlot.endTime,
        category: typeof suppliedSlot.category === 'string' ? suppliedSlot.category : baseSlot.category,
        mood: typeof suppliedSlot.mood === 'string' && suppliedSlot.mood.trim() ? suppliedSlot.mood : baseSlot.mood,
        artistRestrictions: stringList(suppliedSlot.artistRestrictions, baseSlot.artistRestrictions),
        featuredArtists: stringList(suppliedSlot.featuredArtists, baseSlot.featuredArtists),
        featuredSongs: stringList(suppliedSlot.featuredSongs, baseSlot.featuredSongs),
      };
    });
    return {
      ...baseDay,
      ...suppliedDay,
      id: baseDay.id,
      name: typeof suppliedDay.name === 'string' ? suppliedDay.name : baseDay.name,
      slots,
    };
  });
  return { timezone: STATION_TIMEZONE, days };
}

export function validateSchedule(value) {
  if (!value || !Array.isArray(value.days) || value.days.length !== 7) {
    return 'The weekly schedule must include all seven days.';
  }
  for (const day of value.days) {
    if (!day.id || !Array.isArray(day.slots) || day.slots.length !== 4) {
      return `${day.name || 'Each day'} must have exactly four time slots.`;
    }
    const slots = [...day.slots].sort((a, b) => (parseClock(a.startTime) ?? -1) - (parseClock(b.startTime) ?? -1));
    let cursor = 0;
    for (const slot of slots) {
      const start = parseClock(slot.startTime);
      const end = parseClock(slot.endTime);
      if (start === null || end === null || start !== cursor || end <= start) {
        return `${day.name}: time slots must be valid, contiguous and non-overlapping from 00:00 to 24:00.`;
      }
      if (!slot.title?.trim() || !slot.category?.trim() || !slot.mood?.trim()) {
        return `${day.name}: every slot needs a title, category and mood.`;
      }
      cursor = end;
    }
    if (cursor !== 1440) {
      return `${day.name}: time slots must cover the full day through 24:00.`;
    }
  }
  return '';
}

export function getStationTime(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: STATION_TIMEZONE,
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  const weekday = value.weekday;
  return {
    weekday,
    dayIndex: WEEKDAY_INDEX[weekday],
    dayId: DAY_IDS[WEEKDAY_INDEX[weekday]],
    year: Number(value.year),
    month: Number(value.month),
    day: Number(value.day),
    hour: Number(value.hour),
    minute: Number(value.minute),
    second: Number(value.second),
    minuteOfDay: Number(value.hour) * 60 + Number(value.minute),
  };
}

export function getActiveProgramme(date = new Date(), inputSchedule = DEFAULT_WEEKLY_SCHEDULE) {
  const stationTime = getStationTime(date);
  const schedule = normalizeSchedule(inputSchedule);
  const day = schedule.days.find((item) => item.id === stationTime.dayId);
  if (!day || day.enabled === false) return null;
  const slot = day.slots.find((item) => {
    if (item.enabled === false) return false;
    const start = parseClock(item.startTime);
    const end = parseClock(item.endTime);
    return start !== null && end !== null && stationTime.minuteOfDay >= start && stationTime.minuteOfDay < end;
  });
  if (!slot) return null;
  return {
    day,
    slot,
    dayIndex: stationTime.dayIndex,
    dayId: day.id,
    programmeTitle: day.programmeTitle,
    description: day.description,
    category: slot.category || day.category,
    programmeKey: `${day.id}:${slot.id}`,
    stationTime,
  };
}

function stationDateAt(parts, minuteOfDay) {
  const calendarOffset = Math.floor(minuteOfDay / 1440);
  const time = ((minuteOfDay % 1440) + 1440) % 1440;
  const calendar = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + calendarOffset));
  const target = Date.UTC(calendar.getUTCFullYear(), calendar.getUTCMonth(), calendar.getUTCDate(), Math.floor(time / 60), time % 60);
  let timestamp = target;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const current = getStationTime(new Date(timestamp));
    const represented = Date.UTC(current.year, current.month - 1, current.day, current.hour, current.minute);
    timestamp += target - represented;
  }
  return new Date(timestamp);
}

export function getNextProgramme(date = new Date(), inputSchedule = DEFAULT_WEEKLY_SCHEDULE) {
  const stationTime = getStationTime(date);
  const schedule = normalizeSchedule(inputSchedule);
  const active = getActiveProgramme(date, schedule);
  for (let dayOffset = 0; dayOffset < 8; dayOffset += 1) {
    const dayIndex = (stationTime.dayIndex + dayOffset) % 7;
    const day = schedule.days.find((item) => item.id === DAY_IDS[dayIndex]);
    if (!day || day.enabled === false) continue;
    const slots = [...day.slots].sort((a, b) => (parseClock(a.startTime) ?? 1440) - (parseClock(b.startTime) ?? 1440));
    for (const slot of slots) {
      if (slot.enabled === false) continue;
      const start = parseClock(slot.startTime);
      if (start === null) continue;
      if (dayOffset === 0 && start <= stationTime.minuteOfDay) continue;
      const at = stationDateAt(stationTime, dayOffset * 1440 + start);
      if (active && dayOffset === 0 && slot.id === active.slot.id) continue;
      return {
        day,
        slot,
        at,
        programmeTitle: day.programmeTitle,
        category: slot.category || day.category,
      };
    }
  }
  return null;
}

export function formatStationTime(date) {
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: STATION_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatStationDay(date) {
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: STATION_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(date);
}
