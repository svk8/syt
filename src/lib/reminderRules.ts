import { Meeting, ReminderPreferences, Task, WeekDayKey, WeeklyReview } from '../types/weekflow';
import {
  DAY_KEYS,
  getCalendarWeekDaysForOffset,
  getMeetingsForToday,
  toIsoDateFromDate,
} from './dateUtils';
import { DEFAULT_REMINDER_PREFS } from './firestoreValidation';

export const DEFAULT_REMINDER_PREFERENCES: Required<ReminderPreferences> = DEFAULT_REMINDER_PREFS;

export const REMINDER_LEAD_PRESETS = [
  { minutes: 15, label: '15 мин' },
  { minutes: 60, label: '1 час' },
  { minutes: 180, label: '3 часа' },
  { minutes: 1440, label: '1 день' },
] as const;

export function formatLeadMinutesLabel(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m === 1440) return '1 день';
  if (m > 1440 && m % 1440 === 0) return `${m / 1440} дн.`;
  if (m >= 60 && m % 60 === 0) {
    const h = m / 60;
    if (h === 1) return '1 час';
    if (h >= 2 && h <= 4) return `${h} часа`;
    return `${h} часов`;
  }
  return `${m} мин`;
}

export function parseMeetingLocalStart(meeting: Meeting, now = new Date()): Date | null {
  const timeMatch = (meeting.startTime || '').match(/^(\d{1,2}):(\d{2})/);
  if (!timeMatch) return null;
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour > 23 || minute > 59) {
    return null;
  }

  const isoPrefix = (meeting.dateLabel || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoPrefix) {
    const dt = new Date(
      Number(isoPrefix[1]),
      Number(isoPrefix[2]) - 1,
      Number(isoPrefix[3]),
      hour,
      minute,
      0,
      0
    );
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // Fallback for seed/manual meetings without ISO dateLabel prefix: find matching dayKey in current or next week
  const todayIso = toIsoDateFromDate(now);
  const candidateWeeks = [
    ...getCalendarWeekDaysForOffset(0, now),
    ...getCalendarWeekDaysForOffset(1, now),
  ];
  const matchedDay = candidateWeeks.find((d) => d.key === meeting.dayKey && d.isoDate >= todayIso);
  const fallbackDay = matchedDay ?? candidateWeeks.find((d) => d.key === meeting.dayKey);
  if (!fallbackDay) return null;

  const [y, m, dayNum] = fallbackDay.isoDate.split('-').map((v) => Number(v));
  return new Date(y, m - 1, dayNum, hour, minute, 0, 0);
}

export function isTimeInQuietHours(timeStr: string, quietStart: string, quietEnd: string): boolean {
  const toMins = (s: string) => {
    const parts = (s || '').split(':').map(Number);
    const h = Number.isFinite(parts[0]) ? parts[0] : 0;
    const m = Number.isFinite(parts[1]) ? parts[1] : 0;
    return h * 60 + m;
  };
  const cur = toMins(timeStr);
  const start = toMins(quietStart);
  const end = toMins(quietEnd);
  if (start === end) return false;
  if (start < end) {
    return cur >= start && cur < end;
  }
  // Span crosses midnight, e.g. 22:00 to 08:30
  return cur >= start || cur < end;
}

export interface DueReminderAlert {
  id: string;
  dedupeKey: string;
  kind:
    | 'meeting'
    | 'weekly_review'
    | 'bedrin'
    | 'task_deadline'
    | 'next_week_plan'
    | 'stale_waiting'
    | 'morning_briefing';
  title: string;
  body: string;
  leadMinutes?: number;
}

