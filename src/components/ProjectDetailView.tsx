import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Edit3,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Decision,
  Partner,
  Person,
  PortfolioCategory,
  Project,
  ProjectStage,
  ProjectStatus,
  Task,
  VerificationStatus,
} from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';
import { PARTNER_KIND_LABELS } from './PeoplePartnersDirectory';
import { ProjectAiApplySelection, ProjectAiPanel } from './ProjectAiPanel';
import {
  ProjectAiCurrentProjectSnapshot,
  ProjectAiProposal,
} from '../lib/projectAiRules';

import { getVerificationLabel } from '../lib/smartPortfolioPlanner';

interface ProjectDetailViewProps {
  project: Project;
  allProjects?: Project[];
  stages: ProjectStage[];
  tasks: Task[];
  partners: Partner[];
  people: Person[];
  decisions: Decision[];
  onBack: () => void;
  onSelectTask: (task: Task) => void;
  onUpdateProjectFields: (
    projectId: string,
    patch: Partial<
      Pick<
        Project,
        | 'name'
        | 'portfolioCategory'
        | 'status'
        | 'priority'
        | 'purpose'
        | 'expectedOutcome'
        | 'currentState'
        | 'nearestResult'
        | 'nextStep'
        | 'criticalPath'
        | 'blockers'
        | 'risks'
        | 'economicsSummary'
        | 'modelOptions'
        | 'corporateEntities'
        | 'partnerIds'
      >
    >
  ) => void;
  onDeleteProject: (projectId: string) => void;
  onAddStage: (projectId: string, title: string) => void;
  onUpdateStage: (
    stageId: string,
    patch: Partial<
      Pick<
        ProjectStage,
        | 'code'
        | 'title'
        | 'description'
        | 'status'
        | 'ownerName'
        | 'expectedArtifact'
        | 'isCriticalPath'
        | 'verificationStatus'
        | 'verifiedResult'
      >
    >
  ) => void;
  onDeleteStage: (stageId: string) => void;
  onToggleProjectPartner: (projectId: string, partnerId: string) => void;
  onAddPartnerToProject: (projectId: string, partner: Omit<Partner, 'id'>) => void;
  onUpdatePartner: (partnerId: string, patch: Partial<Omit<Partner, 'id'>>) => void;
  onAddPerson: (name: string, role: string) => Person;
  onUpdatePerson: (personId: string, patch: Partial<Pick<Person, 'name' | 'role'>>) => void;
  onAddDecision: (projectId: string, title: string, rationale: string) => void;
  onUpdateDecision: (
    decisionId: string,
    patch: Partial<Pick<Decision, 'title' | 'rationale' | 'verificationStatus'>>
  ) => void;
  onDeleteDecision: (decisionId: string) => void;
  onTogglePilotHypothesis: (projectId: string, hypothesisId: string) => void;
  onSetPilotDecision: (
    projectId: string,
    decision: 'scale' | 'change_model' | 'continue' | 'stop'
  ) => void;
  onAddProjectTask: (projectId: string, title: string) => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}

type DetailTab = 'summary' | 'steps' | 'people' | 'money' | 'risks';
type DirectionFilter = 'all' | 'critical' | 'blocked' | 'uncertain';

const VERIFICATION_TEXT: Record<VerificationStatus, string> = {
  confirmed: 'Подтверждено',
  agreement: 'Договорённость',
  hypothesis: 'Рабочая гипотеза',
  needs_update: 'Требует актуализации',
  missing: 'Данных пока нет',
};

const PILOT_DECISION_LABELS: Record<'scale' | 'change_model' | 'continue' | 'stop', string> = {
  scale: 'Масштабировать',
  change_model: 'Изменить модель',
  continue: 'Продолжить тест',
  stop: 'Остановить',
};

const STAGE_STATUS_LABELS: Record<ProjectStage['status'], string> = {
  pending: 'В плане',
  in_progress: 'В работе',
  done: 'Готово',
  blocked: 'Заблокирован',
};

