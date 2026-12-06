import { InboxItem, Meeting, PlannedPeriod, Project, Task, WeekDayKey } from '../types/weekflow';
import { CalendarWeekDay, getDateOffsetIso, getMeetingsForWeekDay } from './dateUtils';

export interface DayConflictReport {
  dayKey: WeekDayKey;
  isOverloaded: boolean;
  meetingCount: number;
  meetingMinutes: number;
  activeTaskCount: number;
  reasons: string[];
}

export function analyzeDayConflicts(
  dayKey: WeekDayKey,
  tasks: Task[],
  meetings: Meeting[]
): DayConflictReport {
  const dayTasks = tasks.filter(
    (t) =>
      t.plannedDay === dayKey &&
      t.status !== 'done' &&
      t.status !== 'closed' &&
      t.status !== 'delegated'
  );
  const dayMeetings = meetings.filter((m) => m.dayKey === dayKey);
  const meetingMinutes = dayMeetings.reduce((acc, m) => acc + m.durationMinutes, 0);

  const reasons: string[] = [];

  if (dayTasks.length >= 4) {
    reasons.push(`На день стоит ${dayTasks.length} активных задач — выше комфортного фокуса (до 3 дел).`);
  }
  if (dayMeetings.length >= 2 && dayTasks.length >= 2) {
    reasons.push(
      `${dayMeetings.length} встречи (${meetingMinutes} мин) конкурируют за внимание с ${dayTasks.length} задачами.`
    );
  } else if (dayMeetings.length >= 1 && dayTasks.length >= 3) {
    reasons.push(
      `Встреча (${meetingMinutes} мин) + ${dayTasks.length} задачи на один день — высокий риск переноса.`
    );
  }
  if (meetingMinutes >= 180) {
    reasons.push(`Встречи занимают ${Math.round((meetingMinutes / 60) * 10) / 10} ч рабочего дня.`);
  }

  return {
    dayKey,
    isOverloaded: reasons.length > 0,
    meetingCount: dayMeetings.length,
    meetingMinutes,
    activeTaskCount: dayTasks.length,
    reasons,
  };
}

export function rescheduleTaskPlan(
  task: Task,
  plannedPeriod: PlannedPeriod,
  plannedDay?: WeekDayKey,
  note = 'Изменён личный плановый период'
): Task {
  return {
    ...task,
    // originalDeadline is strictly preserved and never overwritten
    originalDeadline: task.originalDeadline,
    plannedPeriod,
    plannedDay: plannedPeriod === 'unscheduled' ? undefined : plannedDay,
    history: [
      {
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: 'Сегодня',
        action: note,
        note: task.originalDeadline
          ? `Первоначальный дедлайн (${task.originalDeadline}) сохранён`
          : undefined,
      },
      ...task.history,
    ],
  };
}

export type WeeklyDispositionAction =
  | 'move_day'
  | 'next_week'
  | 'delegate'
  | 'wait'
  | 'inbox'
  | 'close';

export function applyIncompleteDisposition(
  task: Task,
  action: WeeklyDispositionAction,
  options?: {
    targetDay?: WeekDayKey;
    assigneeId?: string;
    waitingOn?: string;
    reason?: string;
  }
): Task {
  const baseHistory = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: 'Итоги недели',
  };

  switch (action) {
    case 'move_day':
      return {
        ...rescheduleTaskPlan(task, 'this_week', options?.targetDay ?? 'mon', 'Перенесено на выбранный день'),
        status: task.status === 'inbox' ? 'in_progress' : task.status,
      };
    case 'next_week':
      return {
        ...rescheduleTaskPlan(task, 'next_week', options?.targetDay ?? 'mon', 'Перенесено на следующую неделю'),
        status: task.status === 'today' ? 'in_progress' : task.status,
      };
    case 'delegate':
      return {
        ...task,
        status: 'delegated',
        assigneeId: options?.assigneeId ?? task.assigneeId,
        waitingOn: options?.waitingOn ?? task.waitingOn,
        isFocus: false,
        isMainResult: false,
        history: [{ ...baseHistory, action: 'Передано в рамках разбора недели' }, ...task.history],
      };
    case 'wait':
      return {
        ...task,
        status: 'waiting',
        waitingOn: options?.waitingOn || task.waitingOn || 'Внешний ответ',
        delayReason: options?.reason ?? task.delayReason,
        isFocus: false,
        isMainResult: false,
        history: [{ ...baseHistory, action: 'Переведено в «Жду ответа»' }, ...task.history],
      };
    case 'inbox':
      return {
        ...task,
        status: 'inbox',
        plannedPeriod: 'unscheduled',
        plannedDay: undefined,
        isFocus: false,
        isMainResult: false,
        history: [{ ...baseHistory, action: 'Возвращено в «Поток» на переосмысление' }, ...task.history],
      };
    case 'close':
      return {
        ...task,
        status: 'closed',
        isFocus: false,
        isMainResult: false,
        history: [
          {
            ...baseHistory,
            action: 'Закрыто как неактуальное',
            note: options?.reason,
          },
          ...task.history,
        ],
      };
  }
}

