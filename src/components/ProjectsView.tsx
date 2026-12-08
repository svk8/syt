import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Plus, Sparkles, X } from 'lucide-react';
import {
  InboxItem,
  Partner,
  Person,
  PortfolioCategory,
  Project,
  ProjectStatus,
  Task,
} from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';
import { PeoplePartnersDirectory } from './PeoplePartnersDirectory';
import { ProjectAiApplySelection, ProjectAiPanel } from './ProjectAiPanel';
import { ProjectAiRiskLevel } from '../lib/projectAiRules';

interface ProjectsViewProps {
  projects: Project[];
  partners: Partner[];
  people: Person[];
  tasks: Task[];
  laterItems: InboxItem[];
  onSelectProject: (project: Project) => void;
  onCreateProject: (input: {
    name: string;
    portfolioCategory: PortfolioCategory;
    status: ProjectStatus;
    priority: number;
    purpose: string;
    expectedOutcome: string;
    nextStep: string;
    currentState?: string;
    nearestResult?: string;
    initialBlockers?: string[];
    initialRisks?: { title: string; level: ProjectAiRiskLevel }[];
    initialStages?: string[];
    initialTasks?: string[];
  }) => void;
  onOpenStreamLater: () => void;
  onAddPartner: (partner: Omit<Partner, 'id'>) => void;
  onUpdatePartner: (partnerId: string, patch: Partial<Omit<Partner, 'id'>>) => void;
  onDeletePartner: (partnerId: string) => void;
  onAddPerson: (name: string, role: string) => Person;
  onUpdatePerson: (personId: string, patch: Partial<Pick<Person, 'name' | 'role'>>) => void;
  onDeletePerson: (personId: string) => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}

const FILTER_TABS: { key: ProjectStatus | 'all'; label: string }[] = [
  { key: 'active', label: 'Активные' },
  { key: 'waiting', label: 'Ожидание' },
  { key: 'pilot', label: 'Пилоты' },
  { key: 'completed', label: 'Завершённые' },
  { key: 'later', label: 'Потом' },
  { key: 'all', label: 'Все' },
];

const CATEGORY_SECTIONS: { key: PortfolioCategory; title: string }[] = [
  { key: 'strategic', title: 'Стратегические проекты' },
  { key: 'operating', title: 'Действующие направления' },
  { key: 'pilot', title: 'Экспериментальные пилоты' },
  { key: 'personal', title: 'Личное направление' },
];