export const ProjectDetailView: React.FC<ProjectDetailViewProps> = ({
  project,
  allProjects,
  stages,
  tasks,
  partners,
  people,
  decisions,
  onBack,
  onSelectTask,
  onUpdateProjectFields,
  onDeleteProject,
  onAddStage,
  onUpdateStage,
  onDeleteStage,
  onToggleProjectPartner,
  onAddPartnerToProject,
  onUpdatePartner,
  onAddPerson,
  onUpdatePerson,
  onAddDecision,
  onUpdateDecision,
  onDeleteDecision,
  onTogglePilotHypothesis,
  onSetPilotDecision,
  onAddProjectTask,
  onRequestConfirm,
}) => {
  const [tab, setTab] = useState<DetailTab>('summary');
  const [isEditing, setIsEditing] = useState(false);
  const [showAiPanel, setShowAiPanel] = useState(false);

  // Header project editor
  const [draftName, setDraftName] = useState(project.name);
  const [draftCategory, setDraftCategory] = useState<PortfolioCategory>(project.portfolioCategory);
  const [draftStatus, setDraftStatus] = useState<ProjectStatus>(project.status);
  const [draftPriority, setDraftPriority] = useState(String(project.priority));
  const [draftPurpose, setDraftPurpose] = useState(project.purpose);
  const [draftOutcome, setDraftOutcome] = useState(project.expectedOutcome);
  const [draftCurrentState, setDraftCurrentState] = useState(project.currentState);
  const [draftNearestResult, setDraftNearestResult] = useState(project.nearestResult);
  const [draftNextStep, setDraftNextStep] = useState(project.nextStep);

  // Blockers
  const [newBlocker, setNewBlocker] = useState('');
  const [editingBlockerIdx, setEditingBlockerIdx] = useState<number | null>(null);
  const [editingBlockerText, setEditingBlockerText] = useState('');

  // Stages & tasks
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');
  const [newStageTitle, setNewStageTitle] = useState('');
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [draftStageTitle, setDraftStageTitle] = useState('');
  const [draftStageStatus, setDraftStageStatus] = useState<ProjectStage['status']>('pending');
  const [draftStageResult, setDraftStageResult] = useState('');
  const [draftStageOwnerName, setDraftStageOwnerName] = useState('');
  const [draftStageArtifact, setDraftStageArtifact] = useState('');
  const [draftStageVerif, setDraftStageVerif] = useState<VerificationStatus>('needs_update');
  const [newTaskTitle, setNewTaskTitle] = useState('');

  // Partners & people inside project
  const [showAddPartner, setShowAddPartner] = useState(false);
  const [editingPartnerId, setEditingPartnerId] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState('');
  const [partnerKind, setPartnerKind] = useState<Partner['kind']>('bank');
  const [partnerSummary, setPartnerSummary] = useState('');
  const [partnerConstraints, setPartnerConstraints] = useState('');
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [personName, setPersonName] = useState('');
  const [personRole, setPersonRole] = useState('');

  // Economics rows
  const [showAddEcon, setShowAddEcon] = useState(false);
  const [editingEconIdx, setEditingEconIdx] = useState<number | null>(null);
  const [econLabel, setEconLabel] = useState('');
  const [econValue, setEconValue] = useState('');
  const [econVerif, setEconVerif] = useState<VerificationStatus>('confirmed');

  // Risks & decisions
  const [newRiskTitle, setNewRiskTitle] = useState('');
  const [newRiskLevel, setNewRiskLevel] = useState<Project['risks'][number]['level']>('medium');
  const [editingRiskId, setEditingRiskId] = useState<string | null>(null);
  const [draftRiskTitle, setDraftRiskTitle] = useState('');
  const [draftRiskLevel, setDraftRiskLevel] = useState<Project['risks'][number]['level']>('medium');

  const [decisionTitle, setDecisionTitle] = useState('');
  const [decisionRationale, setDecisionRationale] = useState('');
  const [editingDecisionId, setEditingDecisionId] = useState<string | null>(null);
  const [draftDecisionTitle, setDraftDecisionTitle] = useState('');
  const [draftDecisionRationale, setDraftDecisionRationale] = useState('');

  const projectStages = stages
    .filter((s) => s.projectId === project.id)
    .sort((a, b) => a.order - b.order);
  const projectTasks = tasks.filter((t) => t.projectId === project.id);
  const projectPartners = partners.filter(
    (p) => project.partnerIds.includes(p.id) || p.projectIds.includes(project.id)
  );
  const otherPartners = partners.filter(
    (p) => !project.partnerIds.includes(p.id) && !p.projectIds.includes(project.id)
  );
  const projectAssigneeIds = new Set(projectTasks.map((t) => t.assigneeId));
  const projectDecisions = decisions.filter((d) => d.projectId === project.id);

  const openEditor = () => {
    setDraftName(project.name);
    setDraftCategory(project.portfolioCategory);
    setDraftStatus(project.status);
    setDraftPriority(String(project.priority));
    setDraftPurpose(project.purpose);
    setDraftOutcome(project.expectedOutcome);
    setDraftCurrentState(project.currentState);
    setDraftNearestResult(project.nearestResult);
    setDraftNextStep(project.nextStep);
    setIsEditing(true);
  };

  const currentProjectSnapshot = useMemo<ProjectAiCurrentProjectSnapshot>(
    () => ({
      id: project.id,
      name: project.name,
      portfolioCategory: project.portfolioCategory,
      status: project.status,
      priority: project.priority,
      purpose: project.purpose,
      expectedOutcome: project.expectedOutcome,
      currentState: project.currentState,
      nearestResult: project.nearestResult,
      nextStep: project.nextStep,
      blockers: project.blockers,
      risks: project.risks.map((r) => ({ title: r.title, level: r.level })),
      stages: projectStages.map((s) => ({
        title: s.title,
        status: s.status,
        verifiedResult: s.verifiedResult,
      })),
      openTasks: projectTasks
        .filter((t) => t.status !== 'done' && t.status !== 'closed')
        .map((t) => ({
          title: t.title,
          status: t.status,
          nextStep: t.nextStep,
        })),
      decisions: projectDecisions.map((d) => ({
        title: d.title,
        rationale: d.rationale,
      })),
    }),
    [project, projectStages, projectTasks, projectDecisions]
  );

  const portfolioContext = useMemo(
    () =>
      (allProjects ?? [])
        .filter((p) => p.id !== project.id)
        .map((p) => ({
          id: p.id,
          name: p.name,
          portfolioCategory: p.portfolioCategory,
          status: p.status,
          priority: p.priority,
        })),
    [allProjects, project.id]
  );

  const handleApplyAiSelection = (selection: ProjectAiApplySelection) => {
    const p = selection.proposal;
    const patch: Parameters<typeof onUpdateProjectFields>[1] = {};
    const keySet = new Set(selection.selectedDiffKeys);

    if (keySet.has('name') && p.name) patch.name = p.name;
    if (keySet.has('portfolioCategory')) patch.portfolioCategory = p.portfolioCategory;
    if (keySet.has('status')) patch.status = p.status;
    if (keySet.has('priority')) patch.priority = p.priority;
    if (keySet.has('purpose') && p.purpose) patch.purpose = p.purpose;
    if (keySet.has('expectedOutcome') && p.expectedOutcome) patch.expectedOutcome = p.expectedOutcome;
    if (keySet.has('currentState') && p.currentState) patch.currentState = p.currentState;
    if (keySet.has('nearestResult')) patch.nearestResult = p.nearestResult;
    if (keySet.has('nextStep') && p.nextStep) patch.nextStep = p.nextStep;

    if (selection.selectedBlockers.length > 0) {
      const existingSet = new Set(project.blockers.map((b) => b.trim().toLowerCase()));
      const additions = selection.selectedBlockers.filter(
        (b) => !existingSet.has(b.trim().toLowerCase())
      );
      if (additions.length > 0) {
        patch.blockers = [...project.blockers, ...additions];
      }
    }

    if (selection.selectedRisks.length > 0) {
      const existingRiskSet = new Set(project.risks.map((r) => r.title.trim().toLowerCase()));
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const todayLabel = `${dd}.${mm}.${now.getFullYear()}`;
      const newRiskItems = selection.selectedRisks
        .filter((r) => !existingRiskSet.has(r.title.trim().toLowerCase()))
        .map((r, idx) => ({
          id: `risk-ai-${Date.now()}-${idx}`,
          title: r.title,
          level: r.level,
          observedDate: todayLabel,
          verificationStatus: 'hypothesis' as const,
        }));
      if (newRiskItems.length > 0) {
        patch.risks = [...newRiskItems, ...project.risks];
      }
    }

    if (Object.keys(patch).length > 0) {
      onUpdateProjectFields(project.id, patch);
    }

    selection.selectedStages.forEach((stageTitle) => {
      onAddStage(project.id, stageTitle);
    });

    selection.selectedTasks.forEach((taskTitle) => {
      onAddProjectTask(project.id, taskTitle);
    });

    setShowAiPanel(false);
  };

  const handleCopyProposalToEditor = (proposal: ProjectAiProposal) => {
    setDraftName(proposal.name || project.name);
    setDraftCategory(proposal.portfolioCategory);
    setDraftStatus(proposal.status);
    setDraftPriority(String(proposal.priority));
    setDraftPurpose(proposal.purpose || project.purpose);
    setDraftOutcome(proposal.expectedOutcome || project.expectedOutcome);
    setDraftCurrentState(proposal.currentState || project.currentState);
    setDraftNearestResult(proposal.nearestResult);
    setDraftNextStep(proposal.nextStep || project.nextStep);
    setShowAiPanel(false);
    setIsEditing(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const prio = Number(draftPriority);
    onUpdateProjectFields(project.id, {
      name: draftName.trim() || project.name,
      portfolioCategory: draftCategory,
      status: draftStatus,
      priority: Number.isFinite(prio) && prio > 0 ? prio : project.priority,
      purpose: draftPurpose.trim() || project.purpose,
      expectedOutcome: draftOutcome.trim() || project.expectedOutcome,
      currentState: draftCurrentState.trim() || project.currentState,
      nearestResult: draftNearestResult.trim(),
      nextStep: draftNextStep.trim() || project.nextStep,
    });
    setIsEditing(false);
  };

  const handleAddBlocker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlocker.trim()) return;
    onUpdateProjectFields(project.id, {
      blockers: [...project.blockers, newBlocker.trim()],
    });
    setNewBlocker('');
  };

  const handleSaveBlockerEdit = (idx: number) => {
    if (!editingBlockerText.trim()) return;
    const next = project.blockers.map((b, i) => (i === idx ? editingBlockerText.trim() : b));
    onUpdateProjectFields(project.id, { blockers: next });
    setEditingBlockerIdx(null);
  };

  const handleDeleteBlocker = (idx: number) => {
    onUpdateProjectFields(project.id, {
      blockers: project.blockers.filter((_, i) => i !== idx),
    });
  };

  const handleAddStageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStageTitle.trim()) return;
    onAddStage(project.id, newStageTitle.trim());
    setNewStageTitle('');
  };

  const handleSaveStageEdit = (e: React.FormEvent, stageId: string) => {
    e.preventDefault();
    if (!draftStageTitle.trim()) return;
    onUpdateStage(stageId, {
      title: draftStageTitle.trim(),
      status: draftStageStatus,
      verifiedResult: draftStageResult.trim() || undefined,
      ownerName: draftStageOwnerName.trim() || undefined,
      expectedArtifact: draftStageArtifact.trim() || undefined,
      verificationStatus: draftStageVerif,
    });
    setEditingStageId(null);
  };

  const handleSelectInfraPayModel = (optionId: string) => {
    if (!project.modelOptions) return;
    const chosen = project.modelOptions.find((o) => o.id === optionId);
    if (!chosen) return;
    const updatedOptions = project.modelOptions.map((o) => ({
      ...o,
      status: (o.id === optionId ? 'selected' : 'candidate') as 'candidate' | 'selected' | 'rejected',
      verificationStatus: (o.id === optionId ? 'agreement' : o.verificationStatus) as VerificationStatus,
    }));
    onUpdateProjectFields(project.id, {
      modelOptions: updatedOptions,
      nextStep: `Запустить детальную проверку модели: ${chosen.title} (${chosen.partnersLabel})`,
    });
    onAddDecision(
      project.id,
      `Зафиксирована целевая модель InfraPay: ${chosen.title}`,
      `Партнёры: ${chosen.partnersLabel}. Ограничения: ${chosen.constraints}`
    );
  };

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddProjectTask(project.id, newTaskTitle.trim());
    setNewTaskTitle('');
  };

  const resetPartnerForm = () => {
    setShowAddPartner(false);
    setEditingPartnerId(null);
    setPartnerName('');
    setPartnerKind('bank');
    setPartnerSummary('');
    setPartnerConstraints('');
  };

  const handleSavePartner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerName.trim()) return;
    if (editingPartnerId) {
      onUpdatePartner(editingPartnerId, {
        name: partnerName.trim(),
        kind: partnerKind,
        summary: partnerSummary.trim(),
        constraints: partnerConstraints.trim() || undefined,
      });
    } else {
      onAddPartnerToProject(project.id, {
        name: partnerName.trim(),
        kind: partnerKind,
        summary: partnerSummary.trim(),
        constraints: partnerConstraints.trim() || undefined,
        projectIds: [project.id],
        verificationStatus: 'confirmed',
      });
    }
    resetPartnerForm();
  };

  const resetPersonForm = () => {
    setShowAddPerson(false);
    setEditingPersonId(null);
    setPersonName('');
    setPersonRole('');
  };

  const handleSavePerson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim()) return;
    if (editingPersonId) {
      onUpdatePerson(editingPersonId, {
        name: personName.trim(),
        role: personRole.trim() || 'Участник',
      });
    } else {
      onAddPerson(personName.trim(), personRole.trim() || 'Участник');
    }
    resetPersonForm();
  };

  const handleSaveEconomics = (e: React.FormEvent) => {
    e.preventDefault();
    if (!econLabel.trim() || !econValue.trim()) return;
    const row = {
      label: econLabel.trim(),
      value: econValue.trim(),
      verificationStatus: econVerif,
    };
    const nextRows =
      editingEconIdx !== null
        ? project.economicsSummary.map((r, i) => (i === editingEconIdx ? row : r))
        : [...project.economicsSummary, row];
    onUpdateProjectFields(project.id, { economicsSummary: nextRows });
    setShowAddEcon(false);
    setEditingEconIdx(null);
    setEconLabel('');
    setEconValue('');
  };

  const handleAddRiskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRiskTitle.trim()) return;
    const created = {
      id: `risk-${Date.now()}`,
      title: newRiskTitle.trim(),
      level: newRiskLevel,
      observedDate: '05.12.2026',
      verificationStatus: 'confirmed' as const,
    };
    onUpdateProjectFields(project.id, { risks: [created, ...project.risks] });
    setNewRiskTitle('');
  };

  const handleSaveRiskEdit = (riskId: string) => {
    if (!draftRiskTitle.trim()) return;
    const nextRisks = project.risks.map((r) =>
      r.id === riskId ? { ...r, title: draftRiskTitle.trim(), level: draftRiskLevel } : r
    );
    onUpdateProjectFields(project.id, { risks: nextRisks });
    setEditingRiskId(null);
  };

  const handleAddDecisionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTitle.trim()) return;
    onAddDecision(
      project.id,
      decisionTitle.trim(),
      decisionRationale.trim() || 'Зафиксировано в карточке проекта'
    );
    setDecisionTitle('');
    setDecisionRationale('');
  };

  const handleSaveDecisionEdit = (decisionId: string) => {
    if (!draftDecisionTitle.trim()) return;
    onUpdateDecision(decisionId, {
      title: draftDecisionTitle.trim(),
      rationale: draftDecisionRationale.trim(),
    });
    setEditingDecisionId(null);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 py-2 -ml-2 rounded-xl text-sm font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-surface)] flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>К проектам</span>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAiPanel((v) => !v)}
            aria-expanded={showAiPanel}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              showAiPanel
                ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]'
                : 'border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-accent-text)] hover:border-[var(--wf-accent)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{showAiPanel ? 'Скрыть Gemini' : 'Обсудить с Gemini'}</span>
          </button>
          <button
            type="button"
            onClick={() => (isEditing ? setIsEditing(false) : openEditor())}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isEditing ? 'Отмена' : 'Редактировать проект'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onRequestConfirm({
                title: `Удалить проект «${project.name}»?`,
                description:
                  'Проект и его этапы будут удалены. Связанные задачи, встречи и финансовые записи останутся без привязки к проекту.',
                details: [
                  `Этапов: ${projectStages.length}`,
                  `Связанных задач: ${projectTasks.length}`,
                  `Решений: ${projectDecisions.length}`,
                ],
                confirmLabel: 'Удалить проект',
                tone: 'danger',
                onConfirm: () => {
                  onDeleteProject(project.id);
                  onBack();
                },
              })
            }
            aria-label={`Удалить проект «${project.name}»`}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-muted)] hover:bg-[var(--wf-danger-bg)] hover:text-[var(--wf-danger-text)] flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Удалить</span>
          </button>
        </div>
      </div>

      {/* Header Card */}
      <div className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--wf-muted)]">
          <span className="font-semibold text-[var(--wf-accent-text)]">
            {VERIFICATION_TEXT[project.verificationStatus]}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {project.code ? `Проект ${project.code} · ` : ''}Приоритет №{project.priority}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{projectStages.length} направлений</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {projectTasks.filter((t) => t.status !== 'done' && t.status !== 'closed').length} открытых дел
          </span>
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-[var(--wf-ink)]">{project.name}</h1>

        {isEditing ? (
          <form onSubmit={handleSaveEdit} className="space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Название</label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  required
                  className="w-full h-10 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Приоритет</label>
                <input
                  type="number"
                  min="1"
                  value={draftPriority}
                  onChange={(e) => setDraftPriority(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Категория</label>
                <select
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value as PortfolioCategory)}
                  className="w-full h-10 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 text-xs"
                >
                  <option value="strategic">Стратегический</option>
                  <option value="operating">Действующее направление</option>
                  <option value="pilot">Пилот</option>
                  <option value="personal">Личное</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Статус</label>
                <select
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as ProjectStatus)}
                  className="w-full h-10 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 text-xs"
                >
                  <option value="active">Активен</option>
                  <option value="waiting">На паузе / ожидание</option>
                  <option value="pilot">Пилот</option>
                  <option value="completed">Завершён</option>
                  <option value="later">На потом</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Цель / суть</label>
              <textarea
                rows={2}
                value={draftPurpose}
                onChange={(e) => setDraftPurpose(e.target.value)}
                className="w-full rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Ожидаемый результат</label>
              <textarea
                rows={2}
                value={draftOutcome}
                onChange={(e) => setDraftOutcome(e.target.value)}
                className="w-full rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Текущее состояние</label>
              <textarea
                rows={2}
                value={draftCurrentState}
                onChange={(e) => setDraftCurrentState(e.target.value)}
                className="w-full rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Ближайший результат</label>
                <input
                  type="text"
                  value={draftNearestResult}
                  onChange={(e) => setDraftNearestResult(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Ближайший шаг</label>
                <input
                  type="text"
                  value={draftNextStep}
                  onChange={(e) => setDraftNextStep(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold cursor-pointer"
            >
              Сохранить изменения
            </button>
          </form>
        ) : (
          <div className="space-y-2.5 text-sm text-[var(--wf-muted)]">
            <p className="text-[var(--wf-ink)]">{project.purpose}</p>
            <div className="bg-[var(--wf-bg)] rounded-xl p-3.5 text-xs sm:text-sm space-y-1.5">
              <p>
                <strong className="text-[var(--wf-ink)]">Ожидаемый результат:</strong> {project.expectedOutcome}
              </p>
              <p>
                <strong className="text-[var(--wf-ink)]">Следующий шаг:</strong> {project.nextStep}
              </p>
            </div>
          </div>
        )}
      </div>

      {showAiPanel && (
        <section
          aria-label="Обсуждение проекта с Gemini"
          className="bg-[var(--wf-surface)] border border-[var(--wf-accent)]/45 rounded-2xl p-4 sm:p-5"
        >
          <ProjectAiPanel
            mode="edit"
            portfolioContext={portfolioContext}
            currentProject={currentProjectSnapshot}
            onApplyEditSelection={handleApplyAiSelection}
            onCopyToManualEditor={handleCopyProposalToEditor}
            onClose={() => setShowAiPanel(false)}
          />
        </section>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-[var(--wf-surface-muted)] rounded-xl overflow-x-auto no-scrollbar">
        {[
          { key: 'summary', label: 'Суть' },
          { key: 'steps', label: `Направления (${projectStages.length}) и задачи (${projectTasks.length})` },
          { key: 'people', label: `Люди и партнёры (${projectPartners.length})` },
          { key: 'money', label: 'Экономика' },
          { key: 'risks', label: 'Риски и решения' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as DetailTab)}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === item.key ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs' : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'summary' && (
        <div className="space-y-4">
          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">Текущее состояние и блокеры</h2>
            <p className="text-sm text-[var(--wf-ink)] opacity-90">{project.currentState}</p>
            {project.criticalPath && (
              <div className="bg-[var(--wf-bg)] border border-[var(--wf-border)] rounded-xl px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-[var(--wf-accent-text)]">Критический путь: </span>
                <span className="text-[var(--wf-ink)]">{project.criticalPath}</span>
              </div>
            )}

            {project.blockers.length > 0 && (
              <div className="space-y-2 pt-1">
                {project.blockers.map((b, i) => (
                  <div
                    key={i}
                    className="text-xs text-[var(--wf-warn-text)] bg-[var(--wf-warn-bg)] border border-[var(--wf-warn-border)] rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                  >
                    {editingBlockerIdx === i ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={editingBlockerText}
                          onChange={(e) => setEditingBlockerText(e.target.value)}
                          className="flex-1 h-8 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveBlockerEdit(i)}
                          className="w-7 h-7 rounded-lg bg-[var(--wf-accent)] text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingBlockerIdx(null)}
                          className="w-7 h-7 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start gap-2 min-w-0">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--wf-warn-text)]" />
                          <span>{b}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBlockerIdx(i);
                              setEditingBlockerText(b);
                            }}
                            aria-label="Редактировать блокер"
                            className="w-7 h-7 rounded-lg hover:bg-black/5 flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBlocker(i)}
                            aria-label="Удалить блокер"
                            className="w-7 h-7 rounded-lg hover:bg-black/5 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddBlocker} className="flex gap-2 pt-1">
              <input
                type="text"
                value={newBlocker}
                onChange={(e) => setNewBlocker(e.target.value)}
                placeholder="Добавить текущий блокер или ограничение…"
                className="flex-1 h-9 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)]"
              />
              <button
                type="submit"
                className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Блокер</span>
              </button>
            </form>
          </section>

          {project.modelOptions && project.modelOptions.length > 0 && (
            <section
              aria-label="Сравнение 4 моделей InfraPay"
              className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                  Сравнительная матрица моделей ({project.modelOptions.length} варианта)
                </h2>
                <span className="text-xs text-[var(--wf-muted)]">
                  Криптовалюта исключена из основной модели
                </span>
              </div>
              <div className="divide-y divide-[var(--wf-border)] border border-[var(--wf-border)] rounded-xl overflow-hidden">
                {project.modelOptions.map((opt) => {
                  const isSelected = opt.status === 'selected';
                  return (
                    <div
                      key={opt.id}
                      className={`p-3.5 space-y-1.5 ${
                        isSelected ? 'bg-[var(--wf-accent-soft)]/35' : 'bg-[var(--wf-bg)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-[var(--wf-ink)]">{opt.title}</span>
                          <span className="ml-2 text-[11px] text-[var(--wf-muted)]">
                            · {opt.jurisdiction} · {getVerificationLabel(opt.verificationStatus)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectInfraPayModel(opt.id)}
                          className={`min-h-[32px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--wf-nav-active-bg)] border-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)]'
                              : 'bg-[var(--wf-surface)] border-[var(--wf-border)] text-[var(--wf-ink)] hover:border-[var(--wf-accent)]'
                          }`}
                        >
                          {isSelected ? 'Выбрана целевой' : 'Зафиксировать как целевую'}
                        </button>
                      </div>
                      <p className="text-xs text-[var(--wf-ink)] opacity-90">{opt.architecture}</p>
                      <p className="text-[11px] text-[var(--wf-accent-text)] font-medium">
                        Партнёры: {opt.partnersLabel}
                      </p>
                      <p className="text-[11px] text-[var(--wf-warn-text)]">
                        Ограничения: {opt.constraints}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {project.corporateEntities && project.corporateEntities.length > 0 && (
            <section
              aria-label="Юридические лица и риск-контуры ВЭД"
              className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                  Контуры и юридические лица ({project.corporateEntities.length})
                </h2>
                <span className="text-xs text-[var(--wf-muted)]">
                  Разделение рискового контура «Инвест» и целевых контуров КР
                </span>
              </div>
              <div className="divide-y divide-[var(--wf-border)] border border-[var(--wf-border)] rounded-xl overflow-hidden bg-[var(--wf-bg)]">
                {project.corporateEntities.map((ent) => (
                  <div key={ent.id} className="px-3.5 py-2.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <strong className="text-[var(--wf-ink)]">{ent.name}</strong>
                        <span className="text-[var(--wf-muted)]">{ent.contour}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        {ent.riskTag && (
                          <span className="font-semibold text-[var(--wf-danger-text)] tabular-nums">
                            {ent.riskTag}
                          </span>
                        )}
                        <span className="text-[var(--wf-muted)]">
                          {getVerificationLabel(ent.verificationStatus)}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--wf-muted)]">{ent.statusLabel}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {project.pilotConfig && (
            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">Контроль пилота карт</h2>
                <span className="text-xs text-[var(--wf-accent-text)] font-medium">
                  {project.pilotConfig.startLabel} · {project.pilotConfig.durationLabel} · {project.pilotConfig.checkpointLabel}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[var(--wf-bg)] rounded-xl p-3.5">
                <div>
                  <span className="text-[var(--wf-muted)] block">Команда</span>
                  <strong className="text-[var(--wf-ink)]">{project.pilotConfig.teamMembers.join(', ')}</strong>
                </div>
                <div>
                  <span className="text-[var(--wf-muted)] block">Линейка карт</span>
                  <strong className="text-[var(--wf-ink)]">{project.pilotConfig.products.join(', ')}</strong>
                </div>
                <div>
                  <span className="text-[var(--wf-muted)] block">Бюджет пилота</span>
                  <strong className="text-[var(--wf-ink)] tabular-nums">
                    до {project.pilotConfig.budgetLimitRub.toLocaleString('ru-RU')} ₽
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--wf-muted)] block">Ориентир объёма</span>
                  <strong className="text-[var(--wf-ink)] tabular-nums">60 карт (гипотеза)</strong>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--wf-muted)]">Проверяемые гипотезы</p>
                {project.pilotConfig.hypotheses.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onTogglePilotHypothesis(project.id, h.id)}
                    className="w-full text-left p-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] flex items-start gap-2.5 cursor-pointer"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        h.status === 'confirmed' ? 'text-[var(--wf-accent-text)]' : 'text-[var(--wf-muted)] opacity-40'
                      }`}
                    />
                    <div>
                      <p className="text-xs sm:text-sm font-medium text-[var(--wf-ink)]">{h.label}</p>
                      <p className="text-xs text-[var(--wf-muted)] mt-0.5">{h.note}</p>
                    </div>
                  </button>
                ))}
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--wf-surface-muted)]">
                <p className="text-xs font-semibold text-[var(--wf-muted)]">Решение по итогам пилота</p>
                <div className="flex flex-wrap gap-2">
                  {(['scale', 'change_model', 'continue', 'stop'] as const).map((verdict) => (
                    <button
                      key={verdict}
                      type="button"
                      onClick={() => onSetPilotDecision(project.id, verdict)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                        project.pilotConfig?.decision === verdict
                          ? 'bg-[var(--wf-nav-active-bg)] border-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)]'
                          : 'bg-[var(--wf-surface)] border-[var(--wf-border)] text-[var(--wf-ink)] hover:bg-[var(--wf-bg)]'
                      }`}
                    >
                      {PILOT_DECISION_LABELS[verdict]}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {project.publicConstraints && project.publicConstraints.length > 0 && (
            <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-2">
              <h2 className="text-xs font-semibold text-[var(--wf-muted)] flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Правила позиционирования (конфиденциальность)</span>
              </h2>
              <ul className="space-y-1.5 text-xs text-[var(--wf-ink)] opacity-90 list-disc pl-4">
                {project.publicConstraints.map((rule, i) => (
                  <li key={i}>{rule}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {tab === 'steps' && (() => {
        const filteredStages = projectStages.filter((st) => {
          if (directionFilter === 'critical') return Boolean(st.isCriticalPath);
          if (directionFilter === 'blocked') {
            return st.status === 'blocked' || st.verificationStatus === 'needs_update';
          }
          if (directionFilter === 'uncertain') {
            const noOwner = !st.ownerName || st.ownerName.toLowerCase().includes('уточн') || st.ownerName.toLowerCase().includes('не назначен');
            return (
              noOwner ||
              st.verificationStatus === 'hypothesis' ||
              st.verificationStatus === 'missing'
            );
          }
          return true;
        });

        const matchingStageIds = new Set(filteredStages.map((s) => s.id));
        const filteredTasks =
          directionFilter === 'all'
            ? projectTasks
            : projectTasks.filter((t) => (t.stageId ? matchingStageIds.has(t.stageId) : false));

        return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `Все (${projectStages.length})` },
                {
                  key: 'critical',
                  label: `Критический путь (${projectStages.filter((s) => s.isCriticalPath).length})`,
                },
                {
                  key: 'blocked',
                  label: `Блокеры / к актуализации (${
                    projectStages.filter((s) => s.status === 'blocked' || s.verificationStatus === 'needs_update').length
                  })`,
                },
                { key: 'uncertain', label: 'Гипотезы / нет владельца' },
              ] as { key: DirectionFilter; label: string }[]
            ).map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => setDirectionFilter(btn.key)}
                className={`min-h-[32px] px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  directionFilter === btn.key
                    ? 'bg-[var(--wf-nav-active-bg)] border-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)]'
                    : 'bg-[var(--wf-surface)] border-[var(--wf-border)] text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">Направления и этапы</h2>

            <form onSubmit={handleAddStageSubmit} className="flex gap-2">
              <input
                type="text"
                value={newStageTitle}
                onChange={(e) => setNewStageTitle(e.target.value)}
                placeholder="Добавить направление или этап проекта…"
                className="flex-1 h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm"
              />
              <button
                type="submit"
                className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Добавить</span>
              </button>
            </form>

            {filteredStages.length > 0 ? (
              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {filteredStages.map((st) => {
                  const ownerUnclear =
                    !st.ownerName ||
                    st.ownerName.toLowerCase().includes('уточн') ||
                    st.ownerName.toLowerCase().includes('не назначен');
                  return (
                  <div key={st.id} className="py-3">
                    {editingStageId === st.id ? (
                      <form onSubmit={(e) => handleSaveStageEdit(e, st.id)} className="space-y-2 bg-[var(--wf-bg)] p-3 rounded-xl">
                        <input
                          type="text"
                          value={draftStageTitle}
                          onChange={(e) => setDraftStageTitle(e.target.value)}
                          required
                          className="w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={draftStageStatus}
                            onChange={(e) => setDraftStageStatus(e.target.value as ProjectStage['status'])}
                            className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                          >
                            {Object.entries(STAGE_STATUS_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={draftStageOwnerName}
                            onChange={(e) => setDraftStageOwnerName(e.target.value)}
                            placeholder="Ответственный (имя)"
                            className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                          />
                          <select
                            value={draftStageVerif}
                            onChange={(e) => setDraftStageVerif(e.target.value as VerificationStatus)}
                            className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                          >
                            {Object.entries(VERIFICATION_TEXT).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={draftStageArtifact}
                            onChange={(e) => setDraftStageArtifact(e.target.value)}
                            placeholder="Ожидаемый артефакт приёмки"
                            className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                          />
                          <input
                            type="text"
                            value={draftStageResult}
                            onChange={(e) => setDraftStageResult(e.target.value)}
                            placeholder="Подтверждённый факт результата (если есть)"
                            className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button type="submit" className="min-h-[34px] px-3 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer">
                            Сохранить
                          </button>
                          <button type="button" onClick={() => setEditingStageId(null)} className="min-h-[34px] px-3 rounded-lg border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer">
                            Отмена
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              st.status === 'done'
                                ? 'text-[var(--wf-accent-text)]'
                                : st.status === 'blocked'
                                  ? 'text-[var(--wf-danger-text)]'
                                  : 'text-[var(--wf-muted)] opacity-40'
                            }`}
                          />
                          <div className="space-y-1 min-w-0">
                            <p className="text-sm font-medium text-[var(--wf-ink)]">
                              {st.code && (
                                <span className="font-mono text-xs font-semibold text-[var(--wf-accent-text)] mr-2 tabular-nums">
                                  {st.code}
                                </span>
                              )}
                              {st.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--wf-muted)]">
                              <span>{STAGE_STATUS_LABELS[st.status]}</span>
                              {st.isCriticalPath && (
                                <span className="font-semibold text-[var(--wf-accent-text)]">
                                  · Критический путь
                                </span>
                              )}
                              <span className={ownerUnclear ? 'text-[var(--wf-warn-text)] font-medium' : ''}>
                                · Ответственный: {st.ownerName || 'Не назначен'}
                              </span>
                              {st.verificationStatus && (
                                <span>· {getVerificationLabel(st.verificationStatus)}</span>
                              )}
                            </div>
                            {st.description && (
                              <p className="text-xs text-[var(--wf-muted)]">{st.description}</p>
                            )}
                            {st.expectedArtifact && (
                              <p className="text-[11px] text-[var(--wf-ink)] opacity-85">
                                Артефакт: {st.expectedArtifact}
                              </p>
                            )}
                            {st.dependsOnCodes && st.dependsOnCodes.length > 0 && (
                              <p className="text-[11px] text-[var(--wf-muted)] font-mono">
                                Зависит от: {st.dependsOnCodes.join(', ')}
                              </p>
                            )}
                            {st.verifiedResult && (
                              <p className="text-xs text-[var(--wf-accent-text)]">{st.verifiedResult}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStageId(st.id);
                              setDraftStageTitle(st.title);
                              setDraftStageStatus(st.status);
                              setDraftStageResult(st.verifiedResult ?? '');
                              setDraftStageOwnerName(st.ownerName ?? '');
                              setDraftStageArtifact(st.expectedArtifact ?? '');
                              setDraftStageVerif(st.verificationStatus ?? 'needs_update');
                            }}
                            aria-label={`Редактировать этап «${st.title}»`}
                            className="w-7 h-7 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm({
                                title: `Удалить направление «${st.title}»?`,
                                description: 'Направление будет удалено из карточки проекта.',
                                confirmLabel: 'Удалить',
                                tone: 'danger',
                                onConfirm: () => onDeleteStage(st.id),
                              })
                            }
                            aria-label={`Удалить этап «${st.title}»`}
                            className="w-7 h-7 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-danger-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-4 text-center space-y-1.5">
                <p className="text-sm text-[var(--wf-muted)]">По текущему фильтру направлений нет.</p>
                {directionFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setDirectionFilter('all')}
                    className="text-xs font-semibold text-[var(--wf-accent-text)] hover:underline cursor-pointer"
                  >
                    Сбросить фильтр
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">
              Задачи проекта ({filteredTasks.length})
            </h2>
            <form onSubmit={handleAddTaskSubmit} className="flex gap-2">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Добавить задачу в этот проект…"
                className="flex-1 h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm"
              />
              <button
                type="submit"
                className="min-h-[40px] px-3.5 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Добавить</span>
              </button>
            </form>

            {filteredTasks.length > 0 ? (
              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {filteredTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTask(t)}
                    className="w-full py-3 text-left hover:bg-[var(--wf-bg)] cursor-pointer flex items-start justify-between gap-2 px-1 rounded-lg"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className={`text-sm ${t.status === 'done' ? 'line-through text-[var(--wf-muted)]' : 'text-[var(--wf-ink)] font-medium'}`}>
                        {t.externalId && (
                          <span className="font-mono text-xs font-semibold text-[var(--wf-accent-text)] mr-2 tabular-nums">
                            {t.externalId}
                          </span>
                        )}
                        {t.title}
                      </p>
                      <p className="text-[11px] text-[var(--wf-muted)] flex flex-wrap items-center gap-x-2">
                        {t.directionCode && <span className="font-mono">{t.directionCode}</span>}
                        <span>{getVerificationLabel(t.verificationStatus)}</span>
                        {t.updatedAtLabel && <span>· {t.updatedAtLabel}</span>}
                        {t.originalDeadline && (
                          <span className="text-[var(--wf-warn-text)] tabular-nums">
                            · Срок: {t.originalDeadline}
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="text-xs text-[var(--wf-muted)] shrink-0">
                      {t.status === 'done'
                        ? 'Готово'
                        : t.status === 'delegated'
                          ? 'Поручено'
                          : t.status === 'waiting'
                            ? 'Ожидание'
                            : 'В работе'}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--wf-muted)]">Задач по выбранному фильтру пока нет.</p>
            )}
          </section>
        </div>
        );
      })()}

      {tab === 'people' && (
        <div className="space-y-4">
          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">Партнёры и банки проекта</h2>
                <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                  Привяжите существующих партнёров или добавьте нового
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetPartnerForm();
                  setShowAddPartner(true);
                }}
                className="min-h-[36px] px-3 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить партнёра</span>
              </button>
            </div>

            {(showAddPartner || editingPartnerId) && (
              <form onSubmit={handleSavePartner} className="p-3.5 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-accent)]/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--wf-ink)]">
                    {editingPartnerId ? 'Редактировать партнёра' : 'Новый партнёр для проекта'}
                  </span>
                  <button type="button" onClick={resetPartnerForm} className="text-[var(--wf-muted)] cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={partnerName}
                    onChange={(e) => setPartnerName(e.target.value)}
                    placeholder="Название партнёра / банка"
                    required
                    className="h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  />
                  <select
                    value={partnerKind}
                    onChange={(e) => setPartnerKind(e.target.value as Partner['kind'])}
                    className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  >
                    {Object.entries(PARTNER_KIND_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={partnerSummary}
                  onChange={(e) => setPartnerSummary(e.target.value)}
                  placeholder="Условия и роль в проекте…"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                />
                <input
                  type="text"
                  value={partnerConstraints}
                  onChange={(e) => setPartnerConstraints(e.target.value)}
                  placeholder="Ограничения (опционально)"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                />
                <button type="submit" className="min-h-[36px] px-4 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer">
                  {editingPartnerId ? 'Сохранить' : 'Добавить в проект'}
                </button>
              </form>
            )}

            {projectPartners.length > 0 ? (
              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {projectPartners.map((partner) => (
                  <div key={partner.id} className="py-3 flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm">
                        <strong className="text-[var(--wf-ink)]">{partner.name}</strong>
                        <span className="text-xs text-[var(--wf-accent-text)]">
                          {PARTNER_KIND_LABELS[partner.kind]}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--wf-muted)]">{partner.summary}</p>
                      {partner.constraints && (
                        <p className="text-[11px] text-[var(--wf-warn-text)]">{partner.constraints}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddPartner(false);
                          setEditingPartnerId(partner.id);
                          setPartnerName(partner.name);
                          setPartnerKind(partner.kind);
                          setPartnerSummary(partner.summary);
                          setPartnerConstraints(partner.constraints ?? '');
                        }}
                        aria-label={`Редактировать партнёра «${partner.name}»`}
                        className="w-8 h-8 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleProjectPartner(project.id, partner.id)}
                        className="min-h-[32px] px-2.5 rounded-lg border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
                      >
                        Отвязать
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--wf-muted)]">Партнёры к проекту пока не привязаны.</p>
            )}

            {otherPartners.length > 0 && (
              <div className="pt-2 border-t border-[var(--wf-surface-muted)] space-y-1.5">
                <p className="text-xs font-medium text-[var(--wf-muted)]">Привязать из справочника:</p>
                <div className="flex flex-wrap gap-1.5">
                  {otherPartners.map((partner) => (
                    <button
                      key={partner.id}
                      type="button"
                      onClick={() => onToggleProjectPartner(project.id, partner.id)}
                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:border-[var(--wf-accent)] text-xs font-medium text-[var(--wf-ink)] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-[var(--wf-accent-text)]" />
                      <span>{partner.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--wf-ink)]">Люди и команда</h2>
              <button
                type="button"
                onClick={() => {
                  resetPersonForm();
                  setShowAddPerson(true);
                }}
                className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить человека</span>
              </button>
            </div>

            {(showAddPerson || editingPersonId) && (
              <form onSubmit={handleSavePerson} className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={personName}
                    onChange={(e) => setPersonName(e.target.value)}
                    placeholder="Имя участника"
                    required
                    className="h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  />
                  <input
                    type="text"
                    value={personRole}
                    onChange={(e) => setPersonRole(e.target.value)}
                    placeholder="Роль в команде"
                    className="h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                  />
                </div>
                <div className="flex gap-2">
                  <button type="submit" className="min-h-[34px] px-3.5 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer">
                    Сохранить
                  </button>
                  <button type="button" onClick={resetPersonForm} className="min-h-[34px] px-3 rounded-lg border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer">
                    Отмена
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {people.map((person) => {
                const isActiveInProj = projectAssigneeIds.has(person.id);
                return (
                  <div
                    key={person.id}
                    className="p-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--wf-ink)] truncate">
                        {person.name}
                        {isActiveInProj && (
                          <span className="ml-1.5 text-[11px] font-medium text-[var(--wf-accent-text)]">
                            · Есть задачи
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[var(--wf-muted)] truncate">{person.role}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddPerson(false);
                        setEditingPersonId(person.id);
                        setPersonName(person.name);
                        setPersonRole(person.role);
                      }}
                      aria-label={`Редактировать «${person.name}»`}
                      className="w-7 h-7 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === 'money' && (
        <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">
              Экономика проекта (отделена от личных денег)
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowAddEcon(true);
                setEditingEconIdx(null);
                setEconLabel('');
                setEconValue('');
                setEconVerif('confirmed');
              }}
              className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Показатель</span>
            </button>
          </div>

          {showAddEcon && (
            <form onSubmit={handleSaveEconomics} className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={econLabel}
                  onChange={(e) => setEconLabel(e.target.value)}
                  placeholder="Показатель (например, Бюджет)"
                  required
                  className="h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                />
                <input
                  type="text"
                  value={econValue}
                  onChange={(e) => setEconValue(e.target.value)}
                  placeholder="Значение / факт"
                  required
                  className="h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                />
                <select
                  value={econVerif}
                  onChange={(e) => setEconVerif(e.target.value as VerificationStatus)}
                  className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                >
                  {Object.entries(VERIFICATION_TEXT).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button type="submit" className="min-h-[34px] px-3.5 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer">
                  Сохранить
                </button>
                <button type="button" onClick={() => setShowAddEcon(false)} className="min-h-[34px] px-3 rounded-lg border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer">
                  Отмена
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-[var(--wf-surface-muted)]">
            {project.economicsSummary.map((row, idx) => (
              <div key={idx} className="py-3 flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[var(--wf-muted)]">{row.label}</span>
                    <span className="text-[var(--wf-accent-text)] font-medium">
                      · {VERIFICATION_TEXT[row.verificationStatus]}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[var(--wf-ink)] tabular-nums">{row.value}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddEcon(true);
                      setEditingEconIdx(idx);
                      setEconLabel(row.label);
                      setEconValue(row.value);
                      setEconVerif(row.verificationStatus);
                    }}
                    aria-label={`Редактировать показатель «${row.label}»`}
                    className="w-7 h-7 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProjectFields(project.id, {
                        economicsSummary: project.economicsSummary.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label={`Удалить показатель «${row.label}»`}
                    className="w-7 h-7 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-danger-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {project.pilotConfig?.economicNotes.map((row, idx) => (
              <div key={`p-${idx}`} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--wf-muted)]">{row.label}</span>
                  <span className="text-[var(--wf-warn-text)] font-medium">
                    {VERIFICATION_TEXT[row.verificationStatus]}
                  </span>
                </div>
                <p className="text-sm font-medium text-[var(--wf-ink)] tabular-nums">{row.value}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'risks' && (
        <div className="space-y-4">
          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">Риски</h2>

            <form onSubmit={handleAddRiskSubmit} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newRiskTitle}
                onChange={(e) => setNewRiskTitle(e.target.value)}
                placeholder="Зафиксировать риск…"
                className="flex-1 min-w-[180px] h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs sm:text-sm"
              />
              <select
                value={newRiskLevel}
                onChange={(e) => setNewRiskLevel(e.target.value as Project['risks'][number]['level'])}
                className="h-10 px-2.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)]"
              >
                <option value="low">Низкий</option>
                <option value="medium">Средний</option>
                <option value="orange">Оранжевый риск</option>
                <option value="high">Высокий риск</option>
              </select>
              <button
                type="submit"
                className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] cursor-pointer"
              >
                Добавить риск
              </button>
            </form>

            {project.risks.length > 0 ? (
              <div className="space-y-2">
                {project.risks.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-xl p-3 border text-xs sm:text-sm ${
                      r.level === 'orange' || r.level === 'high'
                        ? 'bg-[var(--wf-warn-bg)] border-[var(--wf-warn-border)] text-[var(--wf-warn-text)]'
                        : 'bg-[var(--wf-bg)] border-[var(--wf-border)] text-[var(--wf-ink)]'
                    }`}
                  >
                    {editingRiskId === r.id ? (
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={draftRiskTitle}
                          onChange={(e) => setDraftRiskTitle(e.target.value)}
                          className="flex-1 min-w-[160px] h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                        />
                        <select
                          value={draftRiskLevel}
                          onChange={(e) => setDraftRiskLevel(e.target.value as Project['risks'][number]['level'])}
                          className="h-9 px-2 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                        >
                          <option value="low">Низкий</option>
                          <option value="medium">Средний</option>
                          <option value="orange">Оранжевый</option>
                          <option value="high">Высокий</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleSaveRiskEdit(r.id)}
                          className="h-9 px-3 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                        >
                          OK
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRiskId(null)}
                          className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-muted)] text-xs cursor-pointer"
                        >
                          Отмена
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium">{r.title}</p>
                          <p className="text-xs opacity-80 mt-1">
                            {r.observedDate ? `Зафиксировано ${r.observedDate} · ` : ''}
                            {VERIFICATION_TEXT[r.verificationStatus]}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRiskId(r.id);
                              setDraftRiskTitle(r.title);
                              setDraftRiskLevel(r.level);
                            }}
                            aria-label="Редактировать риск"
                            className="w-7 h-7 rounded-lg hover:bg-black/5 flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProjectFields(project.id, {
                                risks: project.risks.filter((item) => item.id !== r.id),
                              })
                            }
                            aria-label="Удалить риск"
                            className="w-7 h-7 rounded-lg hover:bg-black/5 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--wf-muted)]">Зафиксированных рисков нет.</p>
            )}
          </section>

          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">История решений</h2>
            <form onSubmit={handleAddDecisionSubmit} className="space-y-2">
              <input
                type="text"
                value={decisionTitle}
                onChange={(e) => setDecisionTitle(e.target.value)}
                placeholder="Новое решение по проекту…"
                className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={decisionRationale}
                  onChange={(e) => setDecisionRationale(e.target.value)}
                  placeholder="Краткое обоснование (опционально)"
                  className="flex-1 h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-3.5 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold cursor-pointer"
                >
                  Записать
                </button>
              </div>
            </form>

            {projectDecisions.length > 0 ? (
              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {projectDecisions.map((d) => (
                  <div key={d.id} className="py-2.5">
                    {editingDecisionId === d.id ? (
                      <div className="space-y-2 bg-[var(--wf-bg)] p-3 rounded-xl">
                        <input
                          type="text"
                          value={draftDecisionTitle}
                          onChange={(e) => setDraftDecisionTitle(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                        />
                        <input
                          type="text"
                          value={draftDecisionRationale}
                          onChange={(e) => setDraftDecisionRationale(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveDecisionEdit(d.id)}
                            className="h-8 px-3 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                          >
                            Сохранить
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDecisionId(null)}
                            className="h-8 px-2.5 rounded-lg border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer"
                          >
                            Отмена
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-[var(--wf-ink)]">{d.title}</p>
                          <p className="text-xs text-[var(--wf-muted)] mt-0.5">{d.rationale}</p>
                          <p className="text-[11px] text-[var(--wf-muted)] opacity-75 mt-0.5 tabular-nums">{d.decidedAt}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDecisionId(d.id);
                              setDraftDecisionTitle(d.title);
                              setDraftDecisionRationale(d.rationale);
                            }}
                            aria-label={`Редактировать решение «${d.title}»`}
                            className="w-7 h-7 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm({
                                title: 'Удалить решение из истории?',
                                description: `Решение «${d.title}» будет удалено.`,
                                confirmLabel: 'Удалить',
                                tone: 'danger',
                                onConfirm: () => onDeleteDecision(d.id),
                              })
                            }
                            aria-label={`Удалить решение «${d.title}»`}
                            className="w-7 h-7 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-danger-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--wf-muted)]">Решений по проекту пока не записано.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
