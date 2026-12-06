import assert from 'node:assert/strict';
import test from 'node:test';
import { Meeting } from '../types/weekflow';
import { EVENT_TYPE_CONFIG, getEventActionLink } from './eventRules';

test('EVENT_TYPE_CONFIG provides Russian labels and badges for all 4 types', () => {
  assert.equal(EVENT_TYPE_CONFIG.meeting.label, 'Встреча');
  assert.equal(EVENT_TYPE_CONFIG.call.label, 'Звонок');
  assert.equal(EVENT_TYPE_CONFIG.messenger.label, 'Написать');
  assert.equal(EVENT_TYPE_CONFIG.note.label, 'Заметка');
});

test('getEventActionLink handles video meeting links', () => {
  const m: Meeting = {
    id: 'm-1',
    title: 'Совет директоров',
    dateLabel: '2026-12-05',
    dayKey: 'sat',
    startTime: '12:00',
    durationMinutes: 45,
    participants: [],
    meetingUrl: 'https://meet.google.com/xyz-uvwx-rst',
    projectId: null,
    agenda: '',
    notes: '',
    decisions: [],
    commitmentsDraft: [],
    source: 'user',
    eventType: 'meeting',
  };

  const action = getEventActionLink(m);
  assert.ok(action);
  assert.equal(action.kind, 'video');
  assert.equal(action.label, 'Войти в созвон');
  assert.equal(action.href, 'https://meet.google.com/xyz-uvwx-rst');
});

test('getEventActionLink handles phone call tel: links', () => {
  const m: Meeting = {
    id: 'm-call',
    title: 'Звонок в банк',
    dateLabel: '2026-12-05',
    dayKey: 'sat',
    startTime: '14:00',
    durationMinutes: 20,
    participants: [],
    location: '+7 (999) 123-45-67',
    projectId: null,
    agenda: '',
    notes: '',
    decisions: [],
    commitmentsDraft: [],
    source: 'user',
    eventType: 'call',
  };

  const action = getEventActionLink(m);
  assert.ok(action);
  assert.equal(action.kind, 'phone');
  assert.equal(action.label, 'Позвонить');
  assert.equal(action.href, 'tel:+79991234567');
});

test('getEventActionLink handles Telegram handles and links for messenger', () => {
  const m: Meeting = {
    id: 'm-msg',
    title: 'Написать Питеру по комиссии карт',
    dateLabel: '2026-12-05',
    dayKey: 'sat',
    startTime: '16:00',
    durationMinutes: 15,
    participants: [],
    location: '@piter_bank',
    projectId: null,
    agenda: '',
    notes: '',
    decisions: [],
    commitmentsDraft: [],
    source: 'user',
    eventType: 'messenger',
  };

  const action = getEventActionLink(m);
  assert.ok(action);
  assert.equal(action.kind, 'telegram');
  assert.equal(action.label, 'Написать в Telegram');
  assert.equal(action.href, 'https://t.me/piter_bank');
});
