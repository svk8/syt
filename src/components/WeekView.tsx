import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  LayoutGrid,
  List,
  Plus,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  getCalendarWeekDaysForOffset,
  getCalendarWeekLabel,
  getMeetingsForWeekDay,
  getNextWeekHorizonMeetings,
  getTodayIso,
  getTodayKey,
} from '../lib/dateUtils';
import { isSafeHttpUrl } from '../lib/icalParser';
import {
  analyzeDayConflicts,
  buildWeekBoardSummary,
  getQuickRescheduleTargets,
} from '../lib/plannerRules';
import {
  Meeting,
  PlannedPeriod,
  Project,
  Task,
  User,
  WeekDayKey,
  WeeklyReview,
  EventType,
} from '../types/weekflow';
import { EVENT_TYPE_CONFIG, EVENT_REMINDER_LEAD_OPTIONS, getEventActionLink } from '../lib/eventRules';
import { formatMeetingDateLabelFromIso } from '../lib/dateUtils';
import { ConfirmActionRequest } from './ConfirmActionModal';

interface WeekViewProps {
  user: User;
  weeklyReview: WeeklyReview;
  tasks: Task[];
  meetings: Meeting[];
  projects: Project[];
  onSelectTask: (task: Task) => void;
  onSelectMeeting: (meeting: Meeting) => void;
  onAddDayTask: (
    title: string,
    dayKey: WeekDayKey,
    projectId: string | null,
    period?: PlannedPeriod
  ) => void;
  onAddMeeting: (input: {
    title: string;
    dayKey: WeekDayKey;
    startTime: string;
    durationMinutes: number;
    projectId: string | null;
    location?: string;
    agenda?: string;
    weekOffset?: number;
    eventType?: EventType;
    reminderMinutes?: number | null;
    dateIso?: string;
  }) => void;
  onRescheduleTask: (taskId: string, period: PlannedPeriod, day?: WeekDayKey) => void;
  onOpenWeeklyReview: (mode?: 'review' | 'plan', offset?: number) => void;
  onMoveNonUrgentToFriday: (fromDay: WeekDayKey) => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}

