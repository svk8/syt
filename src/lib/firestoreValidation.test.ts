import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertValidPayloadInvariant,
  createSafeId,
  FIELD_LIMITS,
  isValidId,
  toFinancialRecordPayload,
  toProjectPayload,
  toTaskPayload,
} from './firestoreValidation.ts';
import { INITIAL_APP_STATE } from '../data/seedData.ts';

const UID_A = 'user_owner_alpha_123';
const UID_B = 'user_attacker_beta_456';
const KNOWN_PROJECTS = new Set(INITIAL_APP_STATE.projects.map((p) => p.id));

test('createSafeId always produces firestore-rules-compliant IDs', () => {
  const id = createSafeId('task-test!');
  assert.equal(isValidId(id), true);
  assert.ok(id.length <= FIELD_LIMITS.idMax);
});

test('Dirty Dozen #1/#2: rejects cross-user ownerId spoofing and unverified email', () => {
  const payload = toTaskPayload(UID_B, INITIAL_APP_STATE.tasks[0]);
  const resSpoof = assertValidPayloadInvariant('task', 'task-1', payload, UID_A, true, KNOWN_PROJECTS);
  assert.equal(resSpoof.ok, false);

  const validOwned = toTaskPayload(UID_A, INITIAL_APP_STATE.tasks[0]);
  const resUnverified = assertValidPayloadInvariant('task', 'task-1', validOwned, UID_A, false, KNOWN_PROJECTS);
  assert.equal(resUnverified.ok, false);
});

test('Dirty Dozen #3: rejects shadow ghost fields on task payload', () => {
  const payload = {
    ...toTaskPayload(UID_A, INITIAL_APP_STATE.tasks[0]),
    isAdmin: true,
  };
  const res = assertValidPayloadInvariant('task', 'task-1', payload, UID_A, true, KNOWN_PROJECTS);
  assert.equal(res.ok, false);
});

test('Dirty Dozen #7/#8: rejects poisoned document ID and oversized title', () => {
  const payload = toTaskPayload(UID_A, INITIAL_APP_STATE.tasks[0]);
  const badId = assertValidPayloadInvariant('task', 'bad..id/../../junk', payload, UID_A, true, KNOWN_PROJECTS);
  assert.equal(badId.ok, false);

  const oversized = { ...payload, title: 'x'.repeat(FIELD_LIMITS.taskTitleMax + 1) };
  const badLen = assertValidPayloadInvariant('task', 'task-1', oversized, UID_A, true, KNOWN_PROJECTS);
  assert.equal(badLen.ok, false);
});

test('Dirty Dozen #9/#10: rejects unbounded project blockers and orphaned stage projectId', () => {
  const projectPayload = {
    ...toProjectPayload(UID_A, INITIAL_APP_STATE.projects[0]),
    blockers: Array.from({ length: 40 }, (_, i) => `b-${i}`),
  };
  const badProj = assertValidPayloadInvariant('project', 'proj-1', projectPayload, UID_A, true, KNOWN_PROJECTS);
  assert.equal(badProj.ok, false);

  const orphanStage = {
    ownerId: UID_A,
    projectId: 'proj-non-existent',
    title: 'Stage X',
    status: 'pending',
    order: 1,
  };
  const badStage = assertValidPayloadInvariant('stage', 'st-1', orphanStage, UID_A, true, KNOWN_PROJECTS);
  assert.equal(badStage.ok, false);
});

test('toFinancialRecordPayload isolates contour and enforces currency/category limits', () => {
  const fin = toFinancialRecordPayload(UID_A, {
    id: 'fin-1',
    amount: 1500,
    currency: 'USDT',
    date: '05.12.2026',
    category: 'AlfaBroker',
    direction: 'income',
    projectId: null,
    contour: 'personal',
    stageType: 'actual',
    source: 'user',
    isConfirmed: true,
    note: 'Личная запись',
  });
  assert.equal(fin.contour, 'personal');
  assert.equal(fin.ownerId, UID_A);
  assert.equal(fin.stageType, 'actual');
});

import {
  normalizeReminderPrefs,
  toPrivateIntegrationsPayload,
} from './firestoreValidation.ts';

test('normalizeReminderPrefs clamps/sorts/deduplicates custom lead minutes and sets safe defaults', () => {
  const normalized = normalizeReminderPrefs({
    enabled: true,
    meetingLeadMinutes: [180, 15, 60, 15, -5, 99999, 45.4],
    notifyNewBedrinTasks: false,
    notifyWeeklyReviewDay: true,
  });
  assert.deepEqual(normalized.meetingLeadMinutes, [15, 45, 60, 180]);
  assert.equal(normalized.notifyNewBedrinTasks, false);
  assert.equal(normalized.notifyWeeklyReviewDay, true);
});

test('toPrivateIntegrationsPayload strips unsafe gcalUrl schemes and trims token', () => {
  const safe = toPrivateIntegrationsPayload(UID_A, {
    yougileToken: '  yg_token_123  ',
    gcalUrl: '  webcal://calendar.google.com/calendar/ical/test/basic.ics  ',
  });
  assert.equal(safe.ownerId, UID_A);
  assert.equal(safe.yougileToken, 'yg_token_123');
  assert.equal(safe.gcalUrl, 'webcal://calendar.google.com/calendar/ical/test/basic.ics');

  const unsafe = toPrivateIntegrationsPayload(UID_A, {
    yougileToken: 'tok',
    gcalUrl: 'javascript:alert(1)',
  });
  assert.equal(unsafe.gcalUrl, '');
});