export function evaluateDueReminders(params: {
  meetings: Meeting[];
  tasks?: Task[];
  weeklyReview?: WeeklyReview;
  workingDays?: WeekDayKey[];
  prefs: ReminderPreferences;
  now?: Date;
  firedKeys: Set<string>;
  reviewDay?: WeekDayKey;
  reviewDoneThisWeek?: boolean;
}): DueReminderAlert[] {
  const {
    meetings,
    tasks = [],
    weeklyReview,
    workingDays,
    prefs,
    now = new Date(),
    firedKeys,
    reviewDay,
    reviewDoneThisWeek = false,
  } = params;

  if (!prefs.enabled) return [];

  const alerts: DueReminderAlert[] = [];
  const todayIso = toIsoDateFromDate(now);
  const todayKey = DAY_KEYS[now.getDay()];
  const nowTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const inQuietHours = Boolean(
    prefs.quietHoursEnabled &&
      isTimeInQuietHours(
        nowTimeStr,
        prefs.quietHoursStart || DEFAULT_REMINDER_PREFS.quietHoursStart,
        prefs.quietHoursEnd || DEFAULT_REMINDER_PREFS.quietHoursEnd
      )
  );

  // 1. Meeting reminders
  const sortedLeads = [...prefs.meetingLeadMinutes]
    .filter((n) => Number.isFinite(n) && n >= 1)
    .sort((a, b) => a - b);

    for (const m of meetings) {
      if (m.reminderMinutes === null) continue; // Explicitly muted for this event

      const start = parseMeetingLocalStart(m, now);
      if (!start) continue;

      const diffMinutes = (start.getTime() - now.getTime()) / 60000;
      if (diffMinutes < -2) continue;

      // In quiet hours, only alert for events starting within <= 15 minutes
      if (inQuietHours && diffMinutes > 15) continue;

      const eventLeads =
        typeof m.reminderMinutes === 'number'
          ? [m.reminderMinutes]
          : sortedLeads;

      if (eventLeads.length === 0) continue;

      // Pick the tightest threshold whose window covers diffMinutes so we don't fire multiple tiers simultaneously
      const matchedLead = eventLeads.find((lead) => diffMinutes <= lead);
      if (matchedLead === undefined) continue;

      const dedupeKey = `meeting:${m.id}:${matchedLead}`;
      if (firedKeys.has(dedupeKey)) continue;

      const minsLeft = Math.max(0, Math.round(diffMinutes));
      const timingPhrase =
        minsLeft <= 1
          ? 'начинается сейчас'
          : minsLeft < 60
            ? `через ${minsLeft} мин`
            : `через ${formatLeadMinutesLabel(matchedLead)}`;

      const typePrefix =
        m.eventType === 'call'
          ? 'Звонок'
          : m.eventType === 'messenger'
            ? 'Написать в мессенджер'
            : m.eventType === 'note'
              ? 'Заметка'
              : 'Встреча';

      const bodySuffix =
        m.meetingUrl
          ? ' · есть ссылка'
          : m.location
            ? ` · ${m.location}`
            : '';

      alerts.push({
        id: `rem-${m.id}-${matchedLead}`,
        dedupeKey,
        kind: 'meeting',
        leadMinutes: matchedLead,
        title: `${typePrefix} ${timingPhrase}: ${m.title}`,
        body: `${m.startTime}${bodySuffix}`,
      });
    }

  // If in quiet hours, routine background digests and reviews are suppressed
  if (inQuietHours) {
    return alerts;
  }

  // 2. Weekly review day reminder
  if (prefs.notifyWeeklyReviewDay && reviewDay && !reviewDoneThisWeek) {
    const dedupeKey = `review:${todayIso}`;
    if (todayKey === reviewDay && now.getHours() >= 10 && !firedKeys.has(dedupeKey)) {
      alerts.push({
        id: `rem-review-${todayIso}`,
        dedupeKey,
        kind: 'weekly_review',
        title: 'Сегодня день итогов и плана недели',
        body: 'Зафиксируйте главные результаты недели и наметьте 3 опоры следующей.',
      });
    }
  }

  // 3. Morning focus briefing
  if (prefs.notifyMorningBriefing && tasks.length > 0) {
    const briefingTime = prefs.morningBriefingTime || DEFAULT_REMINDER_PREFS.morningBriefingTime;
    const [bh, bm] = briefingTime.split(':').map((n) => Number(n) || 0);
    const briefingMinutes = bh * 60 + bm;
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const isWorkDay = !workingDays || workingDays.length === 0 || workingDays.includes(todayKey);

    if (isWorkDay && currentMinutes >= briefingMinutes && now.getHours() < 13) {
      const dedupeKey = `briefing:${todayIso}`;
      if (!firedKeys.has(dedupeKey)) {
        const mainTask = tasks.find(
          (t) =>
            t.isMainResult &&
            t.status !== 'done' &&
            t.status !== 'closed' &&
            (t.plannedPeriod === 'today' ||
              (t.plannedPeriod === 'this_week' && t.plannedDay === todayKey))
        );
        const focusTasks = tasks.filter(
          (t) => t.isFocus && t.status !== 'done' && t.status !== 'closed'
        );
        const todayMeetings = getMeetingsForToday(meetings, todayIso, todayKey);

        const mainSummary = mainTask ? `«${mainTask.title}»` : 'не выбрано';
        alerts.push({
          id: `rem-briefing-${todayIso}`,
          dedupeKey,
          kind: 'morning_briefing',
          title: 'Утренний фокус дня',
          body: `Главное: ${mainSummary} · В фокусе: ${focusTasks.length} · Встреч: ${todayMeetings.length}`,
        });
      }
    }
  }

  // 4. Task deadlines and overdues
  if (prefs.notifyTaskDeadlines && tasks.length > 0) {
    let deadlineAlertsCount = 0;
    const activeTasksWithDeadline = tasks.filter(
      (t) => t.status !== 'done' && t.status !== 'closed' && t.originalDeadline
    );

    for (const task of activeTasksWithDeadline) {
      if (deadlineAlertsCount >= 2) break;
      const deadline = task.originalDeadline!;

      if (deadline === todayIso) {
        const dedupeKey = `deadline:today:${task.id}:${todayIso}`;
        if (!firedKeys.has(dedupeKey)) {
          deadlineAlertsCount++;
          alerts.push({
            id: `rem-deadline-today-${task.id}`,
            dedupeKey,
            kind: 'task_deadline',
            title: `Дедлайн сегодня: ${task.title}`,
            body: `Срок выполнения сегодня (${todayIso}). Запланируйте шаг или завершите дело.`,
          });
        }
      } else if (deadline < todayIso) {
        const dedupeKey = `deadline:overdue:${task.id}:${todayIso}`;
        if (!firedKeys.has(dedupeKey)) {
          deadlineAlertsCount++;
          alerts.push({
            id: `rem-deadline-overdue-${task.id}`,
            dedupeKey,
            kind: 'task_deadline',
            title: `Просрочен дедлайн: ${task.title}`,
            body: `Исходный дедлайн был ${deadline}. Перенесите план на другой день или закройте дело.`,
          });
        }
      }
    }
  }

  // 5. Next week plan reminder
  if (prefs.notifyNextWeekPlan && weeklyReview !== undefined) {
    const isPlanWindow =
      reviewDoneThisWeek ||
      todayKey === 'sun' ||
      todayKey === 'mon' ||
      (todayKey === reviewDay && now.getHours() >= 12);

    const hasNextWeekPlan =
      Array.isArray(weeklyReview?.nextWeekResults) && weeklyReview.nextWeekResults.length > 0;

    if (isPlanWindow && !hasNextWeekPlan) {
      const dedupeKey = `next_week_plan:${todayIso}`;
      if (!firedKeys.has(dedupeKey)) {
        alerts.push({
          id: `rem-plan-${todayIso}`,
          dedupeKey,
          kind: 'next_week_plan',
          title: 'План следующей недели не сформирован',
          body: 'Наметьте 3 главных результата на следующую неделю для ясного старта.',
        });
      }
    }
  }

  // 6. Stale waiting & delegations
  if (prefs.notifyStaleWaiting && tasks.length > 0) {
    const waitingTasks = tasks.filter(
      (t) =>
        t.status !== 'done' &&
        t.status !== 'closed' &&
        ((t.waitingOn && t.waitingOn.trim().length > 0) ||
          (t.assigneeId && t.assigneeId !== 'person-owner'))
    );

    for (const task of waitingTasks) {
      const dedupeKey = `stale_waiting:${task.id}:${todayIso}`;
      if (!firedKeys.has(dedupeKey)) {
        alerts.push({
          id: `rem-waiting-${task.id}`,
          dedupeKey,
          kind: 'stale_waiting',
          title: `Ждёт ответа: ${task.title}`,
          body: `Ожидание: ${task.waitingOn || 'поручено исполнителю'}. Проверьте статус или напомните партнёру.`,
        });
        break; // Max 1 per evaluation cycle
      }
    }
  }

  return alerts;
}

// Backwards compatibility alias
export const evaluateDueMeetingReminders = evaluateDueReminders;

export async function dispatchAppNotification(
  alert: Pick<DueReminderAlert, 'title' | 'body'>,
  onInAppNotify?: (msg: string) => void
): Promise<'browser' | 'in_app'> {
  const textSummary = `${alert.title}${alert.body ? ` — ${alert.body}` : ''}`;
  onInAppNotify?.(textSummary);

  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.showNotification(alert.title, {
            body: alert.body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
          });
          return 'browser';
        }
      }
      new Notification(alert.title, {
        body: alert.body,
        icon: '/pwa-192x192.png',
      });
      return 'browser';
    } catch {
      return 'in_app';
    }
  }

  return 'in_app';
}
