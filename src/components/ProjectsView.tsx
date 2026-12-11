import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Layers, Link2, Plus, Sparkles, X } from 'lucide-react';
import {
  InboxItem,
  Partner,
  Person,
  PortfolioCategory,
  Project,
  ProjectStage,
  ProjectStatus,
  Task,
} from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';
import { PeoplePartnersDirectory } from './PeoplePartnersDirectory';
import { ProjectAiApplySelection, ProjectAiPanel } from './ProjectAiPanel';
import { ProjectAiRiskLevel } from '../lib/projectAiRules';
import {
  collectSharedResourceImpacts,
  detectPortfolioGapsAndBlockers,
  getVerificationLabel,
} from '../lib/smartPortfolioPlanner';

interface ProjectsViewProps {
  projects: Project[];
  stages?: ProjectStage[];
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
  onOpenSmartPlanner?: () => void;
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
  stages = [],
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
  onOpenSmartPlanner,
  onRequestConfirm,
}) => {
  const [filter, setFilter] = useState<ProjectStatus | 'all'>('all');
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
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

  const sharedImpacts = useMemo(
    () => collectSharedResourceImpacts({ projects, stages, tasks, partners }),
    [projects, stages, tasks, partners]
  );

  const portfolioGaps = useMemo(
    () => detectPortfolioGapsAndBlockers({ projects, stages, tasks, dependencies: [] }),
    [projects, stages, tasks]
  );

  const selectedImpact = useMemo(
    () => sharedImpacts.find((i) => i.resource.id === selectedResourceId) ?? null,
    [sharedImpacts, selectedResourceId]
  );

  const sortedProjects = useMemo(
    () => [...projects].sort((a, b) => a.priority - b.priority),
    [projects]
  );

  const filteredProjects =
    filter === 'all' ? sortedProjects : sortedProjects.filter((p) => p.status === filter);

  const countOpenTasks = (projectId: string) =>
    tasks.filter((t) => t.projectId === projectId && t.status !== 'done' && t.status !== 'closed').length;

  const criticalDirectionsCount = stages.filter((s) => s.isCriticalPath).length;
  const staleYouGileCount = tasks.filter(
    (t) => t.status !== 'done' && t.status !== 'closed' && Boolean(t.externalId) && t.verificationStatus === 'needs_update'
  ).length;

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
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--wf-ink)]">
            Единая карта проектов
          </h1>
          <p className="text-xs text-[var(--wf-muted)] mt-0.5">
            Портфель от 10.12.2026: 4 проекта, 32 направления, общие банковские контуры и контроль гипотез
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {onOpenSmartPlanner && (
            <button
              type="button"
              onClick={onOpenSmartPlanner}
              className="min-h-[42px] px-3.5 rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] hover:opacity-90 text-[var(--wf-accent-text)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Умный планировщик</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] hover:opacity-90 text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {showCreateForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showCreateForm ? 'Закрыть форму' : 'Новый проект'}</span>
          </button>
        </div>
      </div>

      {/* Portfolio KPI Strip (single-level clean hairline cells) */}
      <section
        aria-label="Сводка портфеля"
        className="grid grid-cols-2 sm:grid-cols-4 bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-[var(--wf-border)]"
      >
        <div className="px-4 py-3">
          <span className="text-[11px] font-medium text-[var(--wf-muted)] block">Проекты карты</span>
          <span className="text-lg font-bold text-[var(--wf-ink)] tabular-nums">{projects.length}</span>
          <span className="text-[11px] text-[var(--wf-muted)] ml-1.5 tabular-nums">
            · {stages.length} направл.
          </span>
        </div>
        <div className="px-4 py-3">
          <span className="text-[11px] font-medium text-[var(--wf-muted)] block">Критический путь</span>
          <span className="text-lg font-bold text-[var(--wf-accent-text)] tabular-nums">
            {criticalDirectionsCount}
          </span>
          <span className="text-[11px] text-[var(--wf-muted)] ml-1.5">направлений</span>
        </div>
        <div className="px-4 py-3">
          <span className="text-[11px] font-medium text-[var(--wf-muted)] block">Выборка YouGile 08.12</span>
          <span className="text-lg font-bold text-[var(--wf-warn-text)] tabular-nums">
            {staleYouGileCount}
          </span>
          <span className="text-[11px] text-[var(--wf-muted)] ml-1.5">к актуализации</span>
        </div>
        <div className="px-4 py-3">
          <span className="text-[11px] font-medium text-[var(--wf-muted)] block">Гипотезы и белые пятна</span>
          <span className="text-lg font-bold text-[var(--wf-ink)] tabular-nums">
            {portfolioGaps.length}
          </span>
          <span className="text-[11px] text-[var(--wf-muted)] ml-1.5">на контроле</span>
        </div>
      </section>

      {showCreateForm && (
        <section
          aria-label="Новый проект"
          className="bg-[var(--wf-surface)] border border-[var(--wf-accent)]/50 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--wf-surface-muted)]">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">Новый проект</h2>
            <div className="inline-flex items-center p-1 rounded-xl bg-[var(--wf-surface-muted)] gap-1">
              <button
                type="button"
                onClick={() => setShowAiArchitect(true)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  showAiArchitect
                    ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                <span>Через диалог с Gemini</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAiArchitect(false)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  !showAiArchitect
                    ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                Вручную
              </button>
            </div>
          </div>

          {showAiArchitect ? (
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
            />
          ) : (
            <form onSubmit={handleCreateSubmit} className="space-y-3">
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
            </form>
          )}
        </section>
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
                    const projStages = stages.filter((s) => s.projectId === project.id);
                    const critCount = projStages.filter((s) => s.isCriticalPath).length;
                    return (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => onSelectProject(project)}
                        className="text-left bg-[var(--wf-surface)] border border-[var(--wf-border)] hover:border-[var(--wf-accent)] rounded-2xl p-4 sm:p-5 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs text-[var(--wf-muted)]">
                            <span className="font-semibold text-[var(--wf-accent-text)] tabular-nums">
                              {project.code ? `${project.code} · ` : ''}
                              {STATUS_LABELS[project.status]} · №{project.priority}
                            </span>
                            <span className="tabular-nums">
                              {openTasksCount} дел
                              {projStages.length > 0 ? ` · ${projStages.length} напр.` : ''}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="text-base sm:text-lg font-bold text-[var(--wf-ink)]">
                              {project.name}
                            </h3>
                            <span
                              className={`text-[11px] font-medium shrink-0 ${
                                project.verificationStatus === 'confirmed'
                                  ? 'text-[var(--wf-accent-text)]'
                                  : project.verificationStatus === 'needs_update' ||
                                      project.verificationStatus === 'hypothesis'
                                    ? 'text-[var(--wf-warn-text)]'
                                    : 'text-[var(--wf-muted)]'
                              }`}
                            >
                              {getVerificationLabel(project.verificationStatus)}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[var(--wf-muted)] line-clamp-2">
                            {project.purpose}
                          </p>
                          {critCount > 0 && (
                            <p className="text-[11px] text-[var(--wf-muted)] flex items-center gap-1 tabular-nums">
                              <Layers className="w-3 h-3 text-[var(--wf-accent-text)] shrink-0" />
                              <span>На критическом пути направлений: {critCount}</span>
                            </p>
                          )}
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

      {/* Cross-Project Shared Resources Matrix (Zero Duplication) */}
      {filter === 'all' && sharedImpacts.some((i) => i.projects.length > 0) && (
        <section
          aria-label="Общие ресурсы и перекрёстные зависимости"
          className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-[var(--wf-accent-text)]" />
                <span>Общие ресурсы и сквозные зависимости (без дублирования)</span>
              </h2>
              <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                Нажмите на банк или контур, чтобы увидеть все связанные проекты, направления и открытые задачи
              </p>
            </div>
            {selectedImpact && (
              <button
                type="button"
                onClick={() => setSelectedResourceId(null)}
                className="text-xs font-medium text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
              >
                Свернуть
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {sharedImpacts.map((impact) => {
              const isSelected = selectedResourceId === impact.resource.id;
              return (
                <button
                  key={impact.resource.id}
                  type="button"
                  onClick={() =>
                    setSelectedResourceId(isSelected ? null : impact.resource.id)
                  }
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)]/35'
                      : 'border-[var(--wf-border)] bg-[var(--wf-bg)] hover:border-[var(--wf-accent)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--wf-ink)] truncate">
                      {impact.resource.label}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--wf-accent-text)] tabular-nums shrink-0">
                      {impact.projects.length} пр. · {impact.openTaskCount} дел
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--wf-muted)] mt-1 truncate">
                    {impact.projects.map((p) => `${p.code || ''} ${p.name}`).join(' · ') || 'Нет привязок'}
                  </p>
                </button>
              );
            })}
          </div>

          {selectedImpact && (
            <div className="pt-3 border-t border-[var(--wf-border)] space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-xs font-bold text-[var(--wf-ink)]">
                  {selectedImpact.resource.label}
                </h3>
                {selectedImpact.blockerCount > 0 && (
                  <span className="text-[11px] font-semibold text-[var(--wf-warn-text)] tabular-nums">
                    Ожиданий / просрочек по контуру: {selectedImpact.blockerCount}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--wf-muted)]">{selectedImpact.resource.summary}</p>
              {selectedImpact.resource.constraints && (
                <p className="text-[11px] text-[var(--wf-warn-text)]">
                  Ограничение: {selectedImpact.resource.constraints}
                </p>
              )}

              {selectedImpact.stages.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-[var(--wf-muted)]">
                    Связанные направления ({selectedImpact.stages.length})
                  </p>
                  <div className="divide-y divide-[var(--wf-surface-muted)] border border-[var(--wf-border)] rounded-xl overflow-hidden bg-[var(--wf-bg)]">
                    {selectedImpact.stages.map((st) => {
                      const proj = projects.find((p) => p.id === st.projectId);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => proj && onSelectProject(proj)}
                          className="w-full px-3 py-2 text-left hover:bg-[var(--wf-surface)] flex items-center justify-between gap-2 cursor-pointer text-xs"
                        >
                          <span className="truncate text-[var(--wf-ink)]">
                            <span className="font-mono font-semibold text-[var(--wf-accent-text)] mr-2 tabular-nums">
                              {st.code || '—'}
                            </span>
                            {st.title}
                          </span>
                          <span className="text-[11px] text-[var(--wf-muted)] shrink-0">
                            {proj?.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedImpact.tasks.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-[var(--wf-muted)]">
                    Активные задачи по ресурсу ({selectedImpact.tasks.length})
                  </p>
                  <div className="divide-y divide-[var(--wf-surface-muted)] border border-[var(--wf-border)] rounded-xl overflow-hidden bg-[var(--wf-bg)]">
                    {selectedImpact.tasks.slice(0, 6).map((t) => {
                      const proj = projects.find((p) => p.id === t.projectId);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => proj && onSelectProject(proj)}
                          className="w-full px-3 py-2 text-left hover:bg-[var(--wf-surface)] flex items-center justify-between gap-2 cursor-pointer text-xs"
                        >
                          <span className="truncate text-[var(--wf-ink)]">
                            {t.externalId && (
                              <span className="font-mono font-semibold text-[var(--wf-muted)] mr-2 tabular-nums">
                                {t.externalId}
                              </span>
                            )}
                            {t.title}
                          </span>
                          <span className="text-[11px] text-[var(--wf-muted)] shrink-0">
                            {t.waitingOn ? `Ждём: ${t.waitingOn}` : proj?.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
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