export function selectBedrinCandidates<T extends { addedToWeek: boolean }>(candidates: T[]): T[] {
  return candidates.slice(0, 5);
}

export function canAddFocusTask(tasks: Task[], targetTaskId: string): boolean {
  const target = tasks.find((t) => t.id === targetTaskId);
  if (target?.isFocus) return true;
  const activeFocusCount = tasks.filter(
    (t) => t.isFocus && t.status !== 'done' && t.status !== 'closed'
  ).length;
  return activeFocusCount < 3;
}

const WEEK_DAY_ORDER: Record<WeekDayKey, number> = {
  mon: 0,
  tue: 1,
  wed: 2,
  thu: 3,
  fri: 4,
  sat: 5,
  sun: 6,
};

const DAY_SHORT_MAP: Record<WeekDayKey, string> = {
  mon: 'Пн',
  tue: 'Вт',
  wed: 'Ср',
  thu: 'Чт',
  fri: 'Пт',
  sat: 'Сб',
  sun: 'Вс',
};

const DAY_DATIVE_MAP: Record<WeekDayKey, string> = {
  mon: 'понедельник',
  tue: 'вторник',
  wed: 'среду',
  thu: 'четверг',
  fri: 'пятницу',
  sat: 'субботу',
  sun: 'воскресенье',
};

export interface WeeklyReviewReminderState {
  isReviewDueToday: boolean;
  isReviewOverdue: boolean;
  isReviewDoneThisWeek: boolean;
  isPlanDoneThisWeek: boolean;
  isOffDay: boolean;
  isFirstWorkingDay: boolean;
  recommendedMode: 'review' | 'plan';
  buttonLabel: string;
  buttonTone: 'accent' | 'warning' | 'done' | 'neutral';
  reminderBanner: {
    tone: 'accent' | 'warning' | 'info';
    targetMode: 'review' | 'plan';
    title: string;
    subtitle: string;
    ctaLabel: string;
  } | null;
}

