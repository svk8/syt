import React from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  formatTodayHeaderRu,
  getCalendarWeekDays,
  getMeetingsForToday,
  getTodayIso,
  getTodayKey,
} from '../lib/dateUtils';
import { isSafeHttpUrl } from '../lib/icalParser';
import { EVENT_TYPE_CONFIG, getEventActionLink } from '../lib/eventRules';
import { MainCardBorderStyle } from '../lib/palettes';
import { getWeeklyReviewState } from '../lib/plannerRules';
import { MainCardFrame } from './MainCardFrame';
import {
  EventType,
  IntegrationState,
  Meeting,
  Person,
  Project,
  Task,
  User,
  WeekDayKey,
  WeeklyReview,
} from '../types/weekflow';

interface TodayViewProps {
  user: User;
  weeklyReview: WeeklyReview;
  integrations: IntegrationState[];
  tasks: Task[];
  projects: Project[];
  people: Person[];
  meetings: Meeting[];
  onSelectTask: (task: Task) => void;
  onQuickComplete: (taskId: string) => void;
  onAddTodayTask: (title: string, projectId: string | null) => void;
  onSelectMeeting: (meeting: Meeting) => void;
  onOpenWaiting: () => void;
  onOpenPersonal: () => void;
  onOpenWeeklyReview: (mode?: 'review' | 'plan' | 'smart', offset?: number) => void;
  onOpenVoiceCapture: () => void;
  mainCardBorderStyle?: MainCardBorderStyle;
  onAddMeeting?: (input: {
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
}

export const TodayView: React.FC<TodayViewProps> = ({
  user,
  weeklyReview,
  integrations,
  tasks,
  projects,
  people,
  meetings,
  onSelectTask,
  onQuickComplete,
  onAddTodayTask,
  onSelectMeeting,
  onOpenWaiting,
  onOpenPersonal,
  onOpenWeeklyReview,
  onOpenVoiceCapture,
  mainCardBorderStyle = 'dual-pulse',
}) => {
  const [showAddTask, setShowAddTask] = React.useState(false);
  const [newTaskTitle, setNewTaskTitle] = React.useState('');
  const [newTaskProjectId, setNewTaskProjectId] = React.useState('');

  const todayHeader = formatTodayHeaderRu();
  const todayIso = getTodayIso();
  const todayKey = getTodayKey();
  const weekDays = getCalendarWeekDays();
  const weekStartIso = weekDays[0]?.isoDate ?? todayIso;
  const weekEndIso = weekDays[weekDays.length - 1]?.isoDate ?? todayIso;

  const handleCreateTodayTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddTodayTask(newTaskTitle.trim(), newTaskProjectId || null);
    setNewTaskTitle('');
    setShowAddTask(false);
  };

  const activeTasks = tasks.filter((t) => t.status !== 'done' && t.status !== 'closed');

  const mainResultTask = activeTasks.find((t) => t.isMainResult);

  const todayPlanned = activeTasks.filter(
    (t) =>
      !t.isPersonal &&
      (t.plannedPeriod === 'today' || (t.plannedPeriod === 'this_week' && t.plannedDay === todayKey)) &&
      t.id !== mainResultTask?.id &&
      t.status !== 'waiting' &&
      t.status !== 'delegated'
  );

  const focusTasks = todayPlanned
    .filter((t) => t.isFocus || t.projectId)
    .slice(0, 3);

  const todayBusinessTasks = todayPlanned.filter(
    (t) => !focusTasks.some((f) => f.id === t.id)
  );

  const waitingAndDelegated = activeTasks.filter(
    (t) => t.status === 'waiting' || t.status === 'delegated'
  );

  const personalTasks = activeTasks.filter(
    (t) =>
      t.isPersonal &&
      (t.plannedPeriod === 'today' || (t.plannedPeriod === 'this_week' && t.plannedDay === todayKey))
  );

  const todayMeetings = getMeetingsForToday(meetings, todayIso, todayKey);
  const gcalConnected =
    integrations.find((i) => i.provider === 'google_calendar')?.status === 'connected';

  const incompleteThisWeekCount = activeTasks.filter(
    (t) =>
      t.status !== 'delegated' &&
      (t.plannedPeriod === 'today' || t.plannedPeriod === 'this_week')
  ).length;

  const reviewState = getWeeklyReviewState({
    todayKey,
    weekStartIso,
    weekEndIso,
    reviewDay: user.reviewDay,
    workingDays: user.workingDays,
    completedAtIso: weeklyReview.completedAt,
    planApprovedAtIso: weeklyReview.planApprovedAt,
    nextWeekResultsCount: weeklyReview.nextWeekResults.length,
    incompleteThisWeekCount,
  });

  const getProjectName = (projectId: string | null) =>
    projects.find((p) => p.id === projectId)?.name ?? 'Без проекта';

  const getAssigneeName = (assigneeId: string) =>
    people.find((p) => p.id === assigneeId)?.name ?? 'Вы';

  const buttonToneClasses =
    reviewState.buttonTone === 'warning'
      ? 'border-[var(--wf-warn-border)] bg-[var(--wf-warn-bg)] text-[var(--wf-warn-text)]'
      : reviewState.buttonTone === 'done'
        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
        : reviewState.buttonTone === 'accent'
          ? 'border-[var(--wf-accent)]/35 bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]'
          : 'border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] hover:bg-[var(--wf-bg)]';

  return (
    <div className="space-y-5">
      {/* Compact Top Greeting & Dynamic Review / Plan Actions */}
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--wf-ink)]">
          {todayHeader} — главное
        </h1>

