import assert from 'node:assert/strict';
import test from 'node:test';
import { Meeting, ReminderPreferences, Task, WeeklyReview } from '../types/weekflow.ts';
import {
  evaluateDueMeetingReminders,
  evaluateDueReminders,
  formatLeadMinutesLabel,
  isTimeInQuietHours,
  parseMeetingLocalStart,
} from './reminderRules.ts';

const basePrefs: ReminderPreferences = {
  enabled: true,
  meetingLeadMinutes: [15, 60, 180, 1440],
  notifyNewBedrinTasks: true,
  notifyWeeklyReviewDay: true,
  notifyTaskDeadlines: true,
  notifyNextWeekPlan: true,
  notifyStaleWaiting: true,
  notifyMorningBriefing: true,
  morningBriefingTime: '09:00',
  quietHoursEnabled: true,
  quietHoursStart: '22:00',
  quietHoursEnd: '08:30',
};

const sampleMeeting: Meeting = {
  id: 'meet-test-1',
  title: 'Созвон по InfraPay',
  dateLabel: '2026-12-05 · Сб, 5 дек',
  dayKey: 'sat',
  startTime: '15:00',
  durationMinutes: 45,
  participants: ['Вы'],
  meetingUrl: 'https://meet.google.com/abc-defg-hij',
  projectId: null,
  agenda: '',
  notes: '',
  decisions: [],
  commitmentsDraft: [],
  source: 'google_calendar',
};

const sampleTasks: Task[] = [
  {
    id: 'task-main-today',
    title: 'Запустить QR-пополнение в ТКБ',
    status: 'in_progress',
    projectId: 'proj-infra',
    assigneeId: 'person-owner',
    creatorId: 'person-owner',
    isFocus: true,
    isMainResult: true,
    isPersonal: false,
    isNonUrgent: false,
    plannedPeriod: 'today',
    plannedDay: 'sat',
    originalDeadline: '2026-12-05',
    subtasks: [],
    dependencies: [],
    source: 'user',
    verificationStatus: 'confirmed',
    history: [],
  },
  {
    id: 'task-overdue',
    title: 'Подготовить финмодель карты AlfaBroker',
    status: 'in_progress',
    projectId: 'proj-infra',
    assigneeId: 'person-owner',
    creatorId: 'person-owner',
    isFocus: false,
    isMainResult: false,
    isPersonal: false,
    isNonUrgent: false,
    plannedPeriod: 'this_week',
    plannedDay: 'thu',
    originalDeadline: '2026-12-04',
    subtasks: [],
    dependencies: [],
    source: 'user',
    verificationStatus: 'confirmed',
    history: [],
  },
  {
    id: 'task-waiting',
    title: 'Проверить актуальные тарифы ESB',
    status: 'in_progress',
    projectId: null,
    assigneeId: 'person-piter',
    creatorId: 'person-owner',
    isFocus: false,
    isMainResult: false,
    isPersonal: false,
    isNonUrgent: false,
    waitingOn: 'Питер (ответ из банка)',
    plannedPeriod: 'this_week',
    plannedDay: 'fri',
    subtasks: [],
    dependencies: [],
    source: 'user',
    verificationStatus: 'confirmed',
    history: [],
  },
];

test('formatLeadMinutesLabel formats presets and custom intervals in Russian', () => {
  assert.equal(formatLeadMinutesLabel(15), '15 мин');
  assert.equal(formatLeadMinutesLabel(60), '1 час');
  assert.equal(formatLeadMinutesLabel(180), '3 часа');
  assert.equal(formatLeadMinutesLabel(1440), '1 день');
  assert.equal(formatLeadMinutesLabel(45), '45 мин');
});

test('isTimeInQuietHours accurately computes day and overnight ranges', () => {
  // Overnight 22:00 to 08:30
  assert.equal(isTimeInQuietHours('23:15', '22:00', '08:30'), true);
  assert.equal(isTimeInQuietHours('03:00', '22:00', '08:30'), true);
  assert.equal(isTimeInQuietHours('08:29', '22:00', '08:30'), true);
  assert.equal(isTimeInQuietHours('08:30', '22:00', '08:30'), false);
  assert.equal(isTimeInQuietHours('12:00', '22:00', '08:30'), false);
  assert.equal(isTimeInQuietHours('21:59', '22:00', '08:30'), false);

  // Day window 13:00 to 15:00
  assert.equal(isTimeInQuietHours('14:00', '13:00', '15:00'), true);
  assert.equal(isTimeInQuietHours('12:59', '13:00', '15:00'), false);
  assert.equal(isTimeInQuietHours('15:01', '13:00', '15:00'), false);
});

test('parseMeetingLocalStart resolves exact dateLabel ISO and startTime', () => {
  const dt = parseMeetingLocalStart(sampleMeeting, new Date('2026-12-05T10:00:00'));
  assert.ok(dt);
  assert.equal(dt.getFullYear(), 2026);
  assert.equal(dt.getMonth(), 11);
  assert.equal(dt.getDate(), 5);
  assert.equal(dt.getHours(), 15);
  assert.equal(dt.getMinutes(), 0);
});