export function getWeeklyReviewState(params: {
  todayKey: WeekDayKey;
  weekStartIso: string;
  weekEndIso: string;
  reviewDay: WeekDayKey;
  workingDays: WeekDayKey[];
  completedAtIso?: string;
  planApprovedAtIso?: string;
  nextWeekResultsCount: number;
  incompleteThisWeekCount: number;
}): WeeklyReviewReminderState {
  const {
    todayKey,
    weekStartIso,
    weekEndIso,
    reviewDay,
    workingDays,
    completedAtIso,
    planApprovedAtIso,
    nextWeekResultsCount,
    incompleteThisWeekCount,
  } = params;

  const isReviewDoneThisWeek = Boolean(
    completedAtIso && completedAtIso >= weekStartIso && completedAtIso <= weekEndIso
  );
  const isPlanDoneThisWeek = Boolean(
    planApprovedAtIso && planApprovedAtIso >= weekStartIso && planApprovedAtIso <= weekEndIso && nextWeekResultsCount > 0
  );
  const isReviewDueToday = todayKey === reviewDay;
  const isOffDay = !workingDays.includes(todayKey);

  const sortedWorking = [...workingDays].sort((a, b) => WEEK_DAY_ORDER[a] - WEEK_DAY_ORDER[b]);
  const firstWorkingDay = sortedWorking[0] ?? 'mon';
  const isFirstWorkingDay = todayKey === firstWorkingDay;

  const prevWeekStartIso = getDateOffsetIso(-7, weekStartIso);
  const passedReviewDayThisWeek = WEEK_DAY_ORDER[todayKey] > WEEK_DAY_ORDER[reviewDay];
  const isReviewOverdue =
    !isReviewDoneThisWeek &&
    ((passedReviewDayThisWeek && !isOffDay) ||
      (isFirstWorkingDay && (!completedAtIso || completedAtIso < prevWeekStartIso) && nextWeekResultsCount === 0));

  if (isReviewDoneThisWeek && isPlanDoneThisWeek) {
    return {
      isReviewDueToday,
      isReviewOverdue: false,
      isReviewDoneThisWeek: true,
      isPlanDoneThisWeek: true,
      isOffDay,
      isFirstWorkingDay,
      recommendedMode: 'plan',
      buttonLabel: `Итоги и план готовы (${nextWeekResultsCount}/3)`,
      buttonTone: 'done',
      reminderBanner: null,
    };
  }

  if (isReviewDoneThisWeek && !isPlanDoneThisWeek) {
    return {
      isReviewDueToday,
      isReviewOverdue: false,
      isReviewDoneThisWeek: true,
      isPlanDoneThisWeek: false,
      isOffDay,
      isFirstWorkingDay,
      recommendedMode: 'plan',
      buttonLabel: `Итоги есть · Спланировать след. неделю`,
      buttonTone: 'accent',
      reminderBanner: {
        tone: 'accent',
        targetMode: 'plan',
        title: 'Итоги подведены — остался план следующей недели',
        subtitle:
          'Соберите 3 главных результата и разложите задачи (включая входящие из Потока/YouGile) по дням новой недели.',
        ctaLabel: 'Спланировать следующую неделю',
      },
    };
  }

  if (isReviewDueToday) {
    return {
      isReviewDueToday: true,
      isReviewOverdue: false,
      isReviewDoneThisWeek: false,
      isPlanDoneThisWeek,
      isOffDay,
      isFirstWorkingDay,
      recommendedMode: 'review',
      buttonLabel: `Сегодня ${DAY_SHORT_MAP[reviewDay]} · Итоги и план`,
      buttonTone: 'accent',
      reminderBanner: {
        tone: 'accent',
        targetMode: 'review',
        title: `День итогов недели (${DAY_SHORT_MAP[reviewDay]})`,
        subtitle:
          incompleteThisWeekCount > 0
            ? `Закройте прошедшую неделю (${incompleteThisWeekCount} незавершённых дел), затем перейдите к плану следующей недели.`
            : 'Подведите итоги уходящей недели и сформируйте план на следующую неделю.',
        ctaLabel: 'Начать с итогов недели',
      },
    };
  }

  if (isReviewOverdue) {
    return {
      isReviewDueToday: false,
      isReviewOverdue: true,
      isReviewDoneThisWeek: false,
      isPlanDoneThisWeek,
      isOffDay,
      isFirstWorkingDay,
      recommendedMode: 'review',
      buttonLabel: 'Итоги не подведены · Завершить',
      buttonTone: 'warning',
      reminderBanner: {
        tone: 'warning',
        targetMode: 'review',
        title: 'Напоминание: итоги прошлой недели ещё не зафиксированы',
        subtitle:
          'Разберите незавершённые дела прошлой недели и утвердите план на новую неделю, чтобы не терять фокус.',
        ctaLabel: 'Подвести итоги и спланировать',
      },
    };
  }

  if (isFirstWorkingDay) {
    return {
      isReviewDueToday: false,
      isReviewOverdue: false,
      isReviewDoneThisWeek: false,
      isPlanDoneThisWeek,
      isOffDay,
      isFirstWorkingDay: true,
      recommendedMode: 'plan',
      buttonLabel: nextWeekResultsCount > 0 ? `Итоги · в ${DAY_DATIVE_MAP[reviewDay]}` : 'Спланировать неделю',
      buttonTone: nextWeekResultsCount > 0 ? 'neutral' : 'accent',
      reminderBanner: {
        tone: 'info',
        targetMode: nextWeekResultsCount > 0 ? 'plan' : 'plan',
        title: nextWeekResultsCount > 0
          ? 'Старт рабочей недели: цели недели заданы'
          : 'Старт рабочей недели: предложим план на неделю?',
        subtitle: nextWeekResultsCount > 0
          ? `На неделю задано ориентиров: ${nextWeekResultsCount}. Проверьте расписание и распределите задачи по дням.`
          : 'Задачи без даты и входящие из Потока можно автоматически разложить по рабочим дням с учётом встреч.',
        ctaLabel: 'Открыть планирование недели',
      },
    };
  }

  return {
    isReviewDueToday: false,
    isReviewOverdue: false,
    isReviewDoneThisWeek: false,
    isPlanDoneThisWeek,
    isOffDay,
    isFirstWorkingDay,
    recommendedMode: 'review',
    buttonLabel: `Итоги · в ${DAY_DATIVE_MAP[reviewDay]}`,
    buttonTone: 'neutral',
    reminderBanner: isOffDay
      ? {
          tone: 'info',
          targetMode: 'plan',
          title: 'Сегодня нерабочий день по вашему ритму',
          subtitle: `Итоги недели запланированы на ${DAY_DATIVE_MAP[reviewDay]}. Можно заранее набросать план следующей недели.`,
          ctaLabel: 'Открыть итоги и план',
        }
      : null,
  };
}

