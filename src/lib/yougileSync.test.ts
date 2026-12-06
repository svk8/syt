import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_APP_STATE } from '../data/seedData.ts';
import { buildYouGileInboxId, extractYouGileTasksFromBedrin } from './yougileSync.ts';

test('extractYouGileTasksFromBedrin pulls open tasks created by Andrey Bedrin including old ones and deduplicates', () => {
  const users = [
    { id: 'u-owner', realName: 'Владелец', email: 'ex@alfabroker.kg' },
    { id: 'u-bedrin', realName: 'Андрей Бедрин', email: 'bedrin@company.ru' },
    { id: 'u-other', realName: 'Коллега', email: 'other@company.ru' },
  ];
  const boards = [{ id: 'b-1', title: 'ИнфраПей' }];
  const columns = [{ id: 'c-1', title: 'В работе', boardId: 'b-1' }];

  const rawTasks = [
    {
      id: 'task-old-1',
      idTaskCommon: 'INF-12',
      title: 'Старая задача от Бедрина',
      description: '<p>Проверить договор</p>',
      columnId: 'c-1',
      createdBy: 'u-bedrin',
      assigned: ['u-owner'],
      timestamp: new Date('2025-11-10T10:00:00Z').getTime(),
      completed: false,
    },
    {
      id: 'task-new-2',
      idTaskCommon: 'INF-99',
      title: 'Новая задача от Бедрина',
      columnId: 'c-1',
      createdBy: 'u-bedrin',
      assigned: ['u-owner'],
      timestamp: new Date('2026-12-05T11:00:00Z').getTime(),
      completed: false,
    },
    {
      id: 'task-completed',
      title: 'Уже закрытая',
      createdBy: 'u-bedrin',
      assigned: ['u-owner'],
      completed: true,
    },
    {
      id: 'task-other-author',
      title: 'Не от Бедрина',
      createdBy: 'u-other',
      assigned: ['u-owner'],
      completed: false,
    },
    {
      id: 'task-already-dismissed',
      title: 'Убранная ранее',
      createdBy: 'u-bedrin',
      assigned: ['u-owner'],
      completed: false,
    },
  ];

  const dismissed = new Set<string>([buildYouGileInboxId('task-already-dismissed')]);
  const nowMs = new Date('2026-12-05T12:00:00Z').getTime();

  const res = extractYouGileTasksFromBedrin({
    rawTasks,
    users,
    boards,
    columns,
    projects: INITIAL_APP_STATE.projects,
    existingInbox: [],
    existingTasks: [],
    dismissedIds: dismissed,
    ownerEmail: 'ex@alfabroker.kg',
    nowMs,
  });

  assert.equal(res.bedrinFound, true);
  assert.equal(res.matchedTasksCount, 3);
  assert.equal(res.newInboxItems.length, 2);
  // Newest first
  assert.match(res.newInboxItems[0].rawText, /INF-99.*Новая задача от Бедрина/);
  assert.equal(res.newInboxItems[0].source, 'yougile_bedrin');
  assert.equal(res.newInboxItems[0].suggestedProjectId, 'proj-infrapay');
  // Old task without deadline included
  assert.match(res.newInboxItems[1].rawText, /INF-12.*Старая задача от Бедрина/);
  assert.equal(res.newInboxItems[1].createdAt, '10.11.2025');
});

