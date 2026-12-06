import assert from 'node:assert/strict';
import test from 'node:test';
import { parseICalToMeetings } from './icalParser.ts';
import { FIELD_LIMITS, isValidId, toMeetingPayload } from './firestoreValidation.ts';

test('parseICalToMeetings filters out historical events and events beyond 7 days', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:old-event-2024',
    'DTSTART:20240501T100000',
    'DTEND:20240501T110000',
    'SUMMARY:Old 2024 Meeting',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:today-event-1',
    'DTSTART:20261205T140000',
    'DTEND:20261205T144500',
    'SUMMARY:Today Sync',
    'LOCATION:https://meet.google.com/abc-defg-hij',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:next-week-far',
    'DTSTART:20261220T100000',
    'DTEND:20261220T110000',
    'SUMMARY:Far Future Meeting',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const result = parseICalToMeetings(ics, { todayIso: '2026-12-05' });
  assert.equal(result.totalEventsInFeed, 3);
  assert.equal(result.meetings.length, 1);
  assert.equal(result.meetings[0].title, 'Today Sync');
  assert.equal(result.meetings[0].durationMinutes, 45);
  assert.equal(result.meetings[0].dayKey, 'sat');
  assert.equal(result.meetings[0].meetingUrl, 'https://meet.google.com/abc-defg-hij');
});

test('parseICalToMeetings generates unique Firestore-valid IDs even when UIDs collide or repeat', () => {
  const sharedUid = '6lgjge1m60r30b9pc4pjib9kc4pj4bb1chj32b9ockrjiohh@google.com';
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    `UID:${sharedUid}`,
    'DTSTART:20261205T100000',
    'DTEND:20261205T103000',
    'SUMMARY:Instance 1',
    'END:VEVENT',
    'BEGIN:VEVENT',
    `UID:${sharedUid}`,
    'DTSTART:20261205T100000',
    'DTEND:20261205T103000',
    'SUMMARY:Instance 2 Same Slot',
    'END:VEVENT',
    'BEGIN:VEVENT',
    `UID:${sharedUid}`,
    'DTSTART:20261207T100000',
    'DTEND:20261207T110000',
    'SUMMARY:Instance 3 Monday',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const result = parseICalToMeetings(ics, { todayIso: '2026-12-05' });
  assert.equal(result.meetings.length, 3);

  const ids = result.meetings.map((m) => m.id);
  const uniqueIds = new Set(ids);
  assert.equal(uniqueIds.size, 3);

  for (const m of result.meetings) {
    assert.equal(isValidId(m.id), true);
    const payload = toMeetingPayload('user_123', m);
    assert.ok(payload.title.length >= 1 && payload.title.length <= FIELD_LIMITS.meetingTitleMax);
    assert.ok(payload.dateLabel.length >= 1 && payload.dateLabel.length <= FIELD_LIMITS.dateLabelMax);
  }
});

test('parseICalToMeetings expands weekly RRULE into upcoming 7-day window and skips cancelled events', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:weekly-standup',
    'DTSTART:20261102T110000',
    'DTEND:20261102T113000',
    'RRULE:FREQ=WEEKLY',
    'SUMMARY:Weekly Standup',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:cancelled-evt',
    'DTSTART:20261206T120000',
    'STATUS:CANCELLED',
    'SUMMARY:Cancelled Call',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const result = parseICalToMeetings(ics, { todayIso: '2026-12-05' });
  // 2026-11-02 is a Monday -> next Monday in [2026-12-05..2026-12-12] is 2026-12-07
  assert.equal(result.meetings.length, 1);
  assert.equal(result.meetings[0].title, 'Weekly Standup');
  assert.equal(result.meetings[0].dayKey, 'mon');
});

test('toMeetingPayload protects against empty title/dateLabel and invalid dayKey', () => {
  const payload = toMeetingPayload('user_123', {
    id: 'meet-gcal-1',
    title: '   ',
    dateLabel: '',
    dayKey: 'invalid' as unknown as 'sat',
    startTime: '',
    durationMinutes: Number.NaN,
    participants: ['Вы'],
    projectId: null,
    agenda: '',
    notes: '',
    decisions: [],
    commitmentsDraft: [],
    source: 'google_calendar',
  });

  assert.ok(payload.title.length >= 1);
  assert.ok(payload.dateLabel.length >= 1);
  assert.equal(payload.dayKey, 'sat');
  assert.equal(payload.startTime, '10:00');
  assert.equal(payload.durationMinutes, 30);
});

import { extractSafeMeetingUrl, isSafeHttpUrl } from './icalParser.ts';

test('extractSafeMeetingUrl prioritizes video call URLs from X-GOOGLE-CONFERENCE/DESCRIPTION and strips trailing chars', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:zoom-conf-1',
    'DTSTART:20261205T150000',
    'DTEND:20261205T160000',
    'SUMMARY:Partner Zoom Call',
    'DESCRIPTION:Agenda: https://docs.example.com/brief. Call link: <https://us02web.zoom.us/j/9988776655?pwd=xyz>;',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:gmeet-conf-2',
    'DTSTART:20261205T170000',
    'DTEND:20261205T173000',
    'SUMMARY:Google Meet Event',
    'X-GOOGLE-CONFERENCE:https://meet.google.com/aaa-bbbb-ccc',
    'LOCATION:Office',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const parsed = parseICalToMeetings(ics, { todayIso: '2026-12-05' });
  assert.equal(parsed.meetings.length, 2);
  assert.equal(parsed.meetings[0].meetingUrl, 'https://us02web.zoom.us/j/9988776655?pwd=xyz');
  assert.equal(parsed.meetings[1].meetingUrl, 'https://meet.google.com/aaa-bbbb-ccc');

  assert.equal(isSafeHttpUrl('javascript:alert(1)'), null);
  assert.equal(
    extractSafeMeetingUrl({ description: 'Join via https://telemost.yandex.ru/j/12345)' }),
    'https://telemost.yandex.ru/j/12345'
  );
});

