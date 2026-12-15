import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES } from '../config/artists.js';
import { DEFAULT_WEEKLY_SCHEDULE } from '../config/radioSchedule.js';
import { getActiveProgramme, getNextProgramme, validateSchedule } from './radioSchedule.js';

test('default schedule covers seven complete days', () => {
  assert.equal(validateSchedule(DEFAULT_WEEKLY_SCHEDULE), '');
});

test('all Sunday programme artists are included in the Discover Gospel catalog', () => {
  const gospelArtists = new Set(CATEGORIES.GOSPEL.map(([name]) => name.toLowerCase()));
  const sunday = DEFAULT_WEEKLY_SCHEDULE.days.find((day) => day.id === 'sunday');
  const scheduledArtists = new Set(sunday.slots.flatMap((slot) => slot.artistRestrictions));

  assert.deepEqual([...scheduledArtists].filter((artist) => !gospelArtists.has(artist.toLowerCase())), []);
});

test('active programme changes at the exact WAT slot boundary', () => {
  const before = getActiveProgramme(new Date('2026-01-05T04:59:00Z'));
  const atStart = getActiveProgramme(new Date('2026-01-05T05:00:00Z'));

  assert.equal(before.slot.id, 'smooth');
  assert.equal(atStart.slot.id, 'classics');
});

test('station day and next programme handle the Sunday midnight boundary', () => {
  const now = new Date('2026-01-10T23:00:00Z');
  const active = getActiveProgramme(now);
  const next = getNextProgramme(now);

  assert.equal(active.dayId, 'sunday');
  assert.equal(active.slot.id, 'inspirational');
  assert.equal(next.slot.id, 'sunday-praise');
  assert.equal(next.at.toISOString(), '2026-01-11T05:00:00.000Z');
});

test('schedule validation rejects gaps between time slots', () => {
  const invalid = JSON.parse(JSON.stringify(DEFAULT_WEEKLY_SCHEDULE));
  invalid.days[0].slots[1].startTime = '06:30';

  assert.match(validateSchedule(invalid), /contiguous and non-overlapping/);
});