export const WeekView: React.FC<WeekViewProps> = ({
  user,
  weeklyReview,
  tasks,
  meetings,
  projects,
  onSelectTask,
  onSelectMeeting,
  onAddDayTask,
  onAddMeeting,
  onRescheduleTask,
  onOpenWeeklyReview,
  onMoveNonUrgentToFriday,
  onRequestConfirm,
}) => {
  const [weekOffset, setWeekOffset] = useState<-1 | 0 | 1>(0);
  const [viewMode, setViewMode] = useState<'day' | 'board'>('day');
  const [selectedDay, setSelectedDay] = useState<WeekDayKey>(() => getTodayKey());
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = useState<WeekDayKey | null>(null);

  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskProjectId, setNewTaskProjectId] = useState('');

  const [showAddMeeting, setShowAddMeeting] = useState(false);
  const [meetingType, setMeetingType] = useState<EventType>('meeting');
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingTime, setMeetingTime] = useState('11:00');
  const [meetingDuration, setMeetingDuration] = useState('45');
  const [meetingProjectId, setMeetingProjectId] = useState('');
  const [meetingLocation, setMeetingLocation] = useState('');
  const [meetingDateIso, setMeetingDateIso] = useState('');
  const [meetingReminder, setMeetingReminder] = useState<number | null>(15);

  const todayIso = getTodayIso();
  const todayKey = getTodayKey();
  const weekDays = getCalendarWeekDaysForOffset(weekOffset);
  const weekLabel = getCalendarWeekLabel(weekDays);

  const handleSwitchWeek = (nextOffset: -1 | 0 | 1) => {
    setWeekOffset(nextOffset);
    setSelectedDay(nextOffset === 0 ? todayKey : 'mon');
    setShowAddTask(false);
    setShowAddMeeting(false);
  };

  const activeTasks = tasks.filter((t) => t.status !== 'done' && t.status !== 'closed');
  const doneTasks = tasks.filter((t) => t.status === 'done');

  const periodTasks =
    weekOffset === 1
      ? activeTasks.filter((t) => t.plannedPeriod === 'next_week')
      : weekOffset === 0
        ? activeTasks.filter((t) => t.plannedPeriod === 'this_week' || t.plannedPeriod === 'today')
        : [];

  const targetPlanPeriod: PlannedPeriod = weekOffset === 1 ? 'next_week' : 'this_week';
  const boardSummary =
    weekOffset !== -1
      ? buildWeekBoardSummary({
          weekDays,
          tasks,
          meetings,
          workingDays: user.workingDays,
          weekPeriod: weekOffset === 1 ? 'next_week' : 'this_week',
          todayIso,
        })
      : null;

  const selectedDayInfo = weekDays.find((d) => d.key === selectedDay) ?? weekDays[0];
  const dayTasks =
    weekOffset === -1
      ? doneTasks.filter((t) => t.plannedDay === selectedDayInfo.key)
      : periodTasks.filter((t) => t.plannedDay === selectedDayInfo.key);

  const dayMeetings = getMeetingsForWeekDay(meetings, selectedDayInfo, todayIso);

  const unscheduledWeekTasks =
    weekOffset === 1
      ? activeTasks.filter((t) => t.plannedPeriod === 'next_week' && !t.plannedDay)
      : weekOffset === 0
        ? activeTasks.filter(
            (t) =>
              !t.plannedDay &&
              (t.plannedPeriod === 'this_week' || t.plannedPeriod === 'unscheduled')
          )
        : [];

  const overdueOrBlocked = activeTasks.filter(
    (t) =>
      t.status === 'waiting' ||
      (t.originalDeadline && t.originalDeadline < todayIso)
  );

  const horizonMeetings =
    weekOffset === 0
      ? getNextWeekHorizonMeetings(meetings, weekDays[weekDays.length - 1].isoDate, todayIso)
      : [];

  const displayedResults =
    weekOffset === 1
      ? weeklyReview.nextWeekResults
      : weekOffset === 0
        ? weeklyReview.currentWeekResults ?? weeklyReview.nextWeekResults
        : [];

  const movableTasks =
    weekOffset === 0 ? dayTasks.filter((t) => !t.isMainResult && !t.isFocus) : [];
  const conflictReport =
    weekOffset === 0
      ? analyzeDayConflicts(selectedDayInfo.key, periodTasks, dayMeetings)
      : {
          dayKey: selectedDayInfo.key,
          isOverloaded: false,
          meetingCount: dayMeetings.length,
          meetingMinutes: dayMeetings.reduce((s, m) => s + m.durationMinutes, 0),
          activeTaskCount: dayTasks.length,
          reasons: [],
        };

  const getProjectName = (projectId: string | null) =>
    projects.find((p) => p.id === projectId)?.name ?? 'Без проекта';

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddDayTask(newTaskTitle.trim(), selectedDayInfo.key, newTaskProjectId || null, targetPlanPeriod);
    setNewTaskTitle('');
    setShowAddTask(false);
  };

  const handleCreateMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetingTitle.trim()) return;
    const mins = Number(meetingDuration);
    onAddMeeting({
      title: meetingTitle.trim(),
      dayKey: selectedDayInfo.key,
      startTime: meetingTime || '11:00',
      durationMinutes: Number.isFinite(mins) && mins > 0 ? mins : 45,
      projectId: meetingProjectId || null,
      location: meetingLocation.trim() || undefined,
      weekOffset,
      eventType: meetingType,
      dateIso: meetingDateIso || selectedDayInfo.isoDate,
      reminderMinutes: meetingReminder,
    });
    setMeetingTitle('');
    setMeetingLocation('');
    setShowAddMeeting(false);
  };

  const handleDropOnDay = (dayKey: WeekDayKey, e: React.DragEvent) => {
    e.preventDefault();
    const droppedId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDragOverDay(null);
    setDraggedTaskId(null);
    if (!droppedId) return;
    onRescheduleTask(droppedId, targetPlanPeriod, dayKey);
  };

  const renderQuickMoveButtons = (task: Task, compact = false) => {
    if (weekOffset === -1) return null;
    const targets = getQuickRescheduleTargets(task.plannedDay, todayKey);
    if (targets.length === 0) return null;

    return (
      <div className="flex flex-wrap items-center gap-1">
        {targets.map((target) => (
          <button
            key={target.targetDay}
            type="button"
            onClick={() => onRescheduleTask(task.id, targetPlanPeriod, target.targetDay)}
            title={`Перенести на ${target.label}`}
            className={`${
              compact ? 'h-6 px-1.5 text-[10px]' : 'min-h-[28px] px-2 text-[11px]'
            } rounded-md border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-accent-soft)] hover:border-[var(--wf-accent)]/50 text-[var(--wf-muted)] hover:text-[var(--wf-accent-text)] font-semibold transition-colors cursor-pointer whitespace-nowrap`}
          >
            → {target.label}
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header + Week Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-[var(--wf-surface-muted)] rounded-xl">
              <button
                type="button"
                aria-label="Предыдущая неделя"
                onClick={() => handleSwitchWeek(weekOffset === 1 ? 0 : -1)}
                disabled={weekOffset === -1}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--wf-ink)] hover:bg-[var(--wf-surface)] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {[
                { offset: -1 as const, label: 'Прошлая' },
                { offset: 0 as const, label: 'Текущая' },
                { offset: 1 as const, label: 'Следующая' },
              ].map((opt) => (
                <button
                  key={opt.offset}
                  type="button"
                  onClick={() => handleSwitchWeek(opt.offset)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    weekOffset === opt.offset
                      ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                      : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                aria-label="Следующая неделя"
                onClick={() => handleSwitchWeek(weekOffset === -1 ? 0 : 1)}
                disabled={weekOffset === 1}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--wf-ink)] hover:bg-[var(--wf-surface)] disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <span className="text-xs font-medium text-[var(--wf-muted)] tabular-nums">
              {weekLabel} (Пн–Вс)
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--wf-ink)]">
            {weekOffset === -1
              ? 'Прошедшая неделя и итоги'
              : weekOffset === 1
                ? 'План следующей недели'
                : 'План и расписание недели'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {weekOffset !== -1 && (
            <div
              role="group"
              aria-label="Вид расписания недели"
              className="hidden lg:inline-flex items-center gap-1 p-1 bg-[var(--wf-surface-muted)] rounded-xl"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'day'}
                onClick={() => setViewMode('day')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'day'
                    ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Список дня</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'board'}
                onClick={() => setViewMode('board')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'board'
                    ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Доска Пн–Вс</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onOpenWeeklyReview('review', weekOffset === -1 ? -1 : 0)}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Итоги недели
          </button>
          <button
            type="button"
            onClick={() => onOpenWeeklyReview('plan', 1)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--wf-nav-active-bg)] hover:opacity-90 text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>План на след. неделю</span>
          </button>
        </div>
      </div>

      {/* Key Weekly Results / Next Week Plan CTA */}
      <section aria-labelledby="week-results-heading" className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h2 id="week-results-heading" className="text-xs font-semibold text-[var(--wf-accent-text)]">
            {weekOffset === -1
              ? 'Факт и закрытие прошлой недели'
              : weekOffset === 1
                ? 'Ключевые результаты следующей недели'
                : 'Главные результаты недели'}
          </h2>
          {weekOffset !== -1 && (
            <button
              type="button"
              onClick={() => onOpenWeeklyReview('plan', weekOffset === 1 ? 1 : 0)}
              className="text-xs font-medium text-[var(--wf-accent-text)] hover:underline cursor-pointer"
            >
              {weekOffset === 1 ? 'Предложить / настроить план' : 'Редактировать цели'}
            </button>
          )}
        </div>

        {weekOffset === -1 ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm text-[var(--wf-muted)]">
              Выполнено дел в контуре: <strong className="text-[var(--wf-ink)]">{doneTasks.length}</strong>.
              {weeklyReview.completedAt
                ? ` Последние итоги зафиксированы: ${weeklyReview.completedAt}.`
                : ' Итоги недели ещё не зафиксированы.'}
            </p>
            <button
              type="button"
              onClick={() => onOpenWeeklyReview('review', -1)}
              className="min-h-[38px] px-3.5 rounded-xl bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer shrink-0 self-start sm:self-auto"
            >
              Разобрать итоги недели
            </button>
          </div>
        ) : displayedResults.length > 0 ? (
          <ul className="space-y-2">
            {displayedResults.map((res, idx) => (
              <li key={idx} className="text-sm text-[var(--wf-ink)] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                <span>{res}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-1">
            <p className="text-sm text-[var(--wf-muted)]">
              Ключевые результаты этой недели ещё не заданы.
            </p>
            <button
              type="button"
              onClick={() => onOpenWeeklyReview('plan', weekOffset === 1 ? 1 : 0)}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] text-xs font-semibold cursor-pointer shrink-0 self-start sm:self-auto"
            >
              Предложить план и цели недели
            </button>
          </div>
        )}
      </section>

      {/* Desktop 7-Column Mon–Sun Overview Board */}
      {viewMode === 'board' && weekOffset !== -1 && boardSummary && (
        <section aria-label="Обзор недели Пн–Вс" className="hidden lg:block space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--wf-muted)]">
            <span>
              Перетаскивайте задачи между колонками Пн–Вс или переносите в 1 клик. Перегрузка дня подсвечивается автоматически.
            </span>
            <span className="tabular-nums shrink-0">
              Без даты: <strong className="text-[var(--wf-ink)]">{unscheduledWeekTasks.length}</strong>
            </span>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="grid grid-cols-7 gap-2.5 min-w-[960px] items-start">
              {boardSummary.columns.map((col) => {
                const isDropActive = dragOverDay === col.dayKey;
                return (
                  <div
                    key={col.isoDate}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverDay !== col.dayKey) setDragOverDay(col.dayKey);
                    }}
                    onDragLeave={() => {
                      if (dragOverDay === col.dayKey) setDragOverDay(null);
                    }}
                    onDrop={(e) => handleDropOnDay(col.dayKey, e)}
                    className={`min-w-0 rounded-2xl border p-2.5 flex flex-col gap-2 min-h-[280px] transition-colors ${
                      isDropActive
                        ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)]/70 ring-1 ring-[var(--wf-accent)]'
                        : col.isToday
                          ? 'border-[var(--wf-accent)]/60 bg-[var(--wf-surface)]'
                          : col.isWorkingDay
                            ? 'border-[var(--wf-border)] bg-[var(--wf-surface)]'
                            : 'border-[var(--wf-border)] bg-[var(--wf-bg)]/70'
                    }`}
                  >
                    {/* Column Header + Load Indicator */}
                    <div className="pb-2 border-b border-[var(--wf-surface-muted)] space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-xs font-bold text-[var(--wf-ink)]">{col.short}</span>
                          <span className="text-[11px] text-[var(--wf-muted)] tabular-nums">{col.dateLabel}</span>
                        </div>
                        {col.conflict.isOverloaded ? (
                          <span
                            title={col.conflict.reasons.join(' ')}
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--wf-warn-bg)] text-[var(--wf-warn-text)] border border-[var(--wf-warn-border)]"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Перегруз</span>
                          </span>
                        ) : col.isToday ? (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]">
                            Сегодня
                          </span>
                        ) : !col.isWorkingDay ? (
                          <span className="text-[10px] text-[var(--wf-muted)]">вых.</span>
                        ) : null}
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[var(--wf-muted)] tabular-nums">
                        <span>
                          {col.meetingCount > 0 ? `${col.meetingCount} соб. · ${col.meetingMinutes}м` : '0 соб.'}
                        </span>
                        <span>{col.tasks.length} дел</span>
                      </div>
                    </div>

                    {/* Day Meetings */}
                    {col.meetings.length > 0 && (
                      <div className="space-y-1.5">
                        {col.meetings.map((m) => {
                          const actionLink = getEventActionLink(m);
                          const typeCfg = EVENT_TYPE_CONFIG[m.eventType || 'meeting'];
                          return (
                            <div
                              key={m.id}
                              className="rounded-xl bg-[var(--wf-accent-soft)] border border-[var(--wf-accent)]/25 p-2 space-y-1"
                            >
                              <button
                                type="button"
                                onClick={() => onSelectMeeting(m)}
                                className="w-full text-left cursor-pointer"
                              >
                                <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--wf-accent-text)] tabular-nums">
                                  <span className="flex items-center gap-1">
                                    <span className={`px-1 py-0.2 rounded text-[9px] font-semibold border ${typeCfg.badgeClass}`}>
                                      {typeCfg.shortLabel}
                                    </span>
                                    {m.startTime} · {m.durationMinutes}м
                                  </span>
                                </div>
                                <p className="text-xs font-semibold text-[var(--wf-ink)] line-clamp-2 leading-snug break-words mt-0.5">
                                  {m.title}
                                </p>
                              </button>
                              {actionLink && (
                                <a
                                  href={actionLink.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--wf-accent-text)] hover:underline"
                                >
                                  <Video className="w-3 h-3" />
                                  <span>{actionLink.label}</span>
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Day Tasks (Draggable + Quick-Move) */}
                    <div className="space-y-1.5 flex-1">
                      {col.tasks.map((task) => {
                        const isOverdue = Boolean(task.originalDeadline && task.originalDeadline < todayIso);
                        return (
                          <div
                            key={task.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggedTaskId(task.id);
                              e.dataTransfer.setData('text/plain', task.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              setDraggedTaskId(null);
                              setDragOverDay(null);
                            }}
                            className={`rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] p-2 space-y-1.5 transition-opacity ${
                              draggedTaskId === task.id ? 'opacity-50' : ''
                            }`}
                          >
                            <div className="flex items-start gap-1">
                              <GripVertical className="w-3.5 h-3.5 text-[var(--wf-muted)] shrink-0 mt-0.5 cursor-grab" />
                              <button
                                type="button"
                                onClick={() => onSelectTask(task)}
                                className="flex-1 text-left min-w-0 cursor-pointer"
                              >
                                <p className="text-xs font-medium text-[var(--wf-ink)] line-clamp-2 leading-snug break-words">
                                  {task.title}
                                </p>
                                <p className="text-[10px] text-[var(--wf-muted)] truncate mt-0.5">
                                  {getProjectName(task.projectId)}
                                  {isOverdue ? ' · Просрочено' : ''}
                                </p>
                              </button>
                            </div>
                            {renderQuickMoveButtons(task, true)}
                          </div>
                        );
                      })}

                      {col.tasks.length === 0 && col.meetings.length === 0 && (
                        <p className="text-[11px] text-[var(--wf-muted)] text-center py-4 opacity-75">
                          Свободно
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDay(col.dayKey);
                        setViewMode('day');
                        setShowAddTask(true);
                      }}
                      className="w-full py-1.5 rounded-lg border border-dashed border-[var(--wf-border)] hover:border-[var(--wf-accent)]/60 text-[11px] font-medium text-[var(--wf-muted)] hover:text-[var(--wf-ink)] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Добавить</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Unscheduled + Horizon + Overdue Row below Board */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[var(--wf-muted)]" />
                  <span>{weekOffset === 1 ? 'Без дня (на след. неделе)' : 'Без даты (на неделе)'}</span>
                </h2>
                <span className="text-xs text-[var(--wf-muted)] tabular-nums">{unscheduledWeekTasks.length}</span>
              </div>
              {unscheduledWeekTasks.length > 0 ? (
                <div className="divide-y divide-[var(--wf-surface-muted)]">
                  {unscheduledWeekTasks.map((task) => (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDragOverDay(null);
                      }}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className="flex-1 min-w-0 text-left hover:text-[var(--wf-accent-text)] cursor-pointer"
                      >
                        <p className="text-sm font-medium text-[var(--wf-ink)] truncate">{task.title}</p>
                        <p className="text-xs text-[var(--wf-muted)]">{getProjectName(task.projectId)}</p>
                      </button>
                      {renderQuickMoveButtons(task, true)}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--wf-muted)]">Все дела недели распределены по дням.</p>
              )}
            </section>

            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">Зависло и просрочено</h2>
                <span className="text-xs text-[var(--wf-muted)] tabular-nums">{overdueOrBlocked.length}</span>
              </div>
              {overdueOrBlocked.length > 0 ? (
                <div className="divide-y divide-[var(--wf-surface-muted)]">
                  {overdueOrBlocked.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="w-full py-2 text-left hover:bg-[var(--wf-bg)] cursor-pointer"
                    >
                      <p className="text-sm font-medium text-[var(--wf-ink)]">{task.title}</p>
                      <p className="text-xs text-[var(--wf-warn-text)] mt-0.5 tabular-nums">
                        {task.delayReason ?? (task.originalDeadline ? `Исходный дедлайн: ${task.originalDeadline}` : 'Требует решения')}
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--wf-muted)]">Зависших обязательств нет.</p>
              )}
            </section>
          </div>
        </section>
      )}

      {/* Day List View (Always on mobile/tablet, or when 'day' selected on desktop / past week) */}
      <div className={viewMode === 'board' && weekOffset !== -1 ? 'lg:hidden space-y-5' : 'space-y-5'}>
        {/* Horizontal Mon–Sun Day Selector Strip */}
        <section aria-label="Дни недели">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {weekDays.map((day) => {
              const countTasks =
                weekOffset === -1
                  ? doneTasks.filter((t) => t.plannedDay === day.key).length
                  : periodTasks.filter((t) => t.plannedDay === day.key).length;
              const dayMeetingsForStrip = getMeetingsForWeekDay(meetings, day, todayIso);
              const countMeetings = dayMeetingsForStrip.length;
              const dayConflict =
                weekOffset === 0
                  ? analyzeDayConflicts(day.key, periodTasks, dayMeetingsForStrip)
                  : { isOverloaded: false };
              const isActive = selectedDayInfo.key === day.key;
              const isToday = weekOffset === 0 && day.key === todayKey;
              const isWorking = user.workingDays.includes(day.key);

              return (
                <button
                  key={day.isoDate}
                  type="button"
                  onClick={() => setSelectedDay(day.key)}
                  className={`min-w-[82px] min-h-[64px] px-3 py-2 rounded-xl border text-left transition-colors shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[var(--wf-nav-active-bg)] border-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)]'
                      : 'bg-[var(--wf-surface)] border-[var(--wf-border)] text-[var(--wf-ink)] hover:border-[var(--wf-accent)]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold">
                      {day.short}
                      {isToday ? ' ·' : ''}
                    </span>
                    {dayConflict.isOverloaded && (
                      <AlertTriangle
                        className={`w-3.5 h-3.5 ${isActive ? 'opacity-95' : 'text-[var(--wf-warn-text)]'}`}
                        aria-label="Перегрузка"
                      />
                    )}
                  </div>
                  <div className={`text-[11px] mt-0.5 tabular-nums ${isActive ? 'opacity-80' : 'text-[var(--wf-muted)]'}`}>
                    {day.dateLabel}
                  </div>
                  <div className={`text-[11px] mt-1 tabular-nums ${isActive ? 'font-semibold opacity-95' : 'text-[var(--wf-muted)]'}`}>
                    {countTasks + countMeetings > 0
                      ? `${countMeetings > 0 ? `${countMeetings}в · ` : ''}${countTasks}д`
                      : isWorking
                        ? 'свободно'
                        : 'выходной'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Selected Day Schedule */}
          <div className="lg:col-span-7 space-y-4">
            {conflictReport.isOverloaded && (
              <div className="rounded-2xl border border-[var(--wf-warn-border)] bg-[var(--wf-warn-bg)] p-4 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[var(--wf-warn-text)] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[var(--wf-warn-text)]">
                      {selectedDayInfo.label}: реальный конфликт нагрузки
                    </p>
                    {conflictReport.reasons.map((r, i) => (
                      <p key={i} className="text-xs text-[var(--wf-warn-text)] opacity-90">
                        {r}
                      </p>
                    ))}
                  </div>
                </div>
                {selectedDayInfo.key !== 'fri' && movableTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestConfirm({
                        title: `Перенести несрочные дела на пятницу (${movableTasks.length})?`,
                        description: `Следующие задачи с дня «${selectedDayInfo.label}» будут перенесены на пятницу. Исходные дедлайны сохранятся.`,
                        details: movableTasks.map((t) => t.title),
                        confirmLabel: `Перенести (${movableTasks.length})`,
                        tone: 'warning',
                        onConfirm: () => onMoveNonUrgentToFriday(selectedDayInfo.key),
                      })
                    }
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-warn-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] cursor-pointer"
                  >
                    Перенести несрочное на пятницу (дедлайны сохранятся)
                  </button>
                )}
              </div>
            )}

            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[var(--wf-ink)]">
                    {selectedDayInfo.label}, {selectedDayInfo.dateLabel}
                  </h2>
                  <span className="text-xs text-[var(--wf-muted)] tabular-nums">
                    {dayMeetings.length} встреч · {dayTasks.length} дел
                  </span>
                </div>
                {weekOffset !== -1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddMeeting(false);
                        setShowAddTask((v) => !v);
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                      <span>Задача</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddTask(false);
                        setMeetingDateIso(selectedDayInfo.isoDate);
                        setShowAddMeeting((v) => !v);
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                      <span>Событие</span>
                    </button>
                  </div>
                )}
              </div>

              {showAddTask && (
                <form onSubmit={handleCreateTask} className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder={`Задача на ${selectedDayInfo.label.toLowerCase()}…`}
                    required
                    className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-sm text-[var(--wf-ink)]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Проект"
                      value={newTaskProjectId}
                      onChange={(e) => setNewTaskProjectId(e.target.value)}
                      className="flex-1 min-w-[140px] h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                    >
                      <option value="">Без проекта</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="min-h-[36px] px-3.5 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                    >
                      Добавить
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddTask(false)}
                      className="min-h-[36px] px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-muted)] cursor-pointer"
                    >
                      Отмена
                    </button>
                  </div>
                </form>
              )}

              {showAddMeeting && (
                <form onSubmit={handleCreateMeeting} className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[var(--wf-border)]">
                    {(Object.keys(EVENT_TYPE_CONFIG) as EventType[]).map((typeKey) => {
                      const cfg = EVENT_TYPE_CONFIG[typeKey];
                      const isSelected = meetingType === typeKey;
                      return (
                        <button
                          key={typeKey}
                          type="button"
                          onClick={() => setMeetingType(typeKey)}
                          className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--wf-accent)] text-white shadow-xs'
                              : 'bg-[var(--wf-surface)] border border-[var(--wf-border)] text-[var(--wf-ink)] hover:border-[var(--wf-accent)]/50'
                          }`}
                        >
                          {cfg.label}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    value={meetingTitle}
                    onChange={(e) => setMeetingTitle(e.target.value)}
                    placeholder={EVENT_TYPE_CONFIG[meetingType].placeholderTitle}
                    required
                    className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-sm text-[var(--wf-ink)]"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="date"
                      aria-label="Дата события"
                      value={meetingDateIso || selectedDayInfo.isoDate}
                      onChange={(e) => setMeetingDateIso(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] tabular-nums"
                    />
                    <input
                      type="time"
                      aria-label="Время начала"
                      value={meetingTime}
                      onChange={(e) => setMeetingTime(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] tabular-nums"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={5}
                        max={480}
                        aria-label="Длительность в минутах"
                        value={meetingDuration}
                        onChange={(e) => setMeetingDuration(e.target.value)}
                        placeholder="Мин"
                        className="w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      aria-label="Проект"
                      value={meetingProjectId}
                      onChange={(e) => setMeetingProjectId(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                    >
                      <option value="">Без проекта</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Напоминание"
                      value={meetingReminder ?? -1}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setMeetingReminder(val === -1 ? null : val);
                      }}
                      className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                    >
                      {EVENT_REMINDER_LEAD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    type="text"
                    value={meetingLocation}
                    onChange={(e) => setMeetingLocation(e.target.value)}
                    placeholder={EVENT_TYPE_CONFIG[meetingType].placeholderLocation}
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  />

                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      className="min-h-[36px] px-3.5 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                    >
                      Сохранить событие
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddMeeting(false)}
                      className="min-h-[36px] px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-muted)] cursor-pointer"
                    >
                      Отмена
                    </button>
                  </div>
                </form>
              )}

              {dayMeetings.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--wf-muted)]">События дня ({dayMeetings.length})</p>
                  {dayMeetings.map((m) => {
                    const actionLink = getEventActionLink(m);
                    const typeCfg = EVENT_TYPE_CONFIG[m.eventType || 'meeting'];
                    return (
                      <div
                        key={m.id}
                        className="p-3 rounded-xl bg-[var(--wf-accent-soft)] border border-[var(--wf-accent)]/30 space-y-2"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectMeeting(m)}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-xs font-semibold text-[var(--wf-accent-text)] tabular-nums">
                            <span className="flex items-center gap-1.5">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${typeCfg.badgeClass}`}>
                                {typeCfg.shortLabel}
                              </span>
                              <Clock className="w-3.5 h-3.5" />
                              {m.startTime} ({m.durationMinutes} мин)
                            </span>
                            <span>{getProjectName(m.projectId)}</span>
                          </div>
                          <p className="text-sm font-semibold text-[var(--wf-ink)] mt-1">{m.title}</p>
                          {m.location && <p className="text-xs text-[var(--wf-muted)] mt-0.5 truncate">{m.location}</p>}
                        </button>
                        {actionLink && (
                          <div className="flex items-center">
                            <a
                              href={actionLink.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--wf-surface)] border border-[var(--wf-accent)]/40 text-xs font-semibold text-[var(--wf-accent-text)] hover:bg-[var(--wf-bg)]"
                            >
                              <Video className="w-3.5 h-3.5" />
                              <span>{actionLink.label}</span>
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--wf-muted)]">
                  {weekOffset === -1 ? 'Выполненные дела' : 'Задачи дня (без жёсткого часа)'}
                </p>
                {dayTasks.length > 0 ? (
                  <div className="divide-y divide-[var(--wf-surface-muted)]">
                    {dayTasks.map((task) => {
                      const isOverdue = Boolean(
                        task.status !== 'done' &&
                          task.originalDeadline &&
                          task.originalDeadline < todayIso
                      );
                      const isWaiting = task.status === 'waiting' || task.status === 'delegated';
                      return (
                        <div key={task.id} className="py-2.5 space-y-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectTask(task)}
                            className="w-full min-h-[40px] text-left flex items-center justify-between gap-3 hover:bg-[var(--wf-bg)] cursor-pointer rounded-lg px-1 -mx-1 py-1"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-medium text-[var(--wf-ink)]">{task.title}</p>
                                {isOverdue && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--wf-warn-bg)] text-[var(--wf-warn-text)] border border-[var(--wf-warn-border)]">
                                    Просрочено
                                  </span>
                                )}
                                {isWaiting && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--wf-surface-muted)] text-[var(--wf-muted)]">
                                    {task.status === 'delegated' ? 'Поручено' : 'Жду ответа'}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[var(--wf-muted)] mt-0.5 tabular-nums">
                                {getProjectName(task.projectId)}
                                {task.isNonUrgent ? ' · Несрочное' : ''}
                                {task.originalDeadline ? ` · Дедлайн ${task.originalDeadline}` : ''}
                              </p>
                            </div>
                            <ArrowRight className="w-4 h-4 text-[var(--wf-muted)] shrink-0" />
                          </button>
                          {renderQuickMoveButtons(task)}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--wf-muted)] py-2">
                    На {selectedDayInfo.label.toLowerCase()} {weekOffset === -1 ? 'закрытых дел не отмечено' : 'задачи не запланированы'}.
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: Horizon (7d ahead), Unscheduled & Stuck */}
          <div className="lg:col-span-5 space-y-4">
            {horizonMeetings.length > 0 && (
              <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                    Горизонт +7 дней (следующая неделя)
                  </h2>
                  <span className="text-xs text-[var(--wf-muted)] tabular-nums">
                    {horizonMeetings.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {horizonMeetings.map((m) => {
                    const callUrl = isSafeHttpUrl(m.meetingUrl);
                    return (
                      <div
                        key={m.id}
                        className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectMeeting(m)}
                          className="w-full text-left cursor-pointer"
                        >
                          <p className="text-xs font-semibold text-[var(--wf-accent-text)] tabular-nums">
                            {m.dateLabel} · {m.startTime} ({m.durationMinutes} мин)
                          </p>
                          <p className="text-sm font-medium text-[var(--wf-ink)] mt-0.5">{m.title}</p>
                        </button>
                        {callUrl && (
                          <a
                            href={callUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--wf-accent-text)] hover:underline"
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>Войти в созвон</span>
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {weekOffset !== -1 && (
              <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[var(--wf-muted)]" />
                    <span>{weekOffset === 1 ? 'Без дня (на след. неделе)' : 'Без даты (на неделе)'}</span>
                  </h2>
                  <span className="text-xs text-[var(--wf-muted)] tabular-nums">{unscheduledWeekTasks.length}</span>
                </div>

                {unscheduledWeekTasks.length > 0 ? (
                  <div className="divide-y divide-[var(--wf-surface-muted)]">
                    {unscheduledWeekTasks.map((task) => (
                      <div key={task.id} className="py-2.5 space-y-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectTask(task)}
                          className="w-full text-left hover:text-[var(--wf-accent-text)] cursor-pointer"
                        >
                          <p className="text-sm font-medium text-[var(--wf-ink)]">{task.title}</p>
                          <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                            {getProjectName(task.projectId)}
                          </p>
                        </button>
                        {renderQuickMoveButtons(task)}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--wf-muted)]">Все дела недели распределены по дням.</p>
                )}
              </section>
            )}

            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">Зависло и просрочено</h2>
                <span className="text-xs text-[var(--wf-muted)] tabular-nums">{overdueOrBlocked.length}</span>
              </div>
              <p className="text-xs text-[var(--wf-muted)]">
                Задачи не переносятся автоматически — выберите решение вручную или в «Итогах недели».
              </p>

              {overdueOrBlocked.length > 0 ? (
                <div className="divide-y divide-[var(--wf-surface-muted)]">
                  {overdueOrBlocked.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="w-full py-2.5 text-left hover:bg-[var(--wf-bg)] cursor-pointer"
                    >
                      <p className="text-sm font-medium text-[var(--wf-ink)]">{task.title}</p>
                      <p className="text-xs text-[var(--wf-warn-text)] mt-0.5 tabular-nums">
                        {task.delayReason ?? (task.originalDeadline ? `Исходный дедлайн: ${task.originalDeadline}` : 'Требует решения')}
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--wf-muted)]">Зависших обязательств нет.</p>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
