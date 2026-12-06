import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMeetingDateLabel,
  formatPlannedScheduleSummary,
  getCalendarWeekDaysForOffset,
  getCalendarWeekLabel,
  getDynamicDayOptionsForPeriod,
  getMeetingsForToday,
  getMeetingsForWeekDay,
  getNextWeekHorizonMeetings,
  sortInboxItemsByDate,
} from './dateUtils';
import { InboxItem, Meeting } from '../types/weekflow';

function makeMeeting(overrides: Partial<Meeting>): Meeting {
  return {
    id: 'm-1',
    title: 'Созвон',
    dateLabel: '2026-12-05 · Сб, 5 дек',
    dayKey: 'sat',
    startTime: '10:00',
    durationMinutes: 60,
    participants: ['Вы'],
    projectId: null,
    agenda: '',
    notes: '',
    decisions: [],
    commitmentsDraft: [],
    source: 'google_calendar',
    ...overrides,
  };
}

test('getCalendarWeekDaysForOffset builds Mon–Sun (Пн–Вс) weeks cleanly across offsets', () => {
  // Dec 5, 2026 is Saturday -> Mon-Sun week is 2026-11-30 .. 2026-12-06
  const base = new Date('2026-12-05T12:00:00');
  const current = getCalendarWeekDaysForOffset(0, base);
  assert.deepEqual(
    current.map((d) => d.key),
    ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
  );
  assert.equal(current[0].isoDate, '2026-11-30');
  assert.equal(current[6].isoDate, '2026-12-06');
  assert.equal(getCalendarWeekLabel(current), '30 ноя — 6 дек 2026');

  const prev = getCalendarWeekDaysForOffset(-1, base);
  assert.equal(prev[0].isoDate, '2026-11-23');
  assert.equal(prev[6].isoDate, '2026-11-29');

  const next = getCalendarWeekDaysForOffset(1, base);
  assert.equal(next[0].isoDate, '2026-12-07');
  assert.equal(next[6].isoDate, '2026-12-13');
});

test('getMeetingsForToday returns strictly 1-day meetings matching todayIso', () => {
  const meetings: Meeting[] = [
    makeMeeting({ id: 'm-past', dateLabel: '2026-12-04 · Пт, 4 дек', dayKey: 'fri' }),
    makeMeeting({ id: 'm-today', dateLabel: '2026-12-05 · Сб, 5 дек', dayKey: 'sat' }),
    makeMeeting({ id: 'm-tomorrow', dateLabel: '2026-12-06 · Вс, 6 дек', dayKey: 'sun' }),
    makeMeeting({ id: 'm-old-sat', dateLabel: '2026-11-28 · Сб, 28 ноя', dayKey: 'sat' }),
  ];

  const todayMeetings = getMeetingsForToday(meetings, '2026-12-05', 'sat');
  assert.deepEqual(
    todayMeetings.map((m) => m.id),
    ['m-today']
  );
});

test('getMeetingsForWeekDay excludes stale past and >7d Google Calendar events and matches exact calendar isoDate', () => {
  const base = new Date('2026-12-05T12:00:00');
  const thisWeek = getCalendarWeekDaysForOffset(0, base);
  const satDay = thisWeek.find((d) => d.key === 'sat')!;
  const monDay = thisWeek.find((d) => d.key === 'mon')!;

  const meetings: Meeting[] = [
    makeMeeting({ id: 'm-stale-gcal', dateLabel: '2026-11-30 · Пн, 30 ноя', dayKey: 'mon', source: 'google_calendar' }),
    makeMeeting({ id: 'm-today-gcal', dateLabel: '2026-12-05 · Сб, 5 дек', dayKey: 'sat', source: 'google_calendar' }),
    makeMeeting({ id: 'm-next-mon-gcal', dateLabel: '2026-12-07 · Пн, 7 дек', dayKey: 'mon', source: 'google_calendar' }),
    makeMeeting({ id: 'm-far-gcal', dateLabel: '2026-12-20 · Вс, 20 дек', dayKey: 'sun', source: 'google_calendar' }),
  ];

  // Monday Nov 30 is in the past relative to Dec 5 -> must NOT appear on current week's Monday
  assert.deepEqual(
    getMeetingsForWeekDay(meetings, monDay, '2026-12-05').map((m) => m.id),
    []
  );

  // Saturday Dec 5 appears on current week's Saturday
  assert.deepEqual(
    getMeetingsForWeekDay(meetings, satDay, '2026-12-05').map((m) => m.id),
    ['m-today-gcal']
  );

  // Next week's Monday (Dec 7) appears on nextWeek[0] and in horizon of current week
  const nextWeek = getCalendarWeekDaysForOffset(1, base);
  assert.deepEqual(
    getMeetingsForWeekDay(meetings, nextWeek[0], '2026-12-05').map((m) => m.id),
    ['m-next-mon-gcal']
  );

  const horizon = getNextWeekHorizonMeetings(meetings, '2026-12-06', '2026-12-05');
  assert.deepEqual(
    horizon.map((m) => m.id),
    ['m-next-mon-gcal']
  );
});

test('formatMeetingDateLabel stays within Firestore 40-char limit and embeds ISO date', () => {
  const label = formatMeetingDateLabel(2026, 11, 5, 6);
  assert.ok(label.length <= 40);
  assert.ok(label.startsWith('2026-12-05'));
});

test('getDynamicDayOptionsForPeriod returns period-dependent dates for today, this_week, next_week, and unscheduled', () => {
  const base = new Date('2026-12-05T12:00:00'); // Saturday Dec 5, 2026

  const todayOpts = getDynamicDayOptionsForPeriod('today', base);
  assert.equal(todayOpts.length, 1);
  assert.equal(todayOpts[0].key, 'sat');
  assert.equal(todayOpts[0].dateLabel, '5 дек');

  const thisWeekOpts = getDynamicDayOptionsForPeriod('this_week', base);
  assert.equal(thisWeekOpts.length, 7);
  assert.equal(thisWeekOpts[0].dateLabel, '30 ноя');
  assert.equal(thisWeekOpts[6].dateLabel, '6 дек');

  const nextWeekOpts = getDynamicDayOptionsForPeriod('next_week', base);
  assert.equal(nextWeekOpts.length, 7);
  assert.equal(nextWeekOpts[0].dateLabel, '7 дек');
  assert.equal(nextWeekOpts[5].dateLabel, '12 дек');

  assert.equal(getDynamicDayOptionsForPeriod('unscheduled', base).length, 0);
  assert.equal(formatPlannedScheduleSummary('next_week', 'sat', base), 'След. неделя · Суббота (12 дек)');
  assert.equal(formatPlannedScheduleSummary('today', 'sat', base), 'Сегодня (Суббота, 5 дек)');
});

test('sortInboxItemsByDate sorts inbox items newest-first and oldest-first cleanly', () => {
  const makeInbox = (id: string, createdAt: string): InboxItem => ({
    id,
    rawText: id,
    itemType: 'task',
    suggestedProjectId: null,
    isLater: false,
    createdAt,
    source: 'user',
  });

  const list = [
    makeInbox('mid', '01.12.2026'),
    makeInbox('old', '10.11.2025'),
    makeInbox('new', '05.12.2026'),
  ];

  assert.deepEqual(
    sortInboxItemsByDate(list, 'desc').map((i) => i.id),
    ['new', 'mid', 'old']
  );
  assert.deepEqual(
    sortInboxItemsByDate(list, 'asc').map((i) => i.id),
    ['old', 'mid', 'new']
  );
});
