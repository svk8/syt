import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_APP_STATE } from '../data/seedData';
import { parseVoiceCommand } from './voiceParser';

test('parseVoiceCommand splits multi-intent speech into meeting, task, and later idea', () => {
  const input =
    'В среду в 15:00 созвон по ТКБ и QR-пополнению, ещё задача в Разрыв уточнить план, и идея в потом изучить новый шлюз';
  const result = parseVoiceCommand(
    input,
    INITIAL_APP_STATE.tasks,
    INITIAL_APP_STATE.projects,
    INITIAL_APP_STATE.people
  );

  assert.equal(result.length, 3);
  assert.equal(result[0].kind, 'meeting');
  assert.equal(result[0].dayKey, 'wed');
  assert.equal(result[0].startTime, '15:00');
  assert.equal(result[0].projectId, 'proj-infrapay');

  assert.equal(result[1].kind, 'task');
  assert.equal(result[1].projectId, 'proj-razryv');

  assert.equal(result[2].kind, 'idea_later');
});

test('parseVoiceCommand recognizes delegation to real team member Питер', () => {
  const result = parseVoiceCommand(
    'Поручи Питеру проверить комиссии по L-card до пятницы',
    INITIAL_APP_STATE.tasks,
    INITIAL_APP_STATE.projects,
    INITIAL_APP_STATE.people
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].kind, 'delegation');
  assert.equal(result[0].assigneeName, 'Питер');
  assert.equal(result[0].projectId, 'proj-cards-pilot');
  assert.equal(result[0].dayKey, 'fri');
});

test('parseVoiceCommand parses schedule rescheduling command with affected tasks', () => {
  const result = parseVoiceCommand(
    'Перенеси несрочное с четверга на пятницу',
    INITIAL_APP_STATE.tasks,
    INITIAL_APP_STATE.projects,
    INITIAL_APP_STATE.people
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].kind, 'reschedule');
  assert.equal(result[0].rescheduleFromDay, 'thu');
  assert.equal(result[0].rescheduleToDay, 'fri');
  assert.ok((result[0].affectedTaskIds?.length ?? 0) >= 1);
});
