import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  Edit3,
  Loader2,
  PlugZap,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  DAY_SHORT_BY_KEY,
  getCalendarWeekDaysForOffset,
  getCalendarWeekLabel,
  getMeetingsForWeekDay,
  getTodayIso,
  sortInboxItemsByDate,
  WEEK_ORDER_KEYS,
} from '../lib/dateUtils';
import {
  proposeNextWeekPlan,
  ProposedWeekSlot,
  WeeklyDispositionAction,
} from '../lib/plannerRules';
import {
  buildWeeklySmartPlan,
  detectPortfolioGapsAndBlockers,
  getVerificationLabel,
  rankPortfolioTasks,
} from '../lib/smartPortfolioPlanner';
import { YouGileSyncResult } from '../lib/yougileSync';
import {
  Commitment,
  Dependency,
  InboxItem,
  IntegrationState,
  Meeting,
  Person,
  PlannedPeriod,
  Project,
  ProjectStage,
  ResultRecord,
  Task,
  User,
  WeekDayKey,
  WeeklyReview,
} from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';

interface WeeklyReviewViewProps {
  initialMode?: 'review' | 'plan' | 'smart';
  initialWeekOffset?: number;
  user: User;
  weeklyReview: WeeklyReview;
  tasks: Task[];
  inbox: InboxItem[];
  projects: Project[];
  stages?: ProjectStage[];
  dependencies?: Dependency[];
  commitments?: Commitment[];
  people: Person[];
  meetings: Meeting[];
  results: ResultRecord[];
  integrations: IntegrationState[];
  yougileSyncing: boolean;
  onBack: () => void;
  onSelectTask?: (task: Task) => void;
  onPromoteTaskToPeriod?: (taskId: string, period: PlannedPeriod, dayKey?: WeekDayKey) => void;
  onDisposeIncompleteTask: (
    taskId: string,
    action: WeeklyDispositionAction,
    options?: { targetDay?: WeekDayKey; assigneeId?: string; waitingOn?: string }
  ) => void;
  onAddManualResult: (title: string, projectId: string | null) => void;
  onCompleteWeeklyReview: (reviewedWeekLabel: string) => void;
  onSaveWeekPlan: (
    targetPeriod: 'next_week' | 'this_week',
    targetWeekLabel: string,
    goals: string[]
  ) => void;
  onApplyProposedPlan: (
    targetPeriod: 'next_week' | 'this_week',
    slots: ProposedWeekSlot[]
  ) => void;
  onTakeInboxItemToPlan: (
    itemId: string,
    targetPeriod: 'next_week' | 'this_week',
    dayKey?: WeekDayKey
  ) => void;
  onSyncYouGile: (
    tokenOverride?: string,
    options?: { silent?: boolean }
  ) => Promise<YouGileSyncResult>;
  onOpenIntegrations: () => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}

const REVIEW_STEPS = [
  '1. Факт недели',
  '2. Разбор незавершённого',
  '3. Поручения и итог',
];

const PLAN_STEPS = [
  '1. Входящие и Бедрин',
  '2. Предложение по дням',
  '3. Главные результаты',
];