export interface ProposedWeekSlot {
  id: string;
  sourceKind: 'task' | 'inbox';
  sourceId: string;
  title: string;
  projectId: string | null;
  projectName: string;
  recommendedDay: WeekDayKey;
  reason: string;
  priorityScore: number;
  selected: boolean;
  isBedrin: boolean;
  originalDeadline?: string;
}

export interface DayLoadSlotSummary {
  dayKey: WeekDayKey;
  short: string;
  dateLabel: string;
  isWorkingDay: boolean;
  meetingCount: number;
  meetingMinutes: number;
  existingTaskCount: number;
  proposedTaskCount: number;
}

export interface NextWeekPlanProposal {
  suggestedGoals: string[];
  slots: ProposedWeekSlot[];
  dayLoadSummary: DayLoadSlotSummary[];
}

export function proposeNextWeekPlan(params: {
  tasks: Task[];
  inbox: InboxItem[];
  projects: Project[];
  meetings: Meeting[];
  targetWeekDays: CalendarWeekDay[];
  workingDays: WeekDayKey[];
  targetPeriod: 'next_week' | 'this_week';
  existingGoals: string[];
  todayIso: string;
}): NextWeekPlanProposal {
  const {
    tasks,
    inbox,
    projects,
    meetings,
    targetWeekDays,
    workingDays,
    targetPeriod,
    existingGoals,
    todayIso,
  } = params;

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const workingSet = new Set(workingDays.length > 0 ? workingDays : (['mon', 'tue', 'wed', 'thu', 'fri'] as WeekDayKey[]));

  // Track baseline load per day of targetWeekDays
  const dayStats = targetWeekDays.map((d) => {
    const dayMeetings = getMeetingsForWeekDay(meetings, d, todayIso);
    const meetingMinutes = dayMeetings.reduce((sum, m) => sum + (m.durationMinutes || 0), 0);
    const existingDayTasks = tasks.filter(
      (t) =>
        t.status !== 'done' &&
        t.status !== 'closed' &&
        t.status !== 'delegated' &&
        t.plannedPeriod === targetPeriod &&
        t.plannedDay === d.key
    );
    return {
      dayKey: d.key,
      short: d.short,
      dateLabel: d.dateLabel,
      isWorkingDay: workingSet.has(d.key),
      meetingCount: dayMeetings.length,
      meetingMinutes,
      existingTaskCount: existingDayTasks.length,
      proposedTaskCount: 0,
    };
  });

  // Candidate pool
  interface RawCandidate {
    sourceKind: 'task' | 'inbox';
    sourceId: string;
    title: string;
    projectId: string | null;
    projectName: string;
    score: number;
    reasonBase: string;
    isBedrin: boolean;
    originalDeadline?: string;
    preferredDay?: WeekDayKey;
  }

  const candidates: RawCandidate[] = [];

  for (const t of tasks) {
    if (t.status === 'done' || t.status === 'closed' || t.status === 'delegated') continue;
    const isAlreadyScheduledOnDay = t.plannedPeriod === targetPeriod && Boolean(t.plannedDay);
    if (isAlreadyScheduledOnDay) continue;

    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
    const projBonus = proj ? Math.max(5, 35 - (proj.priority || 5) * 5) : 5;
    let score = projBonus;
    const reasonParts: string[] = [];

    if (t.plannedPeriod === targetPeriod && !t.plannedDay) {
      score += 50;
      reasonParts.push('Перенесено на эту неделю без дня');
    } else if (targetPeriod === 'next_week' && (t.plannedPeriod === 'this_week' || t.plannedPeriod === 'today')) {
      score += 35;
      reasonParts.push('Переходит из текущей недели');
    } else if (t.plannedPeriod === 'unscheduled') {
      score += 20;
      reasonParts.push('Из бэклога недели');
    } else {
      continue;
    }

    if (t.isMainResult || t.isFocus) {
      score += 25;
      reasonParts.push('Фокусная задача');
    }
    if (t.originalDeadline) {
      score += 15;
      reasonParts.push(`Дедлайн ${t.originalDeadline}`);
    }
    if (t.source === 'yougile_bedrin') {
      score += 10;
    }
    if (proj) {
      reasonParts.push(proj.name);
    }

    candidates.push({
      sourceKind: 'task',
      sourceId: t.id,
      title: t.title,
      projectId: t.projectId,
      projectName: proj?.name ?? 'Без проекта',
      score,
      reasonBase: reasonParts.slice(0, 2).join(' · '),
      isBedrin: t.source === 'yougile_bedrin',
      originalDeadline: t.originalDeadline,
      preferredDay: t.plannedPeriod === targetPeriod ? t.plannedDay : undefined,
    });
  }

  for (const item of inbox) {
    if (item.isLater) continue;
    const isBedrin = item.source === 'yougile_bedrin';
    if (!isBedrin && item.itemType !== 'task' && item.itemType !== 'assignment' && item.itemType !== 'commitment') {
      continue;
    }
    const proj = item.suggestedProjectId ? projectMap.get(item.suggestedProjectId) : undefined;
    const projBonus = proj ? Math.max(5, 30 - (proj.priority || 5) * 4) : 4;
    const score = (isBedrin ? 42 : 22) + projBonus;

    candidates.push({
      sourceKind: 'inbox',
      sourceId: item.id,
      title: item.rawText,
      projectId: item.suggestedProjectId,
      projectName: proj?.name ?? 'Без проекта',
      score,
      reasonBase: isBedrin
        ? 'Поручение А. Бедрина (YouGile)'
        : proj
          ? `Из «Потока» · ${proj.name}`
          : 'Из «Потока»',
      isBedrin,
      preferredDay: item.suggestedDay,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const topCandidates = candidates.slice(0, 8);

  const pickBestDay = (preferredDay?: WeekDayKey): DayLoadSlotSummary => {
    const workingCandidates = dayStats.filter((d) => d.isWorkingDay);
    const pool = workingCandidates.length > 0 ? workingCandidates : dayStats;

    if (preferredDay) {
      const pref = pool.find((d) => d.dayKey === preferredDay);
      if (pref && pref.existingTaskCount + pref.proposedTaskCount < 3) {
        return pref;
      }
    }

    // Score each day: lower total load + meeting load is better; cap comfort at 3 tasks/day
    const scored = [...pool].sort((a, b) => {
      const aTotal = a.existingTaskCount + a.proposedTaskCount;
      const bTotal = b.existingTaskCount + b.proposedTaskCount;
      const aCost = aTotal * 100 + a.meetingMinutes + (aTotal >= 3 ? 500 : 0);
      const bCost = bTotal * 100 + b.meetingMinutes + (bTotal >= 3 ? 500 : 0);
      return aCost - bCost;
    });
    return scored[0];
  };

  const slots: ProposedWeekSlot[] = topCandidates.map((cand, idx) => {
    const chosenDay = pickBestDay(cand.preferredDay);
    chosenDay.proposedTaskCount += 1;

    const dayHint =
      chosenDay.meetingCount === 0
        ? 'свободный от встреч день'
        : `${chosenDay.meetingCount} встр. (${chosenDay.meetingMinutes} мин)`;

    return {
      id: `prop-${cand.sourceKind}-${cand.sourceId}`,
      sourceKind: cand.sourceKind,
      sourceId: cand.sourceId,
      title: cand.title,
      projectId: cand.projectId,
      projectName: cand.projectName,
      recommendedDay: chosenDay.dayKey,
      reason: `${cand.reasonBase} · ${chosenDay.short} (${dayHint})`,
      priorityScore: cand.score,
      selected: idx < 6,
      isBedrin: cand.isBedrin,
      originalDeadline: cand.originalDeadline,
    };
  });

  // Synthesize up to 3 weekly outcome goals if none drafted yet
  let suggestedGoals = existingGoals.filter((g) => g.trim().length > 0).slice(0, 3);
  if (suggestedGoals.length === 0) {
    const activeProjs = [...projects]
      .filter((p) => p.status === 'active' || p.status === 'pilot')
      .sort((a, b) => (a.priority || 99) - (b.priority || 99));

    const goalCandidates: string[] = [];
    for (const p of activeProjs) {
      if (goalCandidates.length >= 3) break;
      const phrase = (p.nearestResult || p.nextStep || '').trim();
      if (phrase) {
        goalCandidates.push(`${p.name}: ${phrase}`.slice(0, 140));
      }
    }
    for (const slot of slots) {
      if (goalCandidates.length >= 3) break;
      if (!goalCandidates.some((g) => g.includes(slot.title.slice(0, 20)))) {
        goalCandidates.push(slot.title.slice(0, 140));
      }
    }
    suggestedGoals = goalCandidates.slice(0, 3);
  }

  return {
    suggestedGoals,
    slots,
    dayLoadSummary: dayStats,
  };
}

export interface WeekBoardColumnStats {
  dayKey: WeekDayKey;
  short: string;
  full: string;
  dateLabel: string;
  isoDate: string;
  isToday: boolean;
  isWorkingDay: boolean;
  meetingCount: number;
  meetingMinutes: number;
  tasks: Task[];
  meetings: Meeting[];
  conflict: DayConflictReport;
}

export function buildWeekBoardSummary(params: {
  weekDays: CalendarWeekDay[];
  tasks: Task[];
  meetings: Meeting[];
  workingDays: WeekDayKey[];
  weekPeriod: 'this_week' | 'next_week';
  todayIso: string;
}): { columns: WeekBoardColumnStats[]; unscheduledCount: number } {
  const { weekDays, tasks, meetings, workingDays, weekPeriod, todayIso } = params;
  const workingSet = new Set(workingDays);

  const isTaskInSelectedWeek = (t: Task): boolean => {
    if (t.status === 'done' || t.status === 'closed') return false;
    if (weekPeriod === 'this_week') {
      return t.plannedPeriod === 'this_week' || t.plannedPeriod === 'today';
    }
    return t.plannedPeriod === 'next_week';
  };

  const columns: WeekBoardColumnStats[] = weekDays.map((day) => {
    const dayTasks = tasks.filter(
      (t) => isTaskInSelectedWeek(t) && t.plannedDay === day.key
    );
    const dayMeetings = getMeetingsForWeekDay(meetings, day, todayIso);
    const meetingMinutes = dayMeetings.reduce((acc, m) => acc + (m.durationMinutes || 0), 0);
    const conflict = analyzeDayConflicts(day.key, dayTasks, dayMeetings);

    return {
      dayKey: day.key,
      short: day.short,
      full: day.label,
      dateLabel: day.dateLabel,
      isoDate: day.isoDate,
      isToday: day.isoDate === todayIso,
      isWorkingDay: workingSet.has(day.key),
      meetingCount: dayMeetings.length,
      meetingMinutes,
      tasks: dayTasks,
      meetings: dayMeetings,
      conflict,
    };
  });

  const unscheduledCount = tasks.filter(
    (t) =>
      t.status !== 'done' &&
      t.status !== 'closed' &&
      ((isTaskInSelectedWeek(t) && !t.plannedDay) || t.plannedPeriod === 'unscheduled')
  ).length;

  return { columns, unscheduledCount };
}

const ORDERED_MON_SUN: WeekDayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export function getQuickRescheduleTargets(
  currentDay: WeekDayKey | undefined,
  todayKey: WeekDayKey
): { label: string; targetDay: WeekDayKey }[] {
  const todayIdx = ORDERED_MON_SUN.indexOf(todayKey);
  const tomorrowKey = ORDERED_MON_SUN[(todayIdx + 1) % ORDERED_MON_SUN.length];

  const candidates: { label: string; targetDay: WeekDayKey }[] = [
    { label: 'Сегодня', targetDay: todayKey },
    { label: 'Завтра', targetDay: tomorrowKey },
    { label: 'Пт', targetDay: 'fri' },
  ];

  const seen = new Set<WeekDayKey>();
  return candidates.filter((c) => {
    if (c.targetDay === currentDay || seen.has(c.targetDay)) return false;
    seen.add(c.targetDay);
    return true;
  });
}


