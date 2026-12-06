import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Edit3, Plus, Trash2, X } from 'lucide-react';
import { Dependency, Person, Project, Task } from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';

interface WaitingViewProps {
  tasks: Task[];
  dependencies: Dependency[];
  projects: Project[];
  people: Person[];
  onBack: () => void;
  onSelectTask: (task: Task) => void;
  onResolveWaitingTask: (taskId: string) => void;
  onTakeBackToWork: (taskId: string) => void;
  onAddDependency: (dep: Omit<Dependency, 'id'>) => void;
  onUpdateDependency: (depId: string, patch: Partial<Omit<Dependency, 'id'>>) => void;
  onDeleteDependency: (depId: string) => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}

export const WaitingView: React.FC<WaitingViewProps> = ({
  tasks,
  dependencies,
  projects,
  people,
  onBack,
  onSelectTask,
  onResolveWaitingTask,
  onTakeBackToWork,
  onAddDependency,
  onUpdateDependency,
  onDeleteDependency,
  onRequestConfirm,
}) => {
  const [showAddDep, setShowAddDep] = useState(false);
  const [editingDepId, setEditingDepId] = useState<string | null>(null);
  const [depWaitingOn, setDepWaitingOn] = useState('');
  const [depArtifact, setDepArtifact] = useState('');
  const [depProjectId, setDepProjectId] = useState('');
  const [depStatus, setDepStatus] = useState<'waiting' | 'received'>('waiting');

  const waitingTasks = tasks.filter(
    (t) => t.status === 'waiting' || t.status === 'delegated'
  );

  const getProjectName = (projectId: string | null) =>
    projects.find((p) => p.id === projectId)?.name ?? 'Без проекта';

  const getAssigneeName = (assigneeId: string) =>
    people.find((p) => p.id === assigneeId)?.name ?? 'Вы';

  const resetDepForm = () => {
    setDepWaitingOn('');
    setDepArtifact('');
    setDepProjectId('');
    setDepStatus('waiting');
    setShowAddDep(false);
    setEditingDepId(null);
  };

  const startEditDep = (dep: Dependency) => {
    setShowAddDep(false);
    setEditingDepId(dep.id);
    setDepWaitingOn(dep.waitingOn);
    setDepArtifact(dep.expectedArtifact);
    setDepProjectId(dep.projectId ?? '');
    setDepStatus(dep.status);
  };

  const handleSaveDep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!depWaitingOn.trim()) return;
    if (editingDepId) {
      onUpdateDependency(editingDepId, {
        waitingOn: depWaitingOn.trim(),
        expectedArtifact: depArtifact.trim(),
        projectId: depProjectId || null,
        status: depStatus,
      });
    } else {
      onAddDependency({
        waitingOn: depWaitingOn.trim(),
        expectedArtifact: depArtifact.trim() || 'Ожидаемый ответ / документ',
        projectId: depProjectId || null,
        requestedAt: '05.12.2026',
        status: 'waiting',
      });
    }
    resetDepForm();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 py-2 -ml-2 rounded-xl text-sm font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-surface)] flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад</span>
        </button>
      </div>

      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[var(--wf-ink)]">Жду ответа и поручения</h1>
        <p className="text-xs text-[var(--wf-muted)] mt-0.5">
          Внешние ответы от банков/партнёров и задачи, переданные команде
        </p>
      </div>

      {waitingTasks.length > 0 ? (
        <div className="space-y-3">
          {waitingTasks.map((task) => (
            <div key={task.id} className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="text-left min-w-0 flex-1 cursor-pointer group"
                >
                  <p className="text-xs font-semibold text-[var(--wf-accent-text)]">
                    {task.status === 'delegated'
                      ? `Поручено: ${getAssigneeName(task.assigneeId)}`
                      : `Жду от: ${task.waitingOn ?? 'контрагента'}`}
                    {' · '}
                    {getProjectName(task.projectId)}
                  </p>
                  <h2 className="text-sm sm:text-base font-bold text-[var(--wf-ink)] group-hover:text-[var(--wf-accent-text)] mt-1">
                    {task.title}
                  </h2>
                </button>
                {task.originalDeadline && (
                  <span className="text-xs text-[var(--wf-muted)] tabular-nums shrink-0 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {task.originalDeadline}
                  </span>
                )}
              </div>

              {(task.expectedArtifact || task.delayReason) && (
                <div className="text-xs text-[var(--wf-muted)] bg-[var(--wf-bg)] rounded-xl p-3 space-y-1">
                  {task.expectedArtifact && (
                    <p>
                      <strong className="text-[var(--wf-ink)]">Ожидаемый результат:</strong> {task.expectedArtifact}
                    </p>
                  )}
                  {task.delayReason && (
                    <p>
                      <strong className="text-[var(--wf-ink)]">Причина задержки:</strong> {task.delayReason}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onResolveWaitingTask(task.id)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Ответ получен / закрыть</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTakeBackToWork(task.id)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] text-xs font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] cursor-pointer"
                >
                  Вернуть в работу себе
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-6 text-center">
          <p className="text-sm font-medium text-[var(--wf-ink)]">Активных ожиданий нет</p>
        </div>
      )}

      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-[var(--wf-muted)]">
            Внешние зависимости проектов ({dependencies.length})
          </h2>
          <button
            type="button"
            onClick={() => {
              resetDepForm();
              setShowAddDep(true);
            }}
            className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
            <span>Зависимость</span>
          </button>
        </div>

        {(showAddDep || editingDepId) && (
          <form onSubmit={handleSaveDep} className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--wf-ink)]">
                {editingDepId ? 'Редактировать зависимость' : 'Новая внешняя зависимость'}
              </span>
              <button type="button" onClick={resetDepForm} className="text-[var(--wf-muted)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={depWaitingOn}
                onChange={(e) => setDepWaitingOn(e.target.value)}
                placeholder="От кого ждём (например, ЦБ / ТКБ)"
                required
                className="h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
              />
              <select
                value={depProjectId}
                onChange={(e) => setDepProjectId(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
              >
                <option value="">Без привязки к проекту</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={depArtifact}
              onChange={(e) => setDepArtifact(e.target.value)}
              placeholder="Какой документ или решение ждём…"
              className="w-full h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
            />
            <div className="flex flex-wrap items-center gap-2">
              {editingDepId && (
                <select
                  value={depStatus}
                  onChange={(e) => setDepStatus(e.target.value as 'waiting' | 'received')}
                  className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                >
                  <option value="waiting">Ожидается</option>
                  <option value="received">Получено</option>
                </select>
              )}
              <button
                type="submit"
                className="min-h-[36px] px-3.5 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
              >
                {editingDepId ? 'Сохранить' : 'Добавить'}
              </button>
            </div>
          </form>
        )}

        {dependencies.length > 0 ? (
          <div className="divide-y divide-[var(--wf-surface-muted)]">
            {dependencies.map((dep) => (
              <div key={dep.id} className="py-2.5 text-xs flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-[var(--wf-ink)]">
                    {dep.waitingOn} · {getProjectName(dep.projectId)}
                    <span className={`ml-2 ${dep.status === 'received' ? 'text-[var(--wf-accent-text)]' : 'text-[var(--wf-warn-text)]'}`}>
                      ({dep.status === 'received' ? 'Получено' : 'В ожидании'})
                    </span>
                  </p>
                  <p className="text-[var(--wf-muted)]">{dep.expectedArtifact}</p>
                  <p className="text-[var(--wf-muted)] opacity-80 tabular-nums">Запрос от {dep.requestedAt}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditDep(dep)}
                    aria-label={`Редактировать зависимость «${dep.waitingOn}»`}
                    className="w-7 h-7 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRequestConfirm({
                        title: `Удалить зависимость от «${dep.waitingOn}»?`,
                        description: 'Запись будет удалена из списка внешних зависимостей.',
                        confirmLabel: 'Удалить',
                        tone: 'danger',
                        onConfirm: () => onDeleteDependency(dep.id),
                      })
                    }
                    aria-label={`Удалить зависимость «${dep.waitingOn}»`}
                    className="w-7 h-7 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-danger-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--wf-muted)]">Внешних зависимостей пока нет.</p>
        )}
      </section>
    </div>
  );
};