test('extractYouGileTasksFromBedrin excludes tasks with deadline over 1 month away or past, while keeping tasks without deadline', () => {
  const users = [
    { id: 'u-owner', realName: 'Владелец', email: 'ex@alfabroker.kg' },
    { id: 'u-bedrin', realName: 'Андрей Бедрин', email: 'bedrin@company.ru' },
  ];
  const nowMs = new Date('2026-12-05T12:00:00Z').getTime();

  const rawTasks = [
    {
      id: 't-no-dl-old',
      title: 'Давняя без срока',
      createdBy: 'u-bedrin',
      assigned: ['u-owner'],
      timestamp: new Date('2025-05-01T10:00:00Z').getTime(),
      completed: false,
    },
    {
      id: 't-dl-deleted',
      title: 'Снятый дедлайн (без срока)',
      createdBy: 'u-bedrin',
      assigned: ['u-owner'],
      deadline: { deadline: new Date('2027-06-01T10:00:00Z').getTime(), deleted: true },
      completed: false,
    },
    {
      id: 't-dl-soon',
      title: 'Срок в пределах месяца',
      createdBy: 'u-bedrin',
      assigned: ['u-owner'],
      deadline: { deadline: new Date('2026-12-20T10:00:00Z').getTime() },
      completed: false,
    },
    {
      id: 't-dl-far-future',
      title: 'Срок больше месяца вперёд',
      createdBy: 'u-bedrin',
      assigned: ['u-owner'],
      deadline: { deadline: new Date('2027-02-10T10:00:00Z').getTime() },
      completed: false,
    },
    {
      id: 't-dl-far-past',
      title: 'Срок больше месяца назад',
      createdBy: 'u-bedrin',
      assigned: ['u-owner'],
      deadline: { deadline: new Date('2026-10-15T10:00:00Z').getTime() },
      completed: false,
    },
  ];

  const res = extractYouGileTasksFromBedrin({
    rawTasks,
    users,
    boards: [],
    columns: [],
    projects: INITIAL_APP_STATE.projects,
    existingInbox: [],
    existingTasks: [],
    dismissedIds: new Set(),
    ownerEmail: 'ex@alfabroker.kg',
    nowMs,
  });

  const titles = res.newInboxItems.map((i) => i.rawText);
  assert.equal(titles.length, 3);
  assert.ok(titles.includes('Давняя без срока'));
  assert.ok(titles.includes('Снятый дедлайн (без срока)'));
  assert.ok(titles.includes('Срок в пределах месяца'));
});

import { getYouGileTaskUrl, reconcileYouGileRemotes } from './yougileSync.ts';

test('getYouGileTaskUrl builds safe https URL and rejects invalid IDs', () => {
  assert.equal(
    getYouGileTaskUrl('abc-123_DEF'),
    'https://www.yougile.com/team/tasks/abc-123_DEF'
  );
  assert.equal(getYouGileTaskUrl('javascript:alert(1)'), null);
  assert.equal(getYouGileTaskUrl(''), null);
});

test('reconcileYouGileRemotes closes inbox items and active tasks marked completed/archived/deleted remotely', () => {
  const rawTasks = [
    { id: 'ext-done-1', title: 'Done remotely', completed: true },
    { id: 'ext-arch-2', title: 'Archived remotely', archived: true },
    { id: 'ext-open-3', title: 'Still open', completed: false },
  ];

  const existingInbox = [
    {
      id: buildYouGileInboxId('ext-done-1'),
      rawText: 'Task 1',
      itemType: 'assignment' as const,
      suggestedProjectId: null,
      isLater: false,
      createdAt: '05.12.2026',
      source: 'yougile_bedrin' as const,
    },
    {
      id: buildYouGileInboxId('ext-open-3'),
      rawText: 'Task 3',
      itemType: 'assignment' as const,
      suggestedProjectId: null,
      isLater: false,
      createdAt: '05.12.2026',
      source: 'yougile_bedrin' as const,
    },
  ];

  const existingTasks = [
    {
      ...INITIAL_APP_STATE.tasks[0],
      id: 't-yg-2',
      externalId: 'ext-arch-2',
      status: 'in_progress' as const,
      source: 'yougile_bedrin' as const,
    },
    {
      ...INITIAL_APP_STATE.tasks[0],
      id: 't-yg-open',
      externalId: 'ext-open-3',
      status: 'in_progress' as const,
      source: 'yougile_bedrin' as const,
    },
  ];

  const rec = reconcileYouGileRemotes({ rawTasks, existingInbox, existingTasks });
  assert.deepEqual(rec.closedInboxIds, [buildYouGileInboxId('ext-done-1')]);
  assert.deepEqual(rec.completedTaskIds, ['t-yg-2']);
});