        <div className="flex flex-row items-center gap-2 overflow-x-auto no-scrollbar whitespace-nowrap shrink-0">
          <button
            type="button"
            onClick={() => onOpenWeeklyReview(reviewState.recommendedMode)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${buttonToneClasses}`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>{reviewState.buttonLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenWeeklyReview('plan', 1)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
            <span>План след. недели</span>
          </button>
        </div>
      </div>

      {/* Dynamic Review / Plan Reminder Banner */}
      {reviewState.reminderBanner && (
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
            reviewState.reminderBanner.tone === 'warning'
              ? 'border-[var(--wf-warn-border)] bg-[var(--wf-warn-bg)]'
              : reviewState.reminderBanner.tone === 'accent'
                ? 'border-[var(--wf-accent)]/35 bg-[var(--wf-accent-soft)]'
                : 'border-[var(--wf-border)] bg-[var(--wf-surface)]'
          }`}
        >
          <div className="space-y-0.5">
            <p
              className={`text-sm font-bold ${
                reviewState.reminderBanner.tone === 'warning'
                  ? 'text-[var(--wf-warn-text)]'
                  : reviewState.reminderBanner.tone === 'accent'
                    ? 'text-[var(--wf-accent-text)]'
                    : 'text-[var(--wf-ink)]'
              }`}
            >
              {reviewState.reminderBanner.title}
            </p>
            <p className="text-xs text-[var(--wf-muted)]">
              {reviewState.reminderBanner.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenWeeklyReview(
                reviewState.reminderBanner!.targetMode,
                reviewState.reminderBanner!.targetMode === 'plan' ? 1 : 0
              )
            }
            className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            {reviewState.reminderBanner.ctaLabel}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Main Result + Focus + Planned */}
        <div className="lg:col-span-7 space-y-5">
          {/* Main Result of the Day */}
          <MainCardFrame
            borderStyle={mainCardBorderStyle}
            ariaLabelledBy="main-result-heading"
            innerClassName="p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 id="main-result-heading" className="text-sm font-bold text-[var(--wf-accent-text)]">
                Главное сегодня
              </h2>
              {mainResultTask && (
                <span className="text-xs text-[var(--wf-muted)] tabular-nums">
                  {getProjectName(mainResultTask.projectId)}
                  {mainResultTask.directionCode ? ` · ${mainResultTask.directionCode}` : ''}
                  {mainResultTask.externalId ? ` · ${mainResultTask.externalId}` : ''}
                </span>
              )}
            </div>

            {mainResultTask ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => onSelectTask(mainResultTask)}
                  className="text-left w-full group cursor-pointer"
                >
                  <p className="text-base sm:text-lg font-bold text-[var(--wf-ink)] group-hover:text-[var(--wf-accent-text)] transition-colors">
                    {mainResultTask.title}
                  </p>
                </button>

                {mainResultTask.nextStep && (
                  <div className="bg-[var(--wf-bg)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--wf-ink)] flex items-start gap-2">
                    <ArrowRight className="w-4 h-4 text-[var(--wf-accent)] shrink-0 mt-0.5" />
                    <span>
                      <strong className="font-semibold">Ближайшее действие:</strong>{' '}
                      {mainResultTask.nextStep}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onQuickComplete(mainResultTask.id)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Выполнить</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTask(mainResultTask)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    Открыть
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-3 space-y-2.5">
                <p className="text-sm text-[var(--wf-muted)]">
                  Главный результат дня ещё не выбран. Выберите 1 ключевое дело из проектов или надиктуйте голосом.
                </p>
                <button
                  type="button"
                  onClick={onOpenVoiceCapture}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[var(--wf-accent)]" />
                  <span>Задать главное на сегодня</span>
                </button>
              </div>
            )}
          </MainCardFrame>

          {/* Focus (up to 3) */}
          {focusTasks.length > 0 && (
            <section
              aria-labelledby="focus-heading"
              className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 id="focus-heading" className="text-sm font-bold text-[var(--wf-ink)]">
                  Ещё в фокусе
                </h2>
                <span className="text-xs text-[var(--wf-muted)] tabular-nums">
                  {focusTasks.length} из 2 доп.
                </span>
              </div>

              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {focusTasks.map((task) => (
                  <div key={task.id} className="py-3 first:pt-1 last:pb-1 flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onQuickComplete(task.id)}
                      aria-label={`Выполнить «${task.title}»`}
                      className="mt-0.5 min-w-[28px] min-h-[28px] w-7 h-7 rounded-lg border border-[var(--wf-border)] hover:border-[var(--wf-accent)] flex items-center justify-center text-transparent hover:text-[var(--wf-accent-text)] transition-colors shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="flex-1 text-left min-w-0 cursor-pointer group"
                    >
                      <p className="text-sm font-semibold text-[var(--wf-ink)] group-hover:text-[var(--wf-accent-text)] transition-colors">
                        {task.title}
                      </p>
                      <p className="text-xs text-[var(--wf-muted)] mt-1 tabular-nums">
                        {getProjectName(task.projectId)}
                        {task.directionCode ? ` · ${task.directionCode}` : ''}
                        {task.externalId ? ` · ${task.externalId}` : ''}
                        {task.status === 'waiting' && task.waitingOn ? ` · Жду: ${task.waitingOn}` : ''}
                        {task.originalDeadline ? ` · Дедлайн ${task.originalDeadline}` : ''}
                      </p>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Planned Today */}
          <section
            aria-labelledby="plan-today-heading"
            className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 id="plan-today-heading" className="text-sm font-bold text-[var(--wf-ink)]">
                  План на день
                </h2>
                <span className="text-xs text-[var(--wf-muted)] tabular-nums">{todayBusinessTasks.length}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTask((v) => !v)}
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                <span>Задача</span>
              </button>
            </div>

            {showAddTask && (
              <form onSubmit={handleCreateTodayTask} className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Название задачи на сегодня…"
                  required
                  className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-sm text-[var(--wf-ink)]"
                />
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Проект для новой задачи"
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

            {todayBusinessTasks.length > 0 ? (
              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {todayBusinessTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSelectTask(task)}
                    className="w-full min-h-[48px] py-3 text-left flex items-center justify-between gap-3 hover:bg-[var(--wf-bg)] rounded-lg px-1 -mx-1 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--wf-ink)] truncate">{task.title}</p>
                      <p className="text-xs text-[var(--wf-muted)] mt-0.5 tabular-nums">
                        {getProjectName(task.projectId)}
                        {task.directionCode ? ` · ${task.directionCode}` : ''}
                        {task.externalId ? ` · ${task.externalId}` : ''}
                        {` · ${getAssigneeName(task.assigneeId)}`}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--wf-muted)] shrink-0" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--wf-muted)] py-1">
                На сегодня больше нет отдельных задач — можно добавить выше, заняться фокусом или разобрать «Поток».
              </p>
            )}
          </section>
        </div>

        {/* Right Column: Meetings (strictly 1 day), Waiting, Personal */}
        <div className="lg:col-span-5 space-y-5">
          {/* Events / Meetings Today */}
          {todayMeetings.length > 0 && (
            <section
              aria-labelledby="meetings-heading"
              className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 id="meetings-heading" className="text-sm font-bold text-[var(--wf-ink)]">
                  События на сегодня ({todayMeetings.length})
                </h2>
                <span
                  className={`text-xs ${
                    gcalConnected ? 'text-emerald-600 font-semibold' : 'text-[var(--wf-muted)]'
                  }`}
                >
                  {gcalConnected ? 'Google Calendar: синхронизирован' : 'Google Calendar: не подключён'}
                </span>
              </div>

              <div className="space-y-2.5">
                {todayMeetings.map((meeting) => {
                  const actionLink = getEventActionLink(meeting);
                  const typeCfg = EVENT_TYPE_CONFIG[meeting.eventType || 'meeting'];
                  return (
                    <div
                      key={meeting.id}
                      className="p-3.5 rounded-xl bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] border border-[var(--wf-border)] transition-colors space-y-2"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectMeeting(meeting)}
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs text-[var(--wf-accent-text)] font-semibold tabular-nums">
                          <span className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${typeCfg.badgeClass}`}>
                              {typeCfg.shortLabel}
                            </span>
                            <Clock className="w-3.5 h-3.5" />
                            {meeting.startTime} · {meeting.durationMinutes} мин
                          </span>
                          <span>{getProjectName(meeting.projectId)}</span>
                        </div>
                        <p className="text-sm font-semibold text-[var(--wf-ink)] mt-1">{meeting.title}</p>
                        {meeting.location && (
                          <p className="text-xs text-[var(--wf-muted)] mt-0.5">{meeting.location}</p>
                        )}
                      </button>
                      {actionLink && (
                        <a
                          href={actionLink.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--wf-accent-soft)] border border-[var(--wf-accent)]/30 text-xs font-semibold text-[var(--wf-accent-text)] hover:opacity-90"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>{actionLink.label}</span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Waiting / Delegated */}
          {waitingAndDelegated.length > 0 && (
            <section
              aria-labelledby="waiting-heading"
              className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 id="waiting-heading" className="text-sm font-bold text-[var(--wf-ink)]">
                  Жду ответа
                </h2>
                <button
                  type="button"
                  onClick={onOpenWaiting}
                  className="text-xs font-semibold text-[var(--wf-accent-text)] hover:underline cursor-pointer py-1"
                >
                  Все ({waitingAndDelegated.length})
                </button>
              </div>

              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {waitingAndDelegated.slice(0, 3).map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSelectTask(task)}
                    className="w-full py-2.5 text-left hover:bg-[var(--wf-bg)] cursor-pointer"
                  >
                    <p className="text-sm font-medium text-[var(--wf-ink)]">{task.title}</p>
                    <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                      {task.status === 'delegated'
                        ? `Поручено: ${getAssigneeName(task.assigneeId)}`
                        : `Жду: ${task.waitingOn ?? 'ответ'}`}{' '}
                      · {getProjectName(task.projectId)}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Personal Section */}
          {personalTasks.length > 0 && (
            <section
              aria-labelledby="personal-heading"
              className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 id="personal-heading" className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[var(--wf-muted)]" />
                  <span>Моё (личный контур)</span>
                </h2>
                <button
                  type="button"
                  onClick={onOpenPersonal}
                  className="text-xs font-semibold text-[var(--wf-accent-text)] hover:underline cursor-pointer py-1"
                >
                  Цели и деньги
                </button>
              </div>

              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {personalTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSelectTask(task)}
                    className="w-full min-h-[44px] py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[var(--wf-bg)] cursor-pointer"
                  >
                    <span className="text-sm font-medium text-[var(--wf-ink)]">{task.title}</span>
                    <ArrowRight className="w-4 h-4 text-[var(--wf-muted)] shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