test('evaluateDueMeetingReminders triggers tightest lead threshold and deduplicates repeated checks', () => {
  const firedKeys = new Set<string>();

  // T - 50 min -> matches 60-min threshold (not 180/1440)
  const atMinus50 = evaluateDueMeetingReminders({
    meetings: [sampleMeeting],
    prefs: basePrefs,
    now: new Date(2026, 11, 5, 14, 10, 0),
    firedKeys,
    reviewDay: 'sat',
    reviewDoneThisWeek: true,
  });
  assert.equal(atMinus50.length, 1);
  assert.equal(atMinus50[0].leadMinutes, 60);
  assert.match(atMinus50[0].title, /через 50 мин/);
  firedKeys.add(atMinus50[0].dedupeKey);

  // Re-evaluating at T - 45 min should NOT re-fire 60-min alert
  const atMinus45 = evaluateDueMeetingReminders({
    meetings: [sampleMeeting],
    prefs: basePrefs,
    now: new Date(2026, 11, 5, 14, 15, 0),
    firedKeys,
    reviewDay: 'sat',
    reviewDoneThisWeek: true,
  });
  assert.equal(atMinus45.length, 0);

  // T - 12 min -> matches 15-min threshold and fires once
  const atMinus12 = evaluateDueMeetingReminders({
    meetings: [sampleMeeting],
    prefs: basePrefs,
    now: new Date(2026, 11, 5, 14, 48, 0),
    firedKeys,
    reviewDay: 'sat',
    reviewDoneThisWeek: true,
  });
  assert.equal(atMinus12.length, 1);
  assert.equal(atMinus12[0].leadMinutes, 15);
});

test('evaluateDueReminders triggers morning focus briefing at scheduled time', () => {
  const firedKeys = new Set<string>();
  const alerts = evaluateDueReminders({
    meetings: [sampleMeeting],
    tasks: sampleTasks,
    workingDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
    prefs: {
      ...basePrefs,
      morningBriefingTime: '09:00',
    },
    now: new Date(2026, 11, 5, 9, 15, 0), // Saturday 09:15
    firedKeys,
    reviewDay: 'sat',
    reviewDoneThisWeek: false,
  });

  const briefing = alerts.find((a) => a.kind === 'morning_briefing');
  assert.ok(briefing, 'Expected morning briefing alert');
  assert.match(briefing.title, /Утренний фокус дня/);
  assert.match(briefing.body, /Запустить QR-пополнение в ТКБ/);
  assert.match(briefing.body, /Встреч: 1/);
});

test('evaluateDueReminders detects today deadlines and overdue tasks', () => {
  const firedKeys = new Set<string>();
  const alerts = evaluateDueReminders({
    meetings: [],
    tasks: sampleTasks,
    prefs: basePrefs,
    now: new Date(2026, 11, 5, 10, 0, 0), // Saturday 2026-12-05
    firedKeys,
    reviewDay: 'sat',
  });

  const todayAlert = alerts.find((a) => a.dedupeKey.includes('deadline:today'));
  const overdueAlert = alerts.find((a) => a.dedupeKey.includes('deadline:overdue'));

  assert.ok(todayAlert, 'Expected deadline today alert');
  assert.match(todayAlert.title, /Дедлайн сегодня/);
  assert.match(todayAlert.title, /Запустить QR-пополнение в ТКБ/);

  assert.ok(overdueAlert, 'Expected overdue alert');
  assert.match(overdueAlert.title, /Просрочен дедлайн/);
  assert.match(overdueAlert.title, /Подготовить финмодель/);
});

test('evaluateDueReminders alerts on next week plan and stale waiting tasks', () => {
  const firedKeys = new Set<string>();
  const sampleReview: WeeklyReview = {
    id: 'rev-1',
    weekLabel: '30 ноя — 6 дек 2026',
    completedAt: '2026-12-05',
    currentWeekResults: ['Запущен пилот карт'],
    nextWeekResults: [], // Empty plan!
    bedrinApprovedIds: [],
  };

  const alerts = evaluateDueReminders({
    meetings: [],
    tasks: sampleTasks,
    weeklyReview: sampleReview,
    prefs: basePrefs,
    now: new Date(2026, 11, 5, 13, 0, 0),
    firedKeys,
    reviewDay: 'sat',
    reviewDoneThisWeek: true,
  });

  const planAlert = alerts.find((a) => a.kind === 'next_week_plan');
  assert.ok(planAlert, 'Expected next week plan alert');
  assert.match(planAlert.title, /План следующей недели/);

  const waitingAlert = alerts.find((a) => a.kind === 'stale_waiting');
  assert.ok(waitingAlert, 'Expected stale waiting alert');
  assert.match(waitingAlert.title, /Ждёт ответа/);
  assert.match(waitingAlert.body, /Питер \(ответ из банка\)/);
});

test('quiet hours suppresses routine briefing and deadline alerts but allows imminent meetings', () => {
  const firedKeys = new Set<string>();
  // 23:00 is inside quiet hours 22:00-08:30
  const lateNightAlerts = evaluateDueReminders({
    meetings: [
      {
        ...sampleMeeting,
        startTime: '23:10', // Starts in 10 mins!
      },
    ],
    tasks: sampleTasks,
    prefs: {
      ...basePrefs,
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:30',
    },
    now: new Date(2026, 11, 5, 23, 0, 0),
    firedKeys,
  });

  // Imminent meeting (< 15 min) still alerts
  const meetingAlert = lateNightAlerts.find((a) => a.kind === 'meeting');
  assert.ok(meetingAlert, 'Expected imminent meeting alert during late night');

  // But routine briefing, deadlines, and stale waiting are suppressed
  assert.equal(lateNightAlerts.filter((a) => a.kind !== 'meeting').length, 0);
});
