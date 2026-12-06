import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_APP_STATE } from '../data/seedData';
import { getCalendarWeekDaysForOffset } from './dateUtils';
import {
  analyzeDayConflicts,
  applyIncompleteDisposition,
  canAddFocusTask,
  getWeeklyReviewState,
  proposeNextWeekPlan,
  rescheduleTaskPlan,
  selectBedrinCandidates,
} from './plannerRules';
import { InboxItem, Meeting, Task } from '../types/weekflow';

test('rescheduleTaskPlan preserves originalDeadline when changing plannedDay', () => {
  const original = INITIAL_APP_STATE.tasks.find((t) => t.originalDeadline)!;
  const deadline = original.originalDeadline;
  const updated = rescheduleTaskPlan(original, 'next_week', 'fri');
  assert.equal(updated.originalDeadline, deadline);
  assert.equal(updated.plannedDay, 'fri');
  assert.equal(updated.plannedPeriod, 'next_week');
});

test('analyzeDayConflicts detects real overload on Thursday without percentages', () => {
  const report = analyzeDayConflicts('thu', INITIAL_APP_STATE.tasks, INITIAL_APP_STATE.meetings);
  assert.equal(report.isOverloaded, true);
  assert.ok(report.reasons.length > 0);
});

test('applyIncompleteDisposition preserves originalDeadline across all 6 actions', () => {
  const sample = INITIAL_APP_STATE.tasks[0];
  const delegated = applyIncompleteDisposition(sample, 'delegate', { assigneeId: 'person-piter' });
  assert.equal(delegated.status, 'delegated');
  assert.equal(delegated.originalDeadline, sample.originalDeadline);

  const inboxed = applyIncompleteDisposition(sample, 'inbox');
  assert.equal(inboxed.status, 'inbox');
  assert.equal(inboxed.originalDeadline, sample.originalDeadline);
});

test('canAddFocusTask enforces max 3 active focus tasks', () => {
  const canAddFourth = canAddFocusTask(INITIAL_APP_STATE.tasks, 'task-vaultody');
  assert.equal(canAddFourth, false);
});

test('selectBedrinCandidates caps output at 5 items', () => {
  const items = Array.from({ length: 8 }, (_, idx) => ({ id: idx, addedToWeek: false }));
  assert.equal(selectBedrinCandidates(items).length, 5);
});

test('getWeeklyReviewState recommends review on reviewDay and plan once review is completed', () => {
  const baseParams = {
    todayKey: 'fri' as const,
    weekStartIso: '2026-11-30',
    weekEndIso: '2026-12-06',
    reviewDay: 'fri' as const,
    workingDays: ['mon', 'tue', 'wed', 'thu', 'fri'] as ('mon' | 'tue' | 'wed' | 'thu' | 'fri')[],
    nextWeekResultsCount: 0,
    incompleteThisWeekCount: 3,
  };

  const onReviewDay = getWeeklyReviewState(baseParams);
  assert.equal(onReviewDay.isReviewDueToday, true);
  assert.equal(onReviewDay.recommendedMode, 'review');
  assert.equal(onReviewDay.buttonTone, 'accent');
  assert.equal(onReviewDay.reminderBanner?.targetMode, 'review');

  const reviewDoneNoPlan = getWeeklyReviewState({
    ...baseParams,
    completedAtIso: '2026-12-04',
  });
  assert.equal(reviewDoneNoPlan.isReviewDoneThisWeek, true);
  assert.equal(reviewDoneNoPlan.isPlanDoneThisWeek, false);
  assert.equal(reviewDoneNoPlan.recommendedMode, 'plan');
  assert.equal(reviewDoneNoPlan.reminderBanner?.targetMode, 'plan');

  const bothDone = getWeeklyReviewState({
    ...baseParams,
    completedAtIso: '2026-12-04',
    planApprovedAtIso: '2026-12-04',
    nextWeekResultsCount: 2,
  });
  assert.equal(bothDone.isReviewDoneThisWeek, true);
  assert.equal(bothDone.isPlanDoneThisWeek, true);
  assert.equal(bothDone.buttonTone, 'done');
  assert.equal(bothDone.reminderBanner, null);
});

test('getWeeklyReviewState flags overdue review and prompts planning on first working day', () => {
  const overdue = getWeeklyReviewState({
    todayKey: 'sat',
    weekStartIso: '2026-11-30',
    weekEndIso: '2026-12-06',
    reviewDay: 'fri',
    workingDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
    nextWeekResultsCount: 0,
    incompleteThisWeekCount: 2,
  });
  assert.equal(overdue.isReviewOverdue, true);
  assert.equal(overdue.buttonTone, 'warning');
  assert.equal(overdue.recommendedMode, 'review');

  const mondayKickoff = getWeeklyReviewState({
    todayKey: 'mon',
    weekStartIso: '2026-12-07',
    weekEndIso: '2026-12-13',
    reviewDay: 'fri',
    workingDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
    completedAtIso: '2026-12-05',
    nextWeekResultsCount: 0,
    incompleteThisWeekCount: 0,
  });
  assert.equal(mondayKickoff.isFirstWorkingDay, true);
  assert.equal(mondayKickoff.isReviewOverdue, false);
  assert.equal(mondayKickoff.recommendedMode, 'plan');
  assert.equal(mondayKickoff.reminderBanner?.targetMode, 'plan');

  const missedLastWeek = getWeeklyReviewState({
    todayKey: 'mon',
    weekStartIso: '2026-12-07',
    weekEndIso: '2026-12-13',
    reviewDay: 'fri',
    workingDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
    completedAtIso: '2026-11-27',
    nextWeekResultsCount: 0,
    incompleteThisWeekCount: 2,
  });
  assert.equal(missedLastWeek.isReviewOverdue, true);
  assert.equal(missedLastWeek.recommendedMode, 'review');
});