export const WeeklyReviewView: React.FC<WeeklyReviewViewProps> = ({
  initialMode = 'review',
  initialWeekOffset,
  user,
  weeklyReview,
  tasks,
  inbox,
  projects,
  stages = [],
  dependencies = [],
  commitments = [],
  people,
  meetings,
  results,
  integrations,
  yougileSyncing,
  onBack,
  onSelectTask,
  onPromoteTaskToPeriod,
  onDisposeIncompleteTask,
  onAddManualResult,
  onCompleteWeeklyReview,
  onSaveWeekPlan,
  onApplyProposedPlan,
  onTakeInboxItemToPlan,
  onSyncYouGile,
  onOpenIntegrations,
  onRequestConfirm,
}) => {
  const [mode, setMode] = useState<'review' | 'plan' | 'smart'>(initialMode);
  const [smartGapFilter, setSmartGapFilter] = useState<
    'all' | 'high' | 'stale_sample' | 'missing_owner' | 'hypothesis'
  >('all');
  const [showAllRanked, setShowAllRanked] = useState(false);
  const [reviewStepIdx, setReviewStepIdx] = useState(0);
  const [planStepIdx, setPlanStepIdx] = useState(0);

  const [reviewWeekOffset, setReviewWeekOffset] = useState<-1 | 0>(
    initialMode === 'review' && initialWeekOffset === -1 ? -1 : 0
  );
  const [planWeekOffset, setPlanWeekOffset] = useState<0 | 1>(
    initialMode === 'plan' && initialWeekOffset === 0 ? 0 : 1
  );

  // Manual result quick form
  const [manualResultTitle, setManualResultTitle] = useState('');
  const [manualResultProjectId, setManualResultProjectId] = useState('');

  // Incomplete task target day state
  const [moveDaySelection, setMoveDaySelection] = useState<Record<string, WeekDayKey>>({});

  // Plan state: goals per target week
  const targetPeriod: 'this_week' | 'next_week' =
    planWeekOffset === 0 ? 'this_week' : 'next_week';

  const [draftNextGoals, setDraftNextGoals] = useState<string[]>(weeklyReview.nextWeekResults);
  const [draftCurrentGoals, setDraftCurrentGoals] = useState<string[]>(
    weeklyReview.currentWeekResults ?? weeklyReview.nextWeekResults
  );
  const draftGoals = planWeekOffset === 1 ? draftNextGoals : draftCurrentGoals;
  const setDraftGoals = (updater: string[] | ((prev: string[]) => string[])) => {
    if (planWeekOffset === 1) {
      setDraftNextGoals(updater);
    } else {
      setDraftCurrentGoals(updater);
    }
    setPlanSaved(false);
  };

  const [newGoalInput, setNewGoalInput] = useState('');
  const [editingGoalIdx, setEditingGoalIdx] = useState<number | null>(null);
  const [editingGoalText, setEditingGoalText] = useState('');

  // Proposed schedule slots
  const [proposedSlots, setProposedSlots] = useState<ProposedWeekSlot[] | null>(null);
  const [proposalGoalsHint, setProposalGoalsHint] = useState<string[]>([]);
  const [slotsAppliedCount, setSlotsAppliedCount] = useState<number | null>(null);
  const [reviewCompleted, setReviewCompleted] = useState(Boolean(weeklyReview.completedAt));
  const [planSaved, setPlanSaved] = useState(false);

  const todayIso = getTodayIso();
  const reviewDays = getCalendarWeekDaysForOffset(reviewWeekOffset);
  const reviewWeekLabel = getCalendarWeekLabel(reviewDays);

  const planDays = getCalendarWeekDaysForOffset(planWeekOffset);
  const planWeekLabel = getCalendarWeekLabel(planDays);

  const doneTasks = tasks.filter((t) => t.status === 'done');
  const incompleteTasks = tasks.filter(
    (t) =>
      t.status !== 'done' &&
      t.status !== 'closed' &&
      t.status !== 'delegated' &&
      (t.plannedPeriod === 'today' || t.plannedPeriod === 'this_week')
  );
  const delegatedOrWaiting = tasks.filter(
    (t) => t.status === 'delegated' || t.status === 'waiting'
  );

  const activeInbox = sortInboxItemsByDate(inbox.filter((i) => !i.isLater), 'desc');
  const bedrinInbox = activeInbox.filter((i) => i.source === 'yougile_bedrin');
  const otherInbox = activeInbox.filter((i) => i.source !== 'yougile_bedrin');
  const alreadyPlannedTasks = tasks.filter(
    (t) => t.status !== 'done' && t.status !== 'closed' && t.plannedPeriod === targetPeriod
  );

  const yougileConnected =
    integrations.find((i) => i.provider === 'yougile')?.status === 'connected';

  const getProjectName = (projectId: string | null) =>
    projects.find((p) => p.id === projectId)?.name ?? 'Без проекта';

  const getPersonName = (personId: string) =>
    people.find((p) => p.id === personId)?.name ?? 'Вы';

  const dayLoadPreview = useMemo(() => {
    const workingSet = new Set(user.workingDays);
    return planDays.map((d) => {
      const dayMeetings = getMeetingsForWeekDay(meetings, d, todayIso);
      const meetingMinutes = dayMeetings.reduce((acc, m) => acc + m.durationMinutes, 0);
      const existingTasks = alreadyPlannedTasks.filter((t) => t.plannedDay === d.key);
      const addedProposed = (proposedSlots ?? []).filter(
        (s) => s.selected && s.recommendedDay === d.key
      );
      return {
        ...d,
        isWorking: workingSet.has(d.key),
        meetingCount: dayMeetings.length,
        meetingMinutes,
        existingCount: existingTasks.length,
        proposedCount: addedProposed.length,
      };
    });
  }, [alreadyPlannedTasks, meetings, planDays, proposedSlots, todayIso, user.workingDays]);

  const rankedSmartTasks = useMemo(
    () => rankPortfolioTasks({ tasks, projects, stages, people }),
    [tasks, projects, stages, people]
  );

  const portfolioGaps = useMemo(
    () => detectPortfolioGapsAndBlockers({ projects, stages, tasks, dependencies }),
    [projects, stages, tasks, dependencies]
  );

  const smartPlan = useMemo(
    () =>
      buildWeeklySmartPlan({
        projects,
        stages,
        tasks,
        people,
        dependencies,
        commitments,
        meetings,
      }),
    [projects, stages, tasks, people, dependencies, commitments, meetings]
  );

  const filteredGaps = useMemo(() => {
    if (smartGapFilter === 'all') return portfolioGaps;
    if (smartGapFilter === 'high') {
      return portfolioGaps.filter(
        (g) => g.severity === 'high' || g.kind === 'blocker' || g.kind === 'risk'
      );
    }
    return portfolioGaps.filter((g) => g.kind === smartGapFilter);
  }, [portfolioGaps, smartGapFilter]);

  const handleGenerateProposal = () => {
    const proposal = proposeNextWeekPlan({
      tasks,
      inbox,
      projects,
      meetings,
      targetWeekDays: planDays,
      workingDays: user.workingDays,
      targetPeriod,
      existingGoals: draftGoals,
      todayIso,
    });
    setProposedSlots(proposal.slots);
    setProposalGoalsHint(proposal.suggestedGoals);
    setSlotsAppliedCount(null);
  };

  const handleAddManualFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualResultTitle.trim()) return;
    onAddManualResult(manualResultTitle.trim(), manualResultProjectId || null);
    setManualResultTitle('');
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalInput.trim() || draftGoals.length >= 3) return;
    setDraftGoals((prev) => [...prev, newGoalInput.trim()]);
    setNewGoalInput('');
  };

  const handleSaveGoalEdit = (idx: number) => {
    if (!editingGoalText.trim()) return;
    setDraftGoals((prev) => prev.map((g, i) => (i === idx ? editingGoalText.trim() : g)));
    setEditingGoalIdx(null);
    setEditingGoalText('');
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 py-2 -ml-2 rounded-xl text-sm font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-surface)] flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>К неделе</span>
        </button>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--wf-surface-muted)] rounded-xl">
          <button
            type="button"
            onClick={() => setMode('review')}
            className={`min-h-[36px] px-3.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'review'
                ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
            }`}
          >
            Итоги (прошлое)
          </button>
          <button
            type="button"
            onClick={() => setMode('plan')}
            className={`min-h-[36px] px-3.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              mode === 'plan'
                ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
            <span>План (будущее)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('smart')}
            className={`min-h-[36px] px-3.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              mode === 'smart'
                ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
            <span>Умный планировщик (карта 10.12)</span>
          </button>
        </div>
      </div>

      {/* Mode Header + Week Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--wf-ink)]">
            {mode === 'review'
              ? 'Итоги недели'
              : mode === 'plan'
                ? 'План будущей недели'
                : 'Умный планировщик (раздел 05)'}
          </h1>
          <p className="text-xs text-[var(--wf-muted)] mt-0.5">
            {mode === 'review'
              ? `Закрываем факты и незавершённые дела · ${REVIEW_STEPS[reviewStepIdx]}`
              : mode === 'plan'
                ? `Отбираем задачи, раскладываем по дням и фиксируем цели · ${PLAN_STEPS[planStepIdx]}`
                : 'Рейтинг приоритетов по критическому пути, 5-секционный план недели и детектор белых пятен'}
          </p>
        </div>

        {mode === 'review' ? (
          <div className="flex items-center gap-1.5 p-1 bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-xl self-start sm:self-auto">
            {[
              { offset: -1 as const, label: 'Прошлая' },
              { offset: 0 as const, label: 'Уходящая (текущая)' },
            ].map((w) => (
              <button
                key={w.offset}
                type="button"
                onClick={() => setReviewWeekOffset(w.offset)}
                className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  reviewWeekOffset === w.offset
                    ? 'bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)]'
                    : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                {w.label}
              </button>
            ))}
            <span className="text-[11px] text-[var(--wf-muted)] px-2 tabular-nums">
              {reviewWeekLabel}
            </span>
          </div>
        ) : mode === 'plan' ? (
          <div className="flex items-center gap-1.5 p-1 bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-xl self-start sm:self-auto">
            {[
              { offset: 0 as const, label: 'Текущая' },
              { offset: 1 as const, label: 'Следующая' },
            ].map((w) => (
              <button
                key={w.offset}
                type="button"
                onClick={() => {
                  setPlanWeekOffset(w.offset);
                  setProposedSlots(null);
                  setSlotsAppliedCount(null);
                }}
                className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  planWeekOffset === w.offset
                    ? 'bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)]'
                    : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                {w.label}
              </button>
            ))}
            <span className="text-[11px] text-[var(--wf-muted)] px-2 tabular-nums">
              {planWeekLabel}
            </span>
          </div>
        ) : (
          <div className="text-xs font-semibold text-[var(--wf-muted)] bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-xl px-3 py-2 self-start sm:self-auto tabular-nums">
            {smartPlan.generatedAtLabel} · {rankedSmartTasks.length} открытых задач
          </div>
        )}
      </div>

      {/* Step Pills (for review / plan modes) */}
      {mode !== 'smart' && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(mode === 'review' ? REVIEW_STEPS : PLAN_STEPS).map((label, idx) => {
            const isActive = (mode === 'review' ? reviewStepIdx : planStepIdx) === idx;
            return (
              <button
                key={label}
                type="button"
                onClick={() => (mode === 'review' ? setReviewStepIdx(idx) : setPlanStepIdx(idx))}
                className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[var(--wf-nav-active-bg)] border-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)]'
                    : 'bg-[var(--wf-surface)] border-[var(--wf-border)] text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* =================== MODE 1: ИТОГИ НЕДЕЛИ =================== */}
      {mode === 'review' && (
        <>
          {reviewStepIdx === 0 && (
            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                  Фактические результаты недели ({reviewWeekLabel})
                </h2>
                <span className="text-xs text-[var(--wf-muted)] tabular-nums">
                  {results.length + doneTasks.length} записей
                </span>
              </div>

              {doneTasks.length > 0 && (() => {
                const projectTasksCount = doneTasks.filter((t) => t.projectId).length;
                const routineTasksCount = doneTasks.length - projectTasksCount;
                const projectRatio = doneTasks.length > 0 ? Math.round((projectTasksCount / doneTasks.length) * 100) : 0;
                return (
                  <div className="p-3.5 rounded-2xl bg-[var(--wf-bg)] border border-[var(--wf-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-[var(--wf-ink)]">Баланс недели: Проекты vs Текучка</p>
                      <p className="text-[var(--wf-muted)] mt-0.5 tabular-nums">
                        Проектных задач: <strong className="text-[var(--wf-ink)]">{projectTasksCount}</strong> ({projectRatio}%) · Текучка/Прочее: <strong className="text-[var(--wf-ink)]">{routineTasksCount}</strong> ({100 - projectRatio}%)
                      </p>
                    </div>
                    <div className="w-32 h-2.5 bg-[var(--wf-surface-muted)] rounded-full overflow-hidden flex">
                      <div className="bg-[var(--wf-accent)] h-full" style={{ width: `${projectRatio}%` }} />
                    </div>
                  </div>
                );
              })()}

              {/* Add manual result */}
              <form onSubmit={handleAddManualFact} className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2">
                <p className="text-xs font-semibold text-[var(--wf-ink)]">
                  Зафиксировать неучтённый факт или результат недели
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={manualResultTitle}
                    onChange={(e) => setManualResultTitle(e.target.value)}
                    placeholder="Что реально сдвинули / закрыли за неделю…"
                    className="w-full sm:flex-1 min-h-[40px] h-10 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  />
                  <select
                    aria-label="Проект результата"
                    value={manualResultProjectId}
                    onChange={(e) => setManualResultProjectId(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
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
                    className="min-h-[36px] px-3.5 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Добавить факт</span>
                  </button>
                </div>
              </form>

              {results.length > 0 && (
                <div className="space-y-2">
                  {results.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl bg-[var(--wf-accent-soft)] border border-[var(--wf-accent)]/30 text-xs sm:text-sm"
                    >
                      <p className="font-semibold text-[var(--wf-ink)]">{r.title}</p>
                      <p className="text-xs text-[var(--wf-muted)] mt-0.5 tabular-nums">
                        {getProjectName(r.projectId)} · {r.date}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {doneTasks.length > 0 ? (
                <div className="divide-y divide-[var(--wf-surface-muted)]">
                  {doneTasks.map((t) => (
                    <div key={t.id} className="py-2.5 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-[var(--wf-ink)]">{t.title}</p>
                        {t.completionResult && (
                          <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                            Итог: {t.completionResult}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--wf-muted)]">
                  Выполненных задач пока не отмечено — вы можете добавить факт выше или разобрать незавершённое на шаге 2.
                </p>
              )}
            </section>
          )}

          {reviewStepIdx === 1 && (
            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                  Незавершённое уходящей недели ({incompleteTasks.length})
                </h2>
                <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                  Автопереноса нет: решите вручную, что идёт в план следующей недели, а что закрывается. Исходные дедлайны сохраняются.
                </p>
              </div>

              {incompleteTasks.length > 0 ? (
                <div className="space-y-3">
                  {incompleteTasks.map((task) => {
                    const targetDay = moveDaySelection[task.id] ?? 'mon';
                    return (
                      <div key={task.id} className="border border-[var(--wf-border)] rounded-xl p-3.5 space-y-2.5">
                        <div>
                          <p className="text-xs text-[var(--wf-muted)] tabular-nums">
                            {getProjectName(task.projectId)}
                            {task.originalDeadline ? ` · Дедлайн: ${task.originalDeadline}` : ''}
                          </p>
                          <p className="text-sm font-semibold text-[var(--wf-ink)] mt-0.5">{task.title}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label={`День для переноса задачи ${task.title}`}
                            value={targetDay}
                            onChange={(e) =>
                              setMoveDaySelection((prev) => ({
                                ...prev,
                                [task.id]: e.target.value as WeekDayKey,
                              }))
                            }
                            className="h-9 px-2 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)]"
                          >
                            {WEEK_ORDER_KEYS.map((k) => (
                              <option key={k} value={k}>
                                {DAY_SHORT_BY_KEY[k]}
                              </option>
                            ))}
                          </select>

                          {[
                            { action: 'next_week' as const, label: `На след. неделю (${DAY_SHORT_BY_KEY[targetDay]})` },
                            { action: 'move_day' as const, label: `На ${DAY_SHORT_BY_KEY[targetDay]} текущей` },
                            { action: 'delegate' as const, label: 'Поручить' },
                            { action: 'wait' as const, label: 'Жду ответа' },
                            { action: 'inbox' as const, label: 'В «Поток»' },
                            { action: 'close' as const, label: 'Закрыть' },
                          ].map((btn) => (
                            <button
                              key={btn.action}
                              type="button"
                              onClick={() => {
                                if (btn.action === 'close') {
                                  onRequestConfirm({
                                    title: `Закрыть задачу «${task.title}» без выполнения?`,
                                    description:
                                      'Задача уйдёт в архив со статусом «Закрыта», и её больше нельзя будет редактировать в работе.',
                                    confirmLabel: 'Закрыть задачу',
                                    tone: 'warning',
                                    onConfirm: () => onDisposeIncompleteTask(task.id, 'close'),
                                  });
                                  return;
                                }
                                onDisposeIncompleteTask(task.id, btn.action, { targetDay });
                              }}
                              className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                                btn.action === 'next_week'
                                  ? 'border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] font-semibold'
                                  : btn.action === 'close'
                                    ? 'border-[var(--wf-border)] hover:border-[var(--wf-danger-text)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)]'
                                    : 'border-[var(--wf-border)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)]'
                              }`}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-[var(--wf-accent-text)] font-medium">
                  Все незавершённые дела недели разобраны.
                </p>
              )}
            </section>
          )}

          {reviewStepIdx === 2 && (
            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                  Контроль поручений ({delegatedOrWaiting.length}) и фиксация итогов
                </h2>
                <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                  Проверьте ожидания от команды и партнёров, затем зафиксируйте итоги и переходите к плану новой недели.
                </p>
              </div>

              {delegatedOrWaiting.length > 0 ? (
                <div className="divide-y divide-[var(--wf-surface-muted)]">
                  {delegatedOrWaiting.map((task) => (
                    <div key={task.id} className="py-3 space-y-1">
                      <p className="text-sm font-semibold text-[var(--wf-ink)]">{task.title}</p>
                      <p className="text-xs text-[var(--wf-muted)]">
                        {task.status === 'delegated'
                          ? `Поручено: ${getPersonName(task.assigneeId)}`
                          : `Жду: ${task.waitingOn ?? 'ответ'}`}{' '}
                        · {getProjectName(task.projectId)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--wf-muted)]">Делегированных и ожидающих задач нет.</p>
              )}

              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onCompleteWeeklyReview(reviewWeekLabel);
                    setReviewCompleted(true);
                  }}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-sm font-semibold cursor-pointer"
                >
                  {reviewCompleted
                    ? `Итоги зафиксированы (${reviewWeekLabel})`
                    : `Зафиксировать итоги (${reviewWeekLabel})`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('plan');
                    setPlanWeekOffset(1);
                    setPlanStepIdx(0);
                  }}
                  className="min-h-[46px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Перейти к плану след. недели</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {/* =================== MODE 2: ПЛАН БУДУЩЕЙ НЕДЕЛИ =================== */}
      {mode === 'plan' && (
        <>
          {planStepIdx === 0 && (
            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                    Входящие в план: YouGile (А. Бедрин) и «Поток»
                  </h2>
                  <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                    Переведите нужные задачи в план {planWeekOffset === 1 ? 'следующей' : 'текущей'} недели ({planWeekLabel}) или переходите к автоматическому предложению слотов на шаге 2.
                  </p>
                </div>

                {yougileConnected ? (
                  <button
                    type="button"
                    disabled={yougileSyncing}
                    onClick={() => void onSyncYouGile().catch(() => {})}
                    className="min-h-[38px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    {yougileSyncing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--wf-accent-text)]" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                    )}
                    <span>Обновить YouGile</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenIntegrations}
                    className="min-h-[38px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    <PlugZap className="w-3.5 h-3.5 text-[var(--wf-muted)]" />
                    <span>Подключить YouGile</span>
                  </button>
                )}
              </div>

              {/* Bedrin tasks in Stream */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--wf-accent-text)]">
                  Задачи от Андрея Бедрина в «Потоке» ({bedrinInbox.length})
                </p>
                {bedrinInbox.length > 0 ? (
                  <div className="space-y-2">
                    {bedrinInbox.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--wf-ink)]">{item.rawText}</p>
                          <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                            {getProjectName(item.suggestedProjectId)} · {item.createdAt}
                            {item.suggestedNextStep ? ` · ${item.suggestedNextStep}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onTakeInboxItemToPlan(item.id, targetPeriod)}
                          className="min-h-[36px] px-3 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer shrink-0 self-start sm:self-auto"
                        >
                          В план недели
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--wf-muted)]">
                    {yougileConnected
                      ? 'Все задачи от Андрея Бедрина уже разобраны из «Потока» или новых пока нет.'
                      : 'YouGile не подключён — реальные задачи появятся здесь и в «Потоке» сразу после ввода токена.'}
                  </p>
                )}
              </div>

              {/* Other active Inbox */}
              {otherInbox.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[var(--wf-surface-muted)]">
                  <p className="text-xs font-semibold text-[var(--wf-muted)]">
                    Другие входящие в «Потоке» ({otherInbox.length})
                  </p>
                  <div className="space-y-2">
                    {otherInbox.slice(0, 5).map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border border-[var(--wf-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--wf-ink)]">{item.rawText}</p>
                          <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                            {getProjectName(item.suggestedProjectId)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onTakeInboxItemToPlan(item.id, targetPeriod)}
                          className="min-h-[36px] px-3 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer shrink-0 self-start sm:self-auto"
                        >
                          В план недели
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Already queued in target week */}
              <div className="space-y-2 pt-2 border-t border-[var(--wf-surface-muted)]">
                <p className="text-xs font-semibold text-[var(--wf-ink)]">
                  Уже отобрано в {planWeekOffset === 1 ? 'следующую' : 'текущую'} неделю ({alreadyPlannedTasks.length})
                </p>
                {alreadyPlannedTasks.length > 0 ? (
                  <div className="divide-y divide-[var(--wf-surface-muted)]">
                    {alreadyPlannedTasks.map((t) => (
                      <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[var(--wf-ink)]">{t.title}</span>
                        <span className="text-[var(--wf-muted)] shrink-0">
                          {t.plannedDay ? DAY_SHORT_BY_KEY[t.plannedDay] : 'Без дня'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--wf-muted)]">Пока задач нет — переходите к предложению плана на шаге 2.</p>
                )}
              </div>
            </section>
          )}

          {planStepIdx === 1 && (
            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                    Предложение расписания на неделю ({planWeekLabel})
                  </h2>
                  <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                    Учитывает встречи календаря, ваши рабочие дни, приоритеты проектов, бэклог и входящие от Бедрина.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateProposal}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Предложить план на неделю</span>
                </button>
              </div>

              {/* Mon-Sun load summary strip */}
              <div className="grid grid-cols-7 gap-1.5">
                {dayLoadPreview.map((d) => (
                  <div
                    key={d.isoDate}
                    className={`p-2 rounded-xl border text-center ${
                      d.isWorking
                        ? 'bg-[var(--wf-bg)] border-[var(--wf-border)]'
                        : 'bg-[var(--wf-surface-muted)]/60 border-[var(--wf-border)] opacity-70'
                    }`}
                  >
                    <p className="text-[11px] font-bold text-[var(--wf-ink)]">{d.short}</p>
                    <p className="text-[10px] text-[var(--wf-muted)] tabular-nums">{d.dateLabel}</p>
                    <p className="text-[10px] text-[var(--wf-accent-text)] font-semibold mt-1 tabular-nums">
                      {d.existingCount + d.proposedCount}д · {d.meetingCount}в
                    </p>
                  </div>
                ))}
              </div>

              {slotsAppliedCount !== null && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  В расписание добавлено / распределено задач: {slotsAppliedCount}. Можно переходить к шагу 3 и утвердить цели.
                </div>
              )}

              {proposedSlots ? (
                proposedSlots.length > 0 ? (
                  <div className="space-y-3">
                    <div className="space-y-2">
                      {proposedSlots.map((slot) => (
                        <div
                          key={slot.id}
                          className={`p-3 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 ${
                            slot.selected
                              ? 'border-[var(--wf-accent)]/40 bg-[var(--wf-bg)]'
                              : 'border-[var(--wf-border)] opacity-60'
                          }`}
                        >
                          <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={slot.selected}
                              onChange={(e) =>
                                setProposedSlots((prev) =>
                                  (prev ?? []).map((s) =>
                                    s.id === slot.id ? { ...s, selected: e.target.checked } : s
                                  )
                                )
                              }
                              className="mt-1 h-4 w-4 rounded accent-[var(--wf-accent)]"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {slot.isBedrin && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]">
                                    Бедрин · YouGile
                                  </span>
                                )}
                                <span className="text-xs text-[var(--wf-muted)]">
                                  {slot.projectName}
                                </span>
                              </div>
                              <p className="text-sm font-semibold text-[var(--wf-ink)] mt-0.5">
                                {slot.title}
                              </p>
                              <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                                {slot.reason}
                              </p>
                            </div>
                          </label>

                          <div className="flex items-center gap-2 shrink-0 pl-6 sm:pl-0">
                            <span className="text-xs text-[var(--wf-muted)]">День:</span>
                            <select
                              aria-label={`День для ${slot.title}`}
                              value={slot.recommendedDay}
                              onChange={(e) => {
                                const nextDay = e.target.value as WeekDayKey;
                                setProposedSlots((prev) =>
                                  (prev ?? []).map((s) =>
                                    s.id === slot.id ? { ...s, recommendedDay: nextDay } : s
                                  )
                                );
                              }}
                              className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-ink)]"
                            >
                              {WEEK_ORDER_KEYS.map((k) => (
                                <option key={k} value={k}>
                                  {DAY_SHORT_BY_KEY[k]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={proposedSlots.filter((s) => s.selected).length === 0}
                      onClick={() => {
                        const selected = proposedSlots.filter((s) => s.selected);
                        onApplyProposedPlan(targetPeriod, selected);
                        setSlotsAppliedCount(selected.length);
                        setProposedSlots((prev) => (prev ?? []).filter((s) => !s.selected));
                      }}
                      className="w-full min-h-[44px] rounded-xl bg-[var(--wf-nav-active-bg)] disabled:opacity-45 text-[var(--wf-nav-active-text)] text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      Принять выбранные слоты в расписание ({proposedSlots.filter((s) => s.selected).length})
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--wf-muted)]">
                    Свободных нераспределённых задач в «Потоке» и бэклоге сейчас нет — все дела уже в расписании.
                  </p>
                )
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--wf-border)] p-5 text-center space-y-2">
                  <Calendar className="w-6 h-6 text-[var(--wf-accent-text)] mx-auto" />
                  <p className="text-sm font-medium text-[var(--wf-ink)]">
                    Нажмите «Предложить план на неделю», чтобы система сбалансировала задачи по дням без перегруза.
                  </p>
                  <p className="text-xs text-[var(--wf-muted)]">
                    Любой предложенный слот и день можно поменять вручную до сохранения.
                  </p>
                </div>
              )}
            </section>
          )}

          {planStepIdx === 2 && (
            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                    Главные результаты недели (до 3) · {planWeekLabel}
                  </h2>
                  <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                    Задач в расписании: {alreadyPlannedTasks.length}. Зафиксируйте 1–3 ключевых результата и утвердите план.
                  </p>
                </div>
                {draftGoals.length < 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      const sourceHints =
                        proposalGoalsHint.length > 0
                          ? proposalGoalsHint
                          : proposeNextWeekPlan({
                              tasks,
                              inbox,
                              projects,
                              meetings,
                              targetWeekDays: planDays,
                              workingDays: user.workingDays,
                              targetPeriod,
                              existingGoals: [],
                              todayIso,
                            }).suggestedGoals;
                      const merged = [...draftGoals];
                      sourceHints.forEach((h) => {
                        if (merged.length < 3 && !merged.includes(h)) {
                          merged.push(h);
                        }
                      });
                      setDraftGoals(merged);
                    }}
                    className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Подставить предложенные</span>
                  </button>
                )}
              </div>

              <ul className="space-y-2">
                {draftGoals.map((goal, idx) => (
                  <li
                    key={idx}
                    className="p-3 rounded-xl bg-[var(--wf-bg)] flex items-center justify-between gap-2 text-sm text-[var(--wf-ink)]"
                  >
                    {editingGoalIdx === idx ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingGoalText}
                          onChange={(e) => setEditingGoalText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveGoalEdit(idx);
                            }
                          }}
                          className="flex-1 h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs sm:text-sm text-[var(--wf-ink)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveGoalEdit(idx)}
                          aria-label="Сохранить цель недели"
                          className="w-8 h-8 rounded-lg bg-[var(--wf-accent)] text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingGoalIdx(null)}
                          aria-label="Отменить"
                          className="w-8 h-8 rounded-lg border border-[var(--wf-border)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="flex-1">{goal}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGoalIdx(idx);
                              setEditingGoalText(goal);
                            }}
                            aria-label={`Редактировать цель ${idx + 1}`}
                            className="w-8 h-8 rounded-lg text-[var(--wf-muted)] hover:text-[var(--wf-ink)] flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDraftGoals((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            aria-label={`Убрать цель ${idx + 1}`}
                            className="w-8 h-8 rounded-lg text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>

              {draftGoals.length < 3 && (
                <form onSubmit={handleAddGoal} className="flex gap-2">
                  <input
                    type="text"
                    value={newGoalInput}
                    onChange={(e) => setNewGoalInput(e.target.value)}
                    placeholder="Добавить результат будущей недели…"
                    className="flex-1 h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
                  >
                    Добавить
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => {
                  onSaveWeekPlan(targetPeriod, planWeekLabel, draftGoals);
                  setPlanSaved(true);
                }}
                className="w-full min-h-[46px] rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-sm font-semibold cursor-pointer"
              >
                {planSaved
                  ? `План недели утверждён (${planWeekLabel})`
                  : `Утвердить план недели (${planWeekLabel})`}
              </button>
            </section>
          )}
        </>
      )}

      {/* =================== MODE 3: УМНЫЙ ПЛАНИРОВЩИК (РАЗДЕЛ 05) =================== */}
      {mode === 'smart' && (
        <div className="space-y-5">
          {/* KPI Summary Bar */}
          <section
            aria-label="Сводка умного планировщика"
            className="grid grid-cols-2 sm:grid-cols-4 bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-[var(--wf-border)]"
          >
            <div className="px-4 py-3">
              <span className="text-[11px] font-medium text-[var(--wf-muted)] block">В фокусе приоритета</span>
              <span className="text-lg font-bold text-[var(--wf-ink)] tabular-nums">
                {rankedSmartTasks.length}
              </span>
              <span className="text-[11px] text-[var(--wf-muted)] ml-1.5">задач</span>
            </div>
            <div className="px-4 py-3">
              <span className="text-[11px] font-medium text-[var(--wf-muted)] block">Обязательных результатов</span>
              <span className="text-lg font-bold text-[var(--wf-accent-text)] tabular-nums">
                {smartPlan.mandatoryResults.length}
              </span>
              <span className="text-[11px] text-[var(--wf-muted)] ml-1.5">на неделю</span>
            </div>
            <div className="px-4 py-3">
              <span className="text-[11px] font-medium text-[var(--wf-muted)] block">Ожидания контрагентов</span>
              <span className="text-lg font-bold text-[var(--wf-ink)] tabular-nums">
                {smartPlan.expectedCounterpartyReplies.length}
              </span>
              <span className="text-[11px] text-[var(--wf-muted)] ml-1.5">пунктов</span>
            </div>
            <div className="px-4 py-3">
              <span className="text-[11px] font-medium text-[var(--wf-muted)] block">Блокеры и гипотезы</span>
              <span className="text-lg font-bold text-[var(--wf-warn-text)] tabular-nums">
                {portfolioGaps.length}
              </span>
              <span className="text-[11px] text-[var(--wf-muted)] ml-1.5">сигналов</span>
            </div>
          </section>

          {/* 1. Ranked Priority Queue */}
          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                  Рейтинг приоритетов недели (Топ фокуса)
                </h2>
                <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                  Взвешивает ранг проекта (01–04), критический путь, просрочку от 07.12, статус выборки 08.12 и разблокировку общих банков
                </p>
              </div>
              {rankedSmartTasks.length > 8 && (
                <button
                  type="button"
                  onClick={() => setShowAllRanked((v) => !v)}
                  className="min-h-[34px] px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
                >
                  {showAllRanked ? 'Свернуть до топ-8' : `Показать все (${rankedSmartTasks.length})`}
                </button>
              )}
            </div>

            {rankedSmartTasks.length > 0 ? (
              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {(showAllRanked ? rankedSmartTasks : rankedSmartTasks.slice(0, 8)).map((item, idx) => (
                  <div
                    key={item.task.id}
                    className="py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono font-bold text-[var(--wf-accent-text)] tabular-nums">
                          #{idx + 1} · {item.score.total} б.
                        </span>
                        <span className="font-semibold text-[var(--wf-muted)]">
                          {item.project ? `${item.project.code ?? ''} ${item.project.name}`.trim() : 'Портфель'}
                        </span>
                        {item.task.directionCode && (
                          <span className="font-mono text-[var(--wf-ink)]">{item.task.directionCode}</span>
                        )}
                        {item.task.externalId && (
                          <span className="font-mono text-[var(--wf-muted)]">{item.task.externalId}</span>
                        )}
                        {item.isOverdue && (
                          <span className="text-[var(--wf-danger-text)] font-semibold">
                            Срок {item.task.originalDeadline}
                          </span>
                        )}
                        {!item.isOverdue && item.isNeedsFreshnessCheck && (
                          <span className="text-[var(--wf-warn-text)] font-semibold">
                            YouGile от 08.12
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectTask?.(item.task)}
                        className="text-left text-sm font-semibold text-[var(--wf-ink)] hover:text-[var(--wf-accent-text)] transition-colors cursor-pointer"
                      >
                        {item.task.title}
                      </button>

                      <p className="text-xs text-[var(--wf-muted)]">
                        Исполнитель: <strong className="text-[var(--wf-ink)]">{item.assigneeName}</strong> ·{' '}
                        {item.score.reasons.slice(0, 3).join(' · ')}
                        {' · '}
                        <span>{getVerificationLabel(item.task.verificationStatus)}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {onPromoteTaskToPeriod && (
                        <>
                          <button
                            type="button"
                            onClick={() => onPromoteTaskToPeriod(item.task.id, 'today')}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                              item.task.plannedPeriod === 'today'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                : 'bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white'
                            }`}
                          >
                            {item.task.plannedPeriod === 'today' ? 'Уже в Сегодня' : 'В план сегодня'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onPromoteTaskToPeriod(item.task.id, 'this_week')}
                            className="min-h-[34px] px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
                          >
                            На неделю
                          </button>
                        </>
                      )}
                      {onSelectTask && (
                        <button
                          type="button"
                          onClick={() => onSelectTask(item.task)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
                        >
                          Открыть
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--wf-muted)]">Открытых задач для ранжирования сейчас нет.</p>
            )}
          </section>

          {/* 2. 5-Section Weekly Synthesis Plan */}
          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                5-секционный план недели (синтез карты)
              </h2>
              <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                Разделяет результаты недели, личный фокус Сергея, поручения команде, ответы контрагентов и точки актуализации
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Section 1: Mandatory Weekly Results */}
              <div className="p-3.5 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2.5">
                <h3 className="text-xs font-bold text-[var(--wf-accent-text)] uppercase tracking-wide">
                  1. Обязательные результаты недели ({smartPlan.mandatoryResults.length})
                </h3>
                {smartPlan.mandatoryResults.length > 0 ? (
                  <ul className="space-y-2">
                    {smartPlan.mandatoryResults.map((res) => (
                      <li key={res.id} className="text-xs space-y-0.5 border-b border-[var(--wf-border)]/60 pb-2 last:border-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[var(--wf-muted)]">
                            {res.projectCode} · {res.directionCode}
                          </span>
                          <span className="text-[11px] font-semibold text-[var(--wf-accent-text)] tabular-nums">
                            {res.score} б.
                          </span>
                        </div>
                        <p className="font-semibold text-[var(--wf-ink)]">{res.title}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--wf-muted)]">Нет критических результатов в работе.</p>
                )}
              </div>

              {/* Section 2: Sergey's Actions */}
              <div className="p-3.5 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2.5">
                <h3 className="text-xs font-bold text-[var(--wf-ink)] uppercase tracking-wide">
                  2. Действия Сергея ({smartPlan.sergeyActions.length})
                </h3>
                {smartPlan.sergeyActions.length > 0 ? (
                  <ul className="space-y-2">
                    {smartPlan.sergeyActions.map((item) => (
                      <li
                        key={item.task.id}
                        className="text-xs flex items-start justify-between gap-2 border-b border-[var(--wf-border)]/60 pb-2 last:border-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--wf-ink)]">
                            {item.task.externalId ? `[${item.task.externalId}] ` : ''}
                            {item.task.title}
                          </p>
                          <p className="text-[11px] text-[var(--wf-muted)]">
                            {item.project?.name ?? 'Портфель'}
                            {item.task.directionCode ? ` · ${item.task.directionCode}` : ''}
                          </p>
                        </div>
                        {onPromoteTaskToPeriod && (
                          <button
                            type="button"
                            onClick={() => onPromoteTaskToPeriod(item.task.id, 'today')}
                            className="shrink-0 min-h-[28px] px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[11px] font-semibold text-[var(--wf-ink)] hover:border-[var(--wf-accent)] cursor-pointer"
                          >
                            Сегодня
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--wf-muted)]">Личных задач Сергея в очереди нет.</p>
                )}
              </div>

              {/* Section 3: Delegated by Team Member */}
              <div className="p-3.5 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2.5">
                <h3 className="text-xs font-bold text-[var(--wf-ink)] uppercase tracking-wide flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                  <span>3. Делегированные задачи по людям ({smartPlan.delegatedByPerson.length})</span>
                </h3>
                {smartPlan.delegatedByPerson.length > 0 ? (
                  <div className="space-y-2.5">
                    {smartPlan.delegatedByPerson.map((group) => (
                      <div key={group.personId} className="space-y-1 border-b border-[var(--wf-border)]/60 pb-2 last:border-0 last:pb-0">
                        <p className="text-xs font-bold text-[var(--wf-ink)]">
                          {group.personName}{' '}
                          <span className="font-normal text-[var(--wf-muted)]">· {group.personRole}</span>
                        </p>
                        <ul className="space-y-1 pl-2.5 border-l-2 border-[var(--wf-border)]">
                          {group.tasks.map((item) => (
                            <li key={item.task.id} className="text-xs text-[var(--wf-ink)]">
                              <button
                                type="button"
                                onClick={() => onSelectTask?.(item.task)}
                                className="text-left hover:text-[var(--wf-accent-text)] cursor-pointer"
                              >
                                {item.task.externalId ? `[${item.task.externalId}] ` : ''}
                                {item.task.title}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--wf-muted)]">Нет делегированных задач на контроле.</p>
                )}
              </div>

              {/* Section 4 & 5 Combined Column */}
              <div className="space-y-4">
                {/* Section 4: Expected Counterparty Replies */}
                <div className="p-3.5 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2.5">
                  <h3 className="text-xs font-bold text-[var(--wf-ink)] uppercase tracking-wide">
                    4. Ожидаемые ответы контрагентов ({smartPlan.expectedCounterpartyReplies.length})
                  </h3>
                  {smartPlan.expectedCounterpartyReplies.length > 0 ? (
                    <ul className="space-y-2">
                      {smartPlan.expectedCounterpartyReplies.map((rep) => (
                        <li key={rep.id} className="text-xs border-b border-[var(--wf-border)]/60 pb-2 last:border-0 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[var(--wf-ink)]">{rep.waitingOn}</span>
                            <span
                              className={`text-[11px] tabular-nums ${
                                rep.isOverdue ? 'text-[var(--wf-danger-text)] font-semibold' : 'text-[var(--wf-muted)]'
                              }`}
                            >
                              {rep.requestedAt}
                            </span>
                          </div>
                          <p className="text-[var(--wf-muted)] mt-0.5">
                            {rep.projectName}: {rep.expectedArtifact}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--wf-muted)]">Внешних ожиданий не зафиксировано.</p>
                  )}
                </div>

                {/* Section 5: Sync Points & Clarifications */}
                <div className="p-3.5 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2.5">
                  <h3 className="text-xs font-bold text-[var(--wf-ink)] uppercase tracking-wide">
                    5. Созвоны и точки актуализации ({smartPlan.syncPointsAndClarifications.length})
                  </h3>
                  {smartPlan.syncPointsAndClarifications.length > 0 ? (
                    <ul className="space-y-2">
                      {smartPlan.syncPointsAndClarifications.map((pt) => (
                        <li key={pt.id} className="text-xs border-b border-[var(--wf-border)]/60 pb-2 last:border-0 last:pb-0">
                          <p className="font-semibold text-[var(--wf-ink)]">{pt.title}</p>
                          <p className="text-[11px] text-[var(--wf-muted)]">{pt.context}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--wf-muted)]">Точек синхронизации пока нет.</p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 3. Blocker, Hypothesis & White-Spot Detector */}
          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-[var(--wf-warn-text)]" />
                  <span>Детектор блокеров, гипотез и «белых пятен» ({filteredGaps.length})</span>
                </h2>
                <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                  Подсвечивает риск 7.99 / ДБО, незакрытую выборку YouGile от 08.12, направления без владельца и неподтверждённые тарифы
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'all' as const, label: `Все (${portfolioGaps.length})` },
                { key: 'high' as const, label: 'Высокий риск / блокеры' },
                { key: 'stale_sample' as const, label: 'Статус YouGile 08.12' },
                { key: 'missing_owner' as const, label: 'Нет владельца' },
                { key: 'hypothesis' as const, label: 'Гипотезы и тарифы' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSmartGapFilter(tab.key)}
                  className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                    smartGapFilter === tab.key
                      ? 'bg-[var(--wf-nav-active-bg)] border-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)]'
                      : 'bg-[var(--wf-bg)] border-[var(--wf-border)] text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredGaps.length > 0 ? (
              <div className="space-y-2.5">
                {filteredGaps.map((gap) => (
                  <div
                    key={gap.id}
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                      gap.severity === 'high'
                        ? 'border-[var(--wf-danger-text)]/35 bg-[var(--wf-bg)]'
                        : 'border-[var(--wf-border)] bg-[var(--wf-bg)]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`font-bold flex items-center gap-1 ${
                            gap.severity === 'high'
                              ? 'text-[var(--wf-danger-text)]'
                              : 'text-[var(--wf-warn-text)]'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{gap.codeLabel}</span>
                        </span>
                        <span className="text-[var(--wf-muted)]">· {gap.projectName}</span>
                      </div>
                      <p className="text-sm font-semibold text-[var(--wf-ink)]">{gap.title}</p>
                      <p className="text-xs text-[var(--wf-muted)]">
                        {gap.detail} — <span className="text-[var(--wf-ink)]">{gap.suggestedAction}</span>
                      </p>
                    </div>

                    {gap.linkedTaskId && onPromoteTaskToPeriod && (
                      <button
                        type="button"
                        onClick={() => onPromoteTaskToPeriod(gap.linkedTaskId!, 'today')}
                        className="min-h-[34px] px-3 rounded-lg border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] text-xs font-semibold shrink-0 self-start sm:self-auto cursor-pointer"
                      >
                        Взять на уточнение
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--wf-muted)]">По выбранному фильтру пробелов не найдено.</p>
            )}
          </section>
        </div>
      )}

      {/* Bottom Step Navigation */}
      {mode !== 'smart' && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={(mode === 'review' ? reviewStepIdx : planStepIdx) === 0}
            onClick={() =>
              mode === 'review'
                ? setReviewStepIdx((i) => Math.max(0, i - 1))
                : setPlanStepIdx((i) => Math.max(0, i - 1))
            }
            className="min-h-[44px] px-4 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] disabled:opacity-40 text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
          >
            Назад
          </button>
          <button
            type="button"
            disabled={(mode === 'review' ? reviewStepIdx : planStepIdx) === 2}
            onClick={() =>
              mode === 'review'
                ? setReviewStepIdx((i) => Math.min(2, i + 1))
                : setPlanStepIdx((i) => Math.min(2, i + 1))
            }
            className="min-h-[44px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] disabled:opacity-40 text-[var(--wf-nav-active-text)] text-xs font-semibold cursor-pointer"
          >
            Следующий шаг
          </button>
        </div>
      )}
    </div>
  );
};
