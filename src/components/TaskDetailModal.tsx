import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  ExternalLink,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  formatPlannedScheduleSummary,
  getDynamicDayOptionsForPeriod,
  getTodayKey,
} from '../lib/dateUtils';
import { getYouGileTaskUrl } from '../lib/yougileSync';
import { Person, PlannedPeriod, Project, Task, TaskStatus, WeekDayKey } from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';

interface TaskDetailModalProps {
  task: Task | null;
  projects: Project[];
  people: Person[];
  onClose: () => void;
  onUpdateTask: (
    taskId: string,
    patch: Partial<
      Pick<
        Task,
        | 'title'
        | 'description'
        | 'nextStep'
        | 'originalDeadline'
        | 'projectId'
        | 'assigneeId'
        | 'status'
        | 'plannedPeriod'
        | 'plannedDay'
        | 'waitingOn'
        | 'delayReason'
        | 'expectedArtifact'
        | 'isMainResult'
        | 'isFocus'
        | 'isPersonal'
        | 'isNonUrgent'
      >
    >
  ) => void;
  onDeleteTask: (taskId: string) => void;
  onCompleteTask: (taskId: string, resultText: string) => void;
  onRescheduleTask: (taskId: string, period: PlannedPeriod, day?: WeekDayKey) => void;
  onDelegateTask: (taskId: string, personId: string, expectedArtifact: string, day?: WeekDayKey) => void;
  onWaitTask: (taskId: string, waitingOn: string, delayReason: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onUpdateSubtask: (taskId: string, subtaskId: string, title: string) => void;
  onDeleteSubtask: (taskId: string, subtaskId: string) => void;
  onChangeProject: (taskId: string, projectId: string | null) => void;
  onAddPerson: (name: string, role: string) => Person;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}

const STATUS_LABELS: Record<Task['status'], string> = {
  inbox: 'В потоке',
  today: 'Сегодня',
  in_progress: 'В работе',
  waiting: 'Жду ответа',
  delegated: 'Поручено',
  done: 'Выполнено',
  closed: 'Закрыто',
};

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  task,
  projects,
  people,
  onClose,
  onUpdateTask,
  onDeleteTask,
  onCompleteTask,
  onRescheduleTask,
  onDelegateTask,
  onWaitTask,
  onToggleSubtask,
  onAddSubtask,
  onUpdateSubtask,
  onDeleteSubtask,
  onChangeProject,
  onAddPerson,
  onRequestConfirm,
}) => {
  const [showDetails, setShowDetails] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [activeAction, setActiveAction] = useState<'none' | 'complete' | 'reschedule' | 'delegate' | 'wait'>('none');
  const [resultText, setResultText] = useState('');
  const [newSubtask, setNewSubtask] = useState('');
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('');

  // Full task editor state
  const [draftTitle, setDraftTitle] = useState(task?.title ?? '');
  const [draftDescription, setDraftDescription] = useState(task?.description ?? '');
  const [draftNextStep, setDraftNextStep] = useState(task?.nextStep ?? '');
  const [draftDeadline, setDraftDeadline] = useState(task?.originalDeadline ?? '');
  const [draftProjectId, setDraftProjectId] = useState(task?.projectId ?? '');
  const [draftAssigneeId, setDraftAssigneeId] = useState(task?.assigneeId ?? 'person-owner');
  const [draftStatus, setDraftStatus] = useState<TaskStatus>(task?.status ?? 'today');
  const [draftPeriod, setDraftPeriod] = useState<PlannedPeriod>(task?.plannedPeriod ?? 'today');
  const [draftDay, setDraftDay] = useState<WeekDayKey | ''>(task?.plannedDay ?? '');
  const [draftWaitingOn, setDraftWaitingOn] = useState(task?.waitingOn ?? '');
  const [draftDelayReason, setDraftDelayReason] = useState(task?.delayReason ?? '');
  const [draftExpectedArtifact, setDraftExpectedArtifact] = useState(task?.expectedArtifact ?? '');
  const [draftIsMainResult, setDraftIsMainResult] = useState(Boolean(task?.isMainResult));
  const [draftIsFocus, setDraftIsFocus] = useState(Boolean(task?.isFocus));
  const [draftIsPersonal, setDraftIsPersonal] = useState(Boolean(task?.isPersonal));
  const [draftIsNonUrgent, setDraftIsNonUrgent] = useState(Boolean(task?.isNonUrgent));

  // Action panel state
  const todayKey = getTodayKey();
  const [selectedDay, setSelectedDay] = useState<WeekDayKey | ''>(task?.plannedDay ?? todayKey);
  const [selectedPeriod, setSelectedPeriod] = useState<PlannedPeriod>(task?.plannedPeriod ?? 'this_week');
  const [delegatePersonId, setDelegatePersonId] = useState<string>(
    people.find((p) => !p.isOwner)?.id ?? 'person-piter'
  );
  const [expectedArtifact, setExpectedArtifact] = useState(task?.expectedArtifact ?? '');
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonRole, setNewPersonRole] = useState('');
  const [waitingOn, setWaitingOn] = useState(task?.waitingOn ?? '');
  const [delayReason, setDelayReason] = useState(task?.delayReason ?? '');

  if (!task) return null;

  const isLockedClosed = task.status === 'closed';
  const project = projects.find((p) => p.id === task.projectId);
  const assignee = people.find((p) => p.id === task.assigneeId);
  const yougileUrl = getYouGileTaskUrl(task.externalId);
  const draftDayOptions = getDynamicDayOptionsForPeriod(draftPeriod);
  const rescheduleDayOptions = getDynamicDayOptionsForPeriod(selectedPeriod);

  const openEditor = () => {
    setDraftTitle(task.title);
    setDraftDescription(task.description ?? '');
    setDraftNextStep(task.nextStep ?? '');
    setDraftDeadline(task.originalDeadline ?? '');
    setDraftProjectId(task.projectId ?? '');
    setDraftAssigneeId(task.assigneeId);
    setDraftStatus(task.status);
    setDraftPeriod(task.plannedPeriod);
    setDraftDay(task.plannedDay ?? '');
    setDraftWaitingOn(task.waitingOn ?? '');
    setDraftDelayReason(task.delayReason ?? '');
    setDraftExpectedArtifact(task.expectedArtifact ?? '');
    setDraftIsMainResult(Boolean(task.isMainResult));
    setDraftIsFocus(Boolean(task.isFocus));
    setDraftIsPersonal(Boolean(task.isPersonal));
    setDraftIsNonUrgent(Boolean(task.isNonUrgent));
    setIsEditing(true);
  };

  const handleSaveFullEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || isLockedClosed) return;
    onUpdateTask(task.id, {
      title: draftTitle.trim(),
      description: draftDescription.trim(),
      nextStep: draftNextStep.trim(),
      originalDeadline: draftDeadline.trim(),
      projectId: draftProjectId || null,
      assigneeId: draftAssigneeId,
      status: draftStatus,
      plannedPeriod: draftPeriod,
      plannedDay: draftPeriod === 'unscheduled' ? undefined : draftDay || undefined,
      waitingOn: draftWaitingOn.trim(),
      delayReason: draftDelayReason.trim(),
      expectedArtifact: draftExpectedArtifact.trim(),
      isMainResult: draftIsMainResult,
      isFocus: draftIsFocus,
      isPersonal: draftIsPersonal,
      isNonUrgent: draftIsNonUrgent,
    });
    setIsEditing(false);
  };

  const handleAddSubtaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim() || isLockedClosed) return;
    onAddSubtask(task.id, newSubtask.trim());
    setNewSubtask('');
  };

  const handleSaveSubtaskEdit = (subId: string) => {
    if (!editingSubtaskTitle.trim()) return;
    onUpdateSubtask(task.id, subId, editingSubtaskTitle.trim());
    setEditingSubtaskId(null);
    setEditingSubtaskTitle('');
  };

  const handleConfirmComplete = () => {
    onCompleteTask(task.id, resultText.trim() || 'Задача выполнена');
    setActiveAction('none');
    setResultText('');
    onClose();
  };

  const handleConfirmReschedule = () => {
    const resolvedDay =
      selectedPeriod === 'unscheduled'
        ? undefined
        : selectedPeriod === 'today'
          ? todayKey
          : selectedDay || rescheduleDayOptions[0]?.key || 'mon';
    onRescheduleTask(task.id, selectedPeriod, resolvedDay);
    setActiveAction('none');
    onClose();
  };

  const handleConfirmDelegate = () => {
    let targetId = delegatePersonId;
    if (delegatePersonId === '__new__' && newPersonName.trim()) {
      const created = onAddPerson(newPersonName.trim(), newPersonRole.trim() || 'Участник');
      targetId = created.id;
    }
    onDelegateTask(
      task.id,
      targetId,
      expectedArtifact.trim() || 'Ожидается подтверждённый результат',
      selectedDay || undefined
    );
    setActiveAction('none');
    onClose();
  };

  const handleConfirmWait = () => {
    onWaitTask(
      task.id,
      waitingOn.trim() || 'Внешний ответ',
      delayReason.trim() || 'Ожидается обратная связь'
    );
    setActiveAction('none');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Задача: ${task.title}`}
    >
      <div className="w-full sm:max-w-xl bg-[var(--wf-surface)] rounded-t-3xl sm:rounded-2xl border border-[var(--wf-border)] max-h-[92vh] flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-[var(--wf-border)] rounded-full mx-auto mt-3 mb-1 shrink-0" />

        <div className="flex items-start justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-[var(--wf-surface-muted)]">
          <div className="min-w-0">
            <div className="text-xs text-[var(--wf-muted)] flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-[var(--wf-accent-text)]">{STATUS_LABELS[task.status]}</span>
              <span aria-hidden="true">·</span>
              <span>{project ? project.name : 'Без проекта'}</span>
              {task.isPersonal && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Личное</span>
                </>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--wf-ink)] mt-1 break-words">
              {task.title}
            </h2>
            {yougileUrl && (
              <a
                href={yougileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-lg bg-[var(--wf-accent-soft)] border border-[var(--wf-accent)]/30 text-xs font-semibold text-[var(--wf-accent-text)] hover:opacity-90"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Открыть в YouGile</span>
              </a>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isLockedClosed && (
              <button
                type="button"
                onClick={() => (isEditing ? setIsEditing(false) : openEditor())}
                aria-label="Редактировать задачу"
                className="min-h-[40px] px-2.5 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-surface-muted)] flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isEditing ? 'Отмена' : 'Изменить'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onRequestConfirm({
                  title: 'Удалить задачу?',
                  description: `Задача «${task.title}» будет удалена без возможности восстановления.`,
                  confirmLabel: 'Удалить задачу',
                  tone: 'danger',
                  onConfirm: () => {
                    onDeleteTask(task.id);
                    onClose();
                  },
                })
              }
              aria-label="Удалить задачу"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[var(--wf-border)] text-[var(--wf-muted)] hover:bg-[var(--wf-danger-bg)] hover:text-[var(--wf-danger-text)] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть карточку задачи"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {isLockedClosed && (
            <p className="text-xs text-[var(--wf-muted)] bg-[var(--wf-bg)] border border-[var(--wf-border)] rounded-xl px-3.5 py-2.5">
              Закрытая задача зафиксирована в истории и недоступна для редактирования (можно удалить через корзину сверху).
            </p>
          )}

          {isEditing ? (
            <form onSubmit={handleSaveFullEdit} className="space-y-3 bg-[var(--wf-bg)] rounded-xl p-4 border border-[var(--wf-accent)]/40">
              <div>
                <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Название задачи</label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-sm text-[var(--wf-ink)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Следующий шаг</label>
                <input
                  type="text"
                  value={draftNextStep}
                  onChange={(e) => setDraftNextStep(e.target.value)}
                  placeholder="Конкретное ближайшее действие…"
                  className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs sm:text-sm text-[var(--wf-ink)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Контекст / описание</label>
                <textarea
                  rows={2}
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  placeholder="Детали, договорённости, ссылки…"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs sm:text-sm text-[var(--wf-ink)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Проект</label>
                  <select
                    value={draftProjectId}
                    onChange={(e) => setDraftProjectId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  >
                    <option value="">Без проекта</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Ответственный</label>
                  <select
                    value={draftAssigneeId}
                    onChange={(e) => setDraftAssigneeId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  >
                    {people.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Статус</label>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as TaskStatus)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  >
                    {Object.entries(STATUS_LABELS)
                      .filter(([k]) => k !== 'closed')
                      .map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">
                    Исходный дедлайн (YYYY-MM-DD)
                  </label>
                  <input
                    type="text"
                    value={draftDeadline}
                    onChange={(e) => setDraftDeadline(e.target.value)}
                    placeholder="2026-12-10"
                    className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Личный план</label>
                  <select
                    value={draftPeriod}
                    onChange={(e) => {
                      const nextPeriod = e.target.value as PlannedPeriod;
                      setDraftPeriod(nextPeriod);
                      if (nextPeriod === 'today') {
                        setDraftDay(todayKey);
                      } else if (nextPeriod === 'unscheduled') {
                        setDraftDay('');
                      } else if (!draftDay) {
                        setDraftDay(nextPeriod === 'this_week' ? todayKey : 'mon');
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  >
                    <option value="today">Сегодня</option>
                    <option value="this_week">Эта неделя</option>
                    <option value="next_week">Следующая неделя</option>
                    <option value="unscheduled">Без точного дня</option>
                  </select>
                </div>

                {draftPeriod !== 'unscheduled' && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">День недели</label>
                    <select
                      value={draftPeriod === 'today' ? todayKey : draftDay}
                      onChange={(e) => setDraftDay((e.target.value || '') as WeekDayKey | '')}
                      className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                    >
                      {draftPeriod !== 'today' && <option value="">Без точного дня</option>}
                      {draftDayOptions.map((d) => (
                        <option key={d.key} value={d.key}>
                          {d.label} ({d.dateLabel})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {(draftStatus === 'waiting' || draftStatus === 'delegated' || draftWaitingOn || draftDelayReason) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <input
                    type="text"
                    value={draftWaitingOn}
                    onChange={(e) => setDraftWaitingOn(e.target.value)}
                    placeholder="От кого ждём ответ"
                    className="h-9 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  />
                  <input
                    type="text"
                    value={draftExpectedArtifact}
                    onChange={(e) => setDraftExpectedArtifact(e.target.value)}
                    placeholder="Ожидаемый результат / артефакт"
                    className="h-9 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  />
                  <input
                    type="text"
                    value={draftDelayReason}
                    onChange={(e) => setDraftDelayReason(e.target.value)}
                    placeholder="Причина паузы / задержки"
                    className="sm:col-span-2 h-9 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-1 text-xs text-[var(--wf-ink)]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftIsMainResult}
                    onChange={(e) => setDraftIsMainResult(e.target.checked)}
                  />
                  <span>Главное сегодня</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftIsFocus}
                    onChange={(e) => setDraftIsFocus(e.target.checked)}
                  />
                  <span>В фокусе дня</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftIsNonUrgent}
                    onChange={(e) => setDraftIsNonUrgent(e.target.checked)}
                  />
                  <span>Несрочное</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftIsPersonal}
                    onChange={(e) => setDraftIsPersonal(e.target.checked)}
                  />
                  <span>Личный контур</span>
                </label>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold cursor-pointer"
                >
                  Сохранить изменения
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-muted)] cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-[var(--wf-bg)] rounded-xl p-3.5 border border-[var(--wf-border)] space-y-2.5">
              {task.nextStep && (
                <div>
                  <p className="text-xs font-medium text-[var(--wf-muted)]">Следующий шаг</p>
                  <p className="text-sm text-[var(--wf-ink)] mt-0.5 flex items-start gap-1.5">
                    <ArrowRight className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                    <span>{task.nextStep}</span>
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                <div className="flex items-center gap-2 text-[var(--wf-muted)]">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <div>
                    <span>Личный план: </span>
                    <span className="font-medium text-[var(--wf-ink)] tabular-nums">
                      {formatPlannedScheduleSummary(task.plannedPeriod, task.plannedDay)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[var(--wf-muted)]">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <div>
                    <span>Исходный дедлайн: </span>
                    <span className="font-medium text-[var(--wf-ink)] tabular-nums">
                      {task.originalDeadline || 'Не задан'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--wf-border)] text-xs">
                <span className="text-[var(--wf-muted)]">
                  Ответственный: <strong className="text-[var(--wf-ink)]">{assignee?.name ?? 'Вы'}</strong>
                </span>
                {task.waitingOn && (
                  <span className="text-[var(--wf-warn-text)] font-medium">Ждём: {task.waitingOn}</span>
                )}
              </div>
            </div>
          )}

          {/* Subtasks */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--wf-muted)]">Подзадачи ({task.subtasks.length})</p>
            {task.subtasks.length > 0 && (
              <div className="divide-y divide-[var(--wf-surface-muted)] border border-[var(--wf-border)] rounded-xl bg-[var(--wf-surface)]">
                {task.subtasks.map((sub) => {
                  const isEditingSub = editingSubtaskId === sub.id;
                  return (
                    <div key={sub.id} className="px-3.5 py-2 flex items-center justify-between gap-2 min-h-[44px]">
                      {isEditingSub ? (
                        <div className="flex-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingSubtaskTitle}
                            onChange={(e) => setEditingSubtaskTitle(e.target.value)}
                            className="flex-1 h-8 px-2.5 rounded-lg border border-[var(--wf-accent)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveSubtaskEdit(sub.id)}
                            aria-label="Сохранить подзадачу"
                            className="w-8 h-8 rounded-lg bg-[var(--wf-accent)] text-white flex items-center justify-center cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSubtaskId(null)}
                            aria-label="Отменить редактирование подзадачи"
                            className="w-8 h-8 rounded-lg border border-[var(--wf-border)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isLockedClosed}
                            onClick={() => onToggleSubtask(task.id, sub.id)}
                            className="flex-1 text-left flex items-center gap-3 cursor-pointer min-w-0"
                          >
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                sub.isDone
                                  ? 'bg-[var(--wf-accent)] border-[var(--wf-accent)] text-white'
                                  : 'border-[var(--wf-border)] bg-[var(--wf-surface)] text-transparent'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </span>
                            <span className={`text-sm break-words ${sub.isDone ? 'line-through text-[var(--wf-muted)]' : 'text-[var(--wf-ink)]'}`}>
                              {sub.title}
                            </span>
                          </button>
                          {!isLockedClosed && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSubtaskId(sub.id);
                                  setEditingSubtaskTitle(sub.title);
                                }}
                                aria-label={`Редактировать подзадачу «${sub.title}»`}
                                className="w-7 h-7 rounded-lg text-[var(--wf-muted)] hover:bg-[var(--wf-bg)] hover:text-[var(--wf-ink)] flex items-center justify-center cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSubtask(task.id, sub.id)}
                                aria-label={`Удалить подзадачу «${sub.title}»`}
                                className="w-7 h-7 rounded-lg text-[var(--wf-muted)] hover:bg-[var(--wf-danger-bg)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {!isLockedClosed && (
              <form onSubmit={handleAddSubtaskSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Добавить подзадачу…"
                  className="flex-1 h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm focus:outline-none focus:border-[var(--wf-accent)]"
                />
                <button
                  type="submit"
                  aria-label="Добавить подзадачу"
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] text-sm font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Шаг</span>
                </button>
              </form>
            )}
          </div>

          {/* Expandable secondary details */}
          <div className="border-t border-[var(--wf-surface-muted)] pt-2">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="min-h-[40px] w-full flex items-center justify-between text-xs font-medium text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
            >
              <span>Подробности, проект, зависимости и история</span>
              {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showDetails && (
              <div className="mt-2.5 space-y-3 text-xs text-[var(--wf-muted)] bg-[var(--wf-bg)] rounded-xl p-3.5 border border-[var(--wf-border)]">
                {task.description && (
                  <div>
                    <span className="font-semibold text-[var(--wf-ink)]">Контекст: </span>
                    <span>{task.description}</span>
                  </div>
                )}
                <div>
                  <label htmlFor="task-project-select" className="block font-semibold text-[var(--wf-ink)] mb-1">
                    Привязанный проект
                  </label>
                  <select
                    id="task-project-select"
                    disabled={isLockedClosed}
                    value={task.projectId ?? ''}
                    onChange={(e) => onChangeProject(task.id, e.target.value || null)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  >
                    <option value="">Без проекта</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="font-semibold text-[var(--wf-ink)]">Источник: </span>
                  <span>{task.source === 'user' ? 'Добавлено вами' : task.source}</span>
                </div>
                {task.dependencies.length > 0 && (
                  <div>
                    <span className="font-semibold text-[var(--wf-ink)]">Зависимости: </span>
                    <span>{task.dependencies.join(', ')}</span>
                  </div>
                )}
                {task.history.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold text-[var(--wf-ink)]">История изменений:</p>
                    {task.history.map((h) => (
                      <div key={h.id} className="text-[var(--wf-muted)]">
                        <span className="tabular-nums">{h.timestamp}</span> — {h.action}
                        {h.note ? ` (${h.note})` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Sub-Panels */}
          {activeAction === 'complete' && (
            <div className="rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] p-3.5 space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[var(--wf-ink)]">Фиксация результата</p>
                {task.externalId && (
                  <p className="text-[11px] text-[var(--wf-accent-text)]">
                    Статус выполнения также отправится в YouGile (двусторонняя синхронизация).
                  </p>
                )}
              </div>
              <input
                type="text"
                value={resultText}
                onChange={(e) => setResultText(e.target.value)}
                placeholder="Какой реальный результат получен?"
                className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmComplete}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                >
                  Подтвердить выполнение
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAction('none')}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-muted)] cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}

          {activeAction === 'reschedule' && (
            <div className="rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[var(--wf-ink)]">
                Перенести личный план (первоначальный дедлайн сохранится)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label="Период"
                  value={selectedPeriod}
                  onChange={(e) => {
                    const nextPeriod = e.target.value as PlannedPeriod;
                    setSelectedPeriod(nextPeriod);
                    if (nextPeriod === 'today') {
                      setSelectedDay(todayKey);
                    } else if (nextPeriod === 'unscheduled') {
                      setSelectedDay('');
                    } else if (!selectedDay) {
                      setSelectedDay(nextPeriod === 'this_week' ? todayKey : 'mon');
                    }
                  }}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                >
                  <option value="today">Сегодня</option>
                  <option value="this_week">Эта неделя</option>
                  <option value="next_week">Следующая неделя</option>
                  <option value="unscheduled">Без точного дня</option>
                </select>
                {selectedPeriod !== 'unscheduled' && (
                  <select
                    aria-label="День недели"
                    value={selectedPeriod === 'today' ? todayKey : (selectedDay || rescheduleDayOptions[0]?.key || 'mon')}
                    onChange={(e) => setSelectedDay(e.target.value as WeekDayKey)}
                    className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  >
                    {rescheduleDayOptions.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label} ({d.dateLabel})
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmReschedule}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold cursor-pointer"
                >
                  Сохранить план
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAction('none')}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-muted)] cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}

          {activeAction === 'delegate' && (
            <div className="rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[var(--wf-ink)]">Поручить задачу</p>
              <select
                aria-label="Исполнитель"
                value={delegatePersonId}
                onChange={(e) => setDelegatePersonId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
              >
                {people
                  .filter((p) => !p.isOwner)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.role}
                    </option>
                  ))}
                <option value="__new__">+ Добавить нового человека</option>
              </select>
              {delegatePersonId === '__new__' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newPersonName}
                    onChange={(e) => setNewPersonName(e.target.value)}
                    placeholder="Имя исполнителя"
                    className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                  />
                  <input
                    type="text"
                    value={newPersonRole}
                    onChange={(e) => setNewPersonRole(e.target.value)}
                    placeholder="Роль (например, Юрист)"
                    className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                  />
                </div>
              )}
              <input
                type="text"
                value={expectedArtifact}
                onChange={(e) => setExpectedArtifact(e.target.value)}
                placeholder="Какой результат ждёте на проверку?"
                className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmDelegate}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold cursor-pointer"
                >
                  Поручить и поставить на контроль
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAction('none')}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-muted)] cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}

          {activeAction === 'wait' && (
            <div className="rounded-xl border border-[var(--wf-warn-border)] bg-[var(--wf-warn-bg)] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[var(--wf-ink)]">Перевести в «Жду ответа»</p>
              <input
                type="text"
                value={waitingOn}
                onChange={(e) => setWaitingOn(e.target.value)}
                placeholder="От кого ждёте ответ (например, ТКБ / ESB / Питер)?"
                className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
              />
              <input
                type="text"
                value={delayReason}
                onChange={(e) => setDelayReason(e.target.value)}
                placeholder="Причина задержки или что именно ждём"
                className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmWait}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold cursor-pointer"
                >
                  Перевести в ожидание
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAction('none')}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-muted)] cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Thumb Actions */}
        {!isLockedClosed && (
          <div className="px-4 sm:px-6 py-3 border-t border-[var(--wf-surface-muted)] bg-[var(--wf-surface)] grid grid-cols-2 sm:grid-cols-4 gap-2 pb-safe">
            <button
              type="button"
              onClick={() => setActiveAction('complete')}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Выполнить</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAction('reschedule')}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium cursor-pointer"
            >
              Перенести
            </button>
            <button
              type="button"
              onClick={() => setActiveAction('delegate')}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Поручить</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAction('wait')}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium cursor-pointer"
            >
              Жду ответа
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