const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Активен',
  waiting: 'На паузе / ожидание',
  pilot: 'Пилот',
  completed: 'Завершён',
  later: 'На потом',
};

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  partners,
  people,
  tasks,
  laterItems,
  onSelectProject,
  onCreateProject,
  onOpenStreamLater,
  onAddPartner,
  onUpdatePartner,
  onDeletePartner,
  onAddPerson,
  onUpdatePerson,
  onDeletePerson,
  onRequestConfirm,
}) => {
  const [filter, setFilter] = useState<ProjectStatus | 'all'>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showAiArchitect, setShowAiArchitect] = useState(true);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<PortfolioCategory>('operating');
  const [newStatus, setNewStatus] = useState<ProjectStatus>('active');
  const [newPriority, setNewPriority] = useState('1');
  const [newPurpose, setNewPurpose] = useState('');
  const [newOutcome, setNewOutcome] = useState('');
  const [newNextStep, setNewNextStep] = useState('');
  const [newCurrentState, setNewCurrentState] = useState('');
  const [newNearestResult, setNewNearestResult] = useState('');
  const [attachedStages, setAttachedStages] = useState<string[]>([]);
  const [attachedTasks, setAttachedTasks] = useState<string[]>([]);
  const [attachedBlockers, setAttachedBlockers] = useState<string[]>([]);
  const [attachedRisks, setAttachedRisks] = useState<{ title: string; level: ProjectAiRiskLevel }[]>([]);

  const portfolioContext = useMemo(
    () =>
      projects.map((p) => ({
        id: p.id,
        name: p.name,
        portfolioCategory: p.portfolioCategory,
        status: p.status,
        priority: p.priority,
      })),
    [projects]
  );

  const filteredProjects =
    filter === 'all' ? projects : projects.filter((p) => p.status === filter);

  const countOpenTasks = (projectId: string) =>
    tasks.filter((t) => t.projectId === projectId && t.status !== 'done' && t.status !== 'closed').length;

  const resetCreateForm = () => {
    setNewName('');
    setNewCategory('operating');
    setNewStatus('active');
    setNewPriority('1');
    setNewPurpose('');
    setNewOutcome('');
    setNewNextStep('');
    setNewCurrentState('');
    setNewNearestResult('');
    setAttachedStages([]);
    setAttachedTasks([]);
    setAttachedBlockers([]);
    setAttachedRisks([]);
    setShowCreateForm(false);
  };

  const handleApplyAiToForm = (selection: ProjectAiApplySelection) => {
    const p = selection.proposal;
    setNewName(p.name);
    setNewCategory(p.portfolioCategory);
    setNewStatus(p.status);
    setNewPriority(String(p.priority));
    setNewPurpose(p.purpose);
    setNewOutcome(p.expectedOutcome);
    setNewNextStep(p.nextStep);
    setNewCurrentState(p.currentState);
    setNewNearestResult(p.nearestResult);
    setAttachedStages(selection.selectedStages);
    setAttachedTasks(selection.selectedTasks);
    setAttachedBlockers(selection.selectedBlockers);
    setAttachedRisks(selection.selectedRisks);
    setShowAiArchitect(false);
  };

  const handleCreateDirectlyFromAi = (selection: ProjectAiApplySelection) => {
    const p = selection.proposal;
    onCreateProject({
      name: p.name,
      portfolioCategory: p.portfolioCategory,
      status: p.status,
      priority: p.priority,
      purpose: p.purpose || 'Цель проекта уточняется',
      expectedOutcome: p.expectedOutcome || 'Целевой результат в работе',
      nextStep: p.nextStep || 'Определить первый шаг',
      currentState: p.currentState,
      nearestResult: p.nearestResult,
      initialBlockers: selection.selectedBlockers,
      initialRisks: selection.selectedRisks,
      initialStages: selection.selectedStages,
      initialTasks: selection.selectedTasks,
    });
    resetCreateForm();
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const priorityNum = Number(newPriority);
    onCreateProject({
      name: newName.trim(),
      portfolioCategory: newCategory,
      status: newStatus,
      priority: Number.isFinite(priorityNum) && priorityNum > 0 ? priorityNum : projects.length + 1,
      purpose: newPurpose.trim() || 'Цель проекта уточняется',
      expectedOutcome: newOutcome.trim() || 'Целевой результат в работе',
      nextStep: newNextStep.trim() || 'Определить первый шаг',
      currentState: newCurrentState.trim() || undefined,
      nearestResult: newNearestResult.trim() || undefined,
      initialBlockers: attachedBlockers,
      initialRisks: attachedRisks,
      initialStages: attachedStages,
      initialTasks: attachedTasks,
    });
    resetCreateForm();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--wf-ink)]">Проекты</h1>
          <p className="text-xs text-[var(--wf-muted)] mt-0.5">
            Портфель проектов, связанные партнёры, банки и участники команды
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="min-h-[42px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] hover:opacity-90 text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
        >
          {showCreateForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showCreateForm ? 'Закрыть форму' : 'Новый проект'}</span>
        </button>
      </div>

      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-[var(--wf-surface)] border border-[var(--wf-accent)]/50 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">Создать проект</h2>
            <button
              type="button"
              onClick={() => setShowAiArchitect((v) => !v)}
              aria-expanded={showAiArchitect}
              className="min-h-[34px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:border-[var(--wf-accent)] text-xs font-semibold text-[var(--wf-accent-text)] flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{showAiArchitect ? 'Скрыть помощник Gemini' : 'Продумать с Gemini'}</span>
            </button>
          </div>

          {showAiArchitect && (
            <ProjectAiPanel
              mode="create"
              portfolioContext={portfolioContext}
              draft={{
                name: newName || undefined,
                portfolioCategory: newCategory,
                status: newStatus,
                priority: Number(newPriority) > 0 ? Number(newPriority) : undefined,
                purpose: newPurpose || undefined,
                expectedOutcome: newOutcome || undefined,
                nextStep: newNextStep || undefined,
              }}
              onApplyCreateForm={handleApplyAiToForm}
              onCreateDirectly={handleCreateDirectlyFromAi}
              onClose={() => setShowAiArchitect(false)}
            />
          )}

          {(attachedStages.length > 0 ||
            attachedTasks.length > 0 ||
            attachedRisks.length > 0 ||
            attachedBlockers.length > 0) && (
            <div className="rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)]/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--wf-ink)]">
              <span>
                К созданию прикреплено от Gemini: этапов — {attachedStages.length}, задач —{' '}
                {attachedTasks.length}, рисков — {attachedRisks.length}, блокеров —{' '}
                {attachedBlockers.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setAttachedStages([]);
                  setAttachedTasks([]);
                  setAttachedRisks([]);
                  setAttachedBlockers([]);
                }}
                className="text-xs font-semibold text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
              >
                Очистить
              </button>
            </div>
          )}

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Название проекта"
                required
                className="sm:col-span-2 h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-sm text-[var(--wf-ink)]"
              />
              <select
                aria-label="Категория портфеля"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as PortfolioCategory)}
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)]"
              >
                <option value="strategic">Стратегический</option>
                <option value="operating">Действующий</option>
                <option value="pilot">Пилот</option>
                <option value="personal">Личное</option>
              </select>
              <select
                aria-label="Статус проекта"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as ProjectStatus)}
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)]"
              >
                <option value="active">Активен</option>
                <option value="pilot">Пилот</option>
                <option value="waiting">Ожидание</option>
                <option value="later">На потом</option>
                <option value="completed">Завершён</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={newPurpose}
                onChange={(e) => setNewPurpose(e.target.value)}
                placeholder="Зачем проект (суть и цель)…"
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs sm:text-sm text-[var(--wf-ink)]"
              />
              <input
                type="text"
                value={newOutcome}
                onChange={(e) => setNewOutcome(e.target.value)}
                placeholder="Ожидаемый измеримый результат…"
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs sm:text-sm text-[var(--wf-ink)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newNextStep}
                onChange={(e) => setNewNextStep(e.target.value)}
                placeholder="Ближайший конкретный шаг…"
                className="sm:col-span-3 h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs sm:text-sm text-[var(--wf-ink)]"
              />
              <input
                type="number"
                min="1"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value)}
                placeholder="Приоритет"
                className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)] tabular-nums"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold cursor-pointer"
              >
                Создать проект
              </button>
              <button
                type="button"
                onClick={resetCreateForm}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex items-center gap-1.5 p-1 bg-[var(--wf-surface-muted)] rounded-xl overflow-x-auto no-scrollbar">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              filter === tab.key
                ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filter === 'later' ? (
        <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">Идеи и контексты «На потом»</h2>
            <button
              type="button"
              onClick={onOpenStreamLater}
              className="text-xs font-semibold text-[var(--wf-accent-text)] hover:underline cursor-pointer"
            >
              Открыть в «Потоке»
            </button>
          </div>
          {laterItems.length > 0 ? (
            <ul className="divide-y divide-[var(--wf-surface-muted)]">
              {laterItems.map((item) => (
                <li key={item.id} className="py-2.5 text-sm text-[var(--wf-ink)]">
                  {item.rawText}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--wf-muted)]">
              Новые идеи не превращаются в проекты автоматически — они складываются сюда через «Поток».
            </p>
          )}
        </section>
      ) : filteredProjects.length === 0 ? (
        <div className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-6 text-center space-y-2">
          <p className="text-sm font-medium text-[var(--wf-ink)]">
            В статусе «{FILTER_TABS.find((t) => t.key === filter)?.label}» проектов сейчас нет.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="text-xs font-semibold text-[var(--wf-accent-text)] hover:underline cursor-pointer"
          >
            Показать весь портфель
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {CATEGORY_SECTIONS.map((section) => {
            const items = filteredProjects.filter((p) => p.portfolioCategory === section.key);
            if (items.length === 0) return null;

            return (
              <section key={section.key} className="space-y-3">
                <h2 className="text-xs font-semibold text-[var(--wf-muted)]">{section.title}</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {items.map((project) => {
                    const openTasksCount = countOpenTasks(project.id);
                    return (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => onSelectProject(project)}
                        className="text-left bg-[var(--wf-surface)] border border-[var(--wf-border)] hover:border-[var(--wf-accent)] rounded-2xl p-4 sm:p-5 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs text-[var(--wf-muted)]">
                            <span className="font-medium text-[var(--wf-accent-text)]">
                              {STATUS_LABELS[project.status]}
                              {project.portfolioCategory === 'strategic'
                                ? ` · Приоритет №${project.priority}`
                                : ''}
                            </span>
                            <span className="tabular-nums">{openTasksCount} активных дел</span>
                          </div>

                          <h3 className="text-base sm:text-lg font-bold text-[var(--wf-ink)]">
                            {project.name}
                          </h3>
                          <p className="text-xs sm:text-sm text-[var(--wf-muted)] line-clamp-2">
                            {project.purpose}
                          </p>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-[var(--wf-surface-muted)]">
                          {project.blockers.length > 0 && (
                            <p className="text-xs text-[var(--wf-warn-text)] flex items-start gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span className="line-clamp-2">{project.blockers[0]}</span>
                            </p>
                          )}
                          <div className="flex items-center justify-between gap-2 text-xs text-[var(--wf-ink)]">
                            <span className="font-medium truncate">
                              Следующий шаг: {project.nextStep}
                            </span>
                            <ArrowRight className="w-4 h-4 text-[var(--wf-muted)] shrink-0" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Editable Partners & People Directory right inside Projects */}
      {filter === 'all' && (
        <div className="pt-2 border-t border-[var(--wf-border)]">
          <PeoplePartnersDirectory
            partners={partners}
            people={people}
            projects={projects}
            onAddPartner={onAddPartner}
            onUpdatePartner={onUpdatePartner}
            onDeletePartner={onDeletePartner}
            onAddPerson={onAddPerson}
            onUpdatePerson={onUpdatePerson}
            onDeletePerson={onDeletePerson}
            onRequestConfirm={onRequestConfirm}
          />
        </div>
      )}
    </div>
  );
};