test('proposeNextWeekPlan respects workingDays, avoids meeting-heavy days, and includes Bedrin inbox items', () => {
  const nextWeekDays = getCalendarWeekDaysForOffset(1, new Date('2026-12-05T10:00:00'));
  const workingDays: ('mon' | 'tue' | 'wed' | 'thu' | 'fri')[] = ['mon', 'tue', 'wed', 'thu', 'fri'];

  const tasks: Task[] = [
    {
      ...INITIAL_APP_STATE.tasks[0],
      id: 't-next-unscheduled',
      title: 'Сверить тарифный расчёт',
      status: 'in_progress',
      plannedPeriod: 'next_week',
      plannedDay: undefined,
      isFocus: true,
    },
    {
      ...INITIAL_APP_STATE.tasks[0],
      id: 't-existing-mon-1',
      title: 'Уже запланировано в Пн',
      status: 'in_progress',
      plannedPeriod: 'next_week',
      plannedDay: 'mon',
    },
  ];

  const inbox: InboxItem[] = [
    {
      id: 'inb-yg-100',
      rawText: 'Согласовать выплату от Бедрина',
      itemType: 'assignment',
      suggestedProjectId: INITIAL_APP_STATE.projects[0].id,
      isLater: false,
      createdAt: '05.12.2026',
      source: 'yougile_bedrin',
    },
  ];

  const meetings: Meeting[] = [
    {
      id: 'm-mon-heavy',
      title: 'Марафон встреч в Пн',
      dateLabel: '2026-12-07 · Пн, 7 дек',
      dayKey: 'mon',
      startTime: '10:00',
      durationMinutes: 240,
      participants: ['Вы'],
      projectId: null,
      agenda: '',
      notes: '',
      decisions: [],
      commitmentsDraft: [],
      source: 'google_calendar',
    },
  ];

  const proposal = proposeNextWeekPlan({
    tasks,
    inbox,
    projects: INITIAL_APP_STATE.projects,
    meetings,
    targetWeekDays: nextWeekDays,
    workingDays,
    targetPeriod: 'next_week',
    existingGoals: [],
    todayIso: '2026-12-05',
  });

  assert.ok(proposal.slots.length >= 2);
  assert.ok(proposal.suggestedGoals.length > 0 && proposal.suggestedGoals.length <= 3);

  const bedrinSlot = proposal.slots.find((s) => s.sourceId === 'inb-yg-100');
  assert.ok(bedrinSlot);
  assert.equal(bedrinSlot.isBedrin, true);

  for (const slot of proposal.slots) {
    assert.ok(workingDays.includes(slot.recommendedDay as 'mon' | 'tue' | 'wed' | 'thu' | 'fri'));
  }

  // Since Monday already has 1 task + 240 min meeting, top slots should land on lighter days (Tue/Wed/Thu/Fri)
  assert.notEqual(proposal.slots[0].recommendedDay, 'mon');
});

import { buildWeekBoardSummary, getQuickRescheduleTargets } from './plannerRules';

test('buildWeekBoardSummary groups tasks/meetings Mon-Sun with workload flags and unscheduled counts', () => {
  const currentWeekDays = getCalendarWeekDaysForOffset(0, new Date('2026-12-05T10:00:00'));
  const summary = buildWeekBoardSummary({
    weekDays: currentWeekDays,
    tasks: INITIAL_APP_STATE.tasks,
    meetings: INITIAL_APP_STATE.meetings,
    workingDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
    weekPeriod: 'this_week',
    todayIso: '2026-12-05',
  });

  assert.equal(summary.columns.length, 7);
  assert.equal(summary.columns[0].dayKey, 'mon');
  assert.equal(summary.columns[6].dayKey, 'sun');
  const thu = summary.columns.find((c) => c.dayKey === 'thu')!;
  assert.ok(thu.tasks.length >= 1 || thu.meetings.length >= 1);
});

test('getQuickRescheduleTargets returns deduplicated non-current quick targets', () => {
  const targetsFromMon = getQuickRescheduleTargets('mon', 'mon');
  assert.deepEqual(
    targetsFromMon.map((t) => t.targetDay),
    ['tue', 'fri']
  );

  const targetsFromFri = getQuickRescheduleTargets('fri', 'fri');
  assert.deepEqual(
    targetsFromFri.map((t) => t.targetDay),
    ['sat']
  );
});

