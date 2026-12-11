import {
  Commitment,
  Dependency,
  Meeting,
  Partner,
  Person,
  Project,
  ProjectStage,
  Task,
  VerificationStatus,
} from '../types/weekflow.js';

export interface SharedResourceDefinition {
  id: string;
  label: string;
  category: 'bank' | 'contour';
  summary: string;
  constraints?: string;
}

export const SHARED_RESOURCE_CATALOG: SharedResourceDefinition[] = [
  {
    id: 'res-esb',
    label: 'ESB (Евразийский сберегательный банк)',
    category: 'bank',
    summary: 'Ключевой банковский партнёр КР для AlfaBroker (конвертация, API QBI-10), InfraPay (Модель 1) и карт ESB Visa Gold / комбо.',
    constraints: 'Доля 25% чистой прибыли по конвертации — в статусе гипотезы до подписания договора.',
  },
  {
    id: 'res-tkb',
    label: 'ТКБ (расчётный контур и QR / СБП)',
    category: 'bank',
    summary: 'Расчётное взаимодействие и QR/СБП для AlfaBroker и InfraPay (Модель 1); тестовые QR через ТКБ и Т-Банк подтверждены.',
    constraints: 'Ориентир комиссии 1% требует финального закрепления в договоре (WEE-2, BAN-5).',
  },
  {
    id: 'res-reserve-banks',
    label: 'Резервные банки (ББР, Альфа, Казани, БайТушум и др.)',
    category: 'bank',
    summary: 'Страховочный банковский пул: ББР, Альфа-Банк, Банк Казани, БайТушум, Берекет, БКБ, Капитал + банки для ВЭД и InfraPay.',
    constraints: 'AsiaPay исключён из текущего контура; ВТБ требует разбора ДБО по Инвест.',
  },
  {
    id: 'res-compliance',
    label: 'Комплаенс и KYC / AML (Алина)',
    category: 'contour',
    summary: 'Регламенты KYC/AML, ограничения до KYC, классификация рисков, контроль происхождения средств и риск-контуры ВЭД (7.99).',
  },
  {
    id: 'res-dev',
    label: 'Разработка, ПО и интеграции',
    category: 'contour',
    summary: 'Сайт alfabroker.kg, ЛК lk.alfabroker.kg, Vaultody тестнет (WEE-8), API ESB, ТКБ QR/СБП и прототип InfraPay / «Аккула».',
  },
  {
    id: 'res-accounting',
    label: 'Бухгалтерия, налоги и сверка (Наргиза / Денис)',
    category: 'contour',
    summary: 'Бухгалтерский учёт конверсий RUB/KGS/USDT, сверка ТКБ/ESB, расчётная схема ВЭД и юнит-экономика пилота карт.',
  },
  {
    id: 'res-marketing',
    label: 'Маркетинг, лиды и каналы привлечения',
    category: 'contour',
    summary: 'Каналы привлечения AlfaBroker (VIP, обменные партнёры, мигранты, селлеры Invest) и лидогенерация карт в лимите 15 000 ₽.',
  },
];

export interface SharedResourceImpact {
  resource: SharedResourceDefinition;
  projects: Project[];
  stages: ProjectStage[];
  tasks: Task[];
  partners: Partner[];
  openTaskCount: number;
  blockerCount: number;
}

export interface PriorityScoreBreakdown {
  total: number;
  projectWeight: number;
  criticalPathBonus: number;
  overdueBonus: number;
  blockerUnlockBonus: number;
  uncertaintyPenaltyFlag: number;
  reasons: string[];
}

export interface RankedTaskItem {
  task: Task;
  project: Project | null;
  stage: ProjectStage | null;
  assigneeName: string;
  score: PriorityScoreBreakdown;
  isOverdue: boolean;
  isNeedsFreshnessCheck: boolean;
}

export interface PortfolioGapItem {
  id: string;
  kind: 'blocker' | 'missing_owner' | 'stale_sample' | 'hypothesis' | 'missing_artifact' | 'risk';
  severity: 'high' | 'medium';
  projectId: string | null;
  projectName: string;
  codeLabel: string;
  title: string;
  detail: string;
  suggestedAction: string;
  linkedTaskId?: string;
  linkedStageId?: string;
}

export interface WeeklySmartPlanResult {
  generatedAtLabel: string;
  mandatoryResults: {
    id: string;
    projectCode: string;
    projectName: string;
    directionCode: string;
    title: string;
    taskId?: string;
    score: number;
  }[];
  sergeyActions: RankedTaskItem[];
  delegatedByPerson: {
    personId: string;
    personName: string;
    personRole: string;
    tasks: RankedTaskItem[];
  }[];
  expectedCounterpartyReplies: {
    id: string;
    waitingOn: string;
    expectedArtifact: string;
    projectName: string;
    requestedAt: string;
    taskId?: string;
    isOverdue: boolean;
  }[];
  syncPointsAndClarifications: {
    id: string;
    kind: 'meeting' | 'clarification' | 'stale_yougile';
    title: string;
    context: string;
    taskId?: string;
  }[];
}

export function getVerificationLabel(status: VerificationStatus | undefined): string {
  switch (status) {
    case 'confirmed':
      return 'Факт';
    case 'agreement':
      return 'Договорённость';
    case 'hypothesis':
      return 'Гипотеза';
    case 'needs_update':
      return 'К актуализации';
    case 'missing':
    default:
      return 'Нет данных';
  }
}

export function collectSharedResourceImpacts(params: {
  projects: Project[];
  stages: ProjectStage[];
  tasks: Task[];
  partners: Partner[];
}): SharedResourceImpact[] {
  const { projects, stages, tasks, partners } = params;
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  return SHARED_RESOURCE_CATALOG.map((resource) => {
    const linkedStages = stages.filter((s) => s.sharedResourceIds?.includes(resource.id));
    const linkedTasks = tasks.filter(
      (t) =>
        t.sharedResourceIds?.includes(resource.id) ||
        (t.stageId ? linkedStages.some((s) => s.id === t.stageId) : false)
    );
    const projectIdSet = new Set<string>();
    projects.forEach((p) => {
      if (p.sharedResourceIds?.includes(resource.id)) projectIdSet.add(p.id);
    });
    linkedStages.forEach((s) => projectIdSet.add(s.projectId));
    linkedTasks.forEach((t) => {
      if (t.projectId) projectIdSet.add(t.projectId);
    });

    const linkedProjects = Array.from(projectIdSet)
      .map((id) => projectMap.get(id))
      .filter((p): p is Project => Boolean(p))
      .sort((a, b) => a.priority - b.priority);

    const linkedPartners = partners.filter((partner) => {
      const lowerName = partner.name.toLowerCase();
      if (resource.id === 'res-esb') return lowerName.includes('esb');
      if (resource.id === 'res-tkb') return lowerName.includes('ткб');
      if (resource.id === 'res-reserve-banks') {
        return (
          partner.kind === 'bank' &&
          !lowerName.includes('esb') &&
          !lowerName.includes('ткб')
        );
      }
      return false;
    });

    const openTasks = linkedTasks.filter((t) => t.status !== 'done' && t.status !== 'closed');
    const blockedCount =
      linkedStages.filter((s) => s.status === 'blocked').length +
      openTasks.filter((t) => t.status === 'waiting' || (t.originalDeadline && t.originalDeadline <= '2026-12-08')).length;

    return {
      resource,
      projects: linkedProjects,
      stages: linkedStages,
      tasks: openTasks,
      partners: linkedPartners,
      openTaskCount: openTasks.length,
      blockerCount: blockedCount,
    };
  });
}

export function scoreTaskPriority(params: {
  task: Task;
  project: Project | null;
  stage: ProjectStage | null;
  referenceIsoDate?: string;
}): {
  score: PriorityScoreBreakdown;
  isOverdue: boolean;
  isNeedsFreshnessCheck: boolean;
} {
  const { task, project, stage, referenceIsoDate = '2026-12-10' } = params;
  const reasons: string[] = [];

  // 1. Project rank (01 AlfaBroker = 40, 02 InfraPay = 30, 03 ВЭД = 22, 04 Карты = 14)
  let projectWeight = 10;
  if (project) {
    if (project.priority === 1) {
      projectWeight = 40;
      reasons.push('Приоритет №1 (AlfaBroker)');
    } else if (project.priority === 2) {
      projectWeight = 30;
      reasons.push('Приоритет №2 (InfraPay)');
    } else if (project.priority === 3) {
      projectWeight = 22;
      reasons.push('Приоритет №3 (ВЭД)');
    } else if (project.priority === 4) {
      projectWeight = 14;
      reasons.push('Приоритет №4 (Карты B2C)');
    }
  }

  // 2. Critical path / stage blocker bonus
  let criticalPathBonus = 0;
  if (stage?.isCriticalPath) {
    criticalPathBonus += 24;
    reasons.push(`Критический путь (${stage.code || stage.title})`);
  }
  if (stage?.status === 'blocked') {
    criticalPathBonus += 12;
    reasons.push('Направление заблокировано');
  }
  if (task.isMainResult || task.isFocus) {
    criticalPathBonus += 10;
    reasons.push(task.isMainResult ? 'Главный результат' : 'Фокус недели');
  }

  // 3. Overdue / Dec 8 sample escalation
  let overdueBonus = 0;
  const isOverdue = Boolean(task.originalDeadline && task.originalDeadline < referenceIsoDate);
  if (isOverdue) {
    overdueBonus += 25;
    reasons.push(`Просрочен срок (${task.originalDeadline})`);
  }
  const isNeedsFreshnessCheck =
    task.verificationStatus === 'needs_update' ||
    Boolean(task.updatedAtLabel && task.updatedAtLabel.includes('08.12'));
  if (isNeedsFreshnessCheck) {
    overdueBonus += 8;
    reasons.push('Статус от 08.12 к актуализации');
  }

  // 4. Shared resource / cross-project unlock bonus
  let blockerUnlockBonus = 0;
  const resCount = task.sharedResourceIds?.length ?? stage?.sharedResourceIds?.length ?? 0;
  if (resCount > 0) {
    blockerUnlockBonus += Math.min(18, resCount * 9);
    reasons.push('Разблокирует общий ресурс/банк');
  }
  if (task.dependencies.length > 0 || task.waitingOn) {
    blockerUnlockBonus += 6;
  }

  // 5. Clarification / epistemic uncertainty boost for immediate resolution
  let uncertaintyPenaltyFlag = 0;
  if (task.isClarificationTask || task.verificationStatus === 'hypothesis' || task.verificationStatus === 'missing') {
    uncertaintyPenaltyFlag += 10;
    reasons.push(task.isClarificationTask ? 'Авто-задача уточнения' : 'Неподтверждённые вводные');
  }
  if (task.isNonUrgent) {
    uncertaintyPenaltyFlag -= 8;
  }

  const total = Math.max(
    1,
    projectWeight + criticalPathBonus + overdueBonus + blockerUnlockBonus + uncertaintyPenaltyFlag
  );

  return {
    score: {
      total,
      projectWeight,
      criticalPathBonus,
      overdueBonus,
      blockerUnlockBonus,
      uncertaintyPenaltyFlag,
      reasons,
    },
    isOverdue,
    isNeedsFreshnessCheck,
  };
}

export function rankPortfolioTasks(params: {
  tasks: Task[];
  projects: Project[];
  stages: ProjectStage[];
  people: Person[];
  referenceIsoDate?: string;
}): RankedTaskItem[] {
  const { tasks, projects, stages, people, referenceIsoDate = '2026-12-10' } = params;
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const stageMap = new Map(stages.map((s) => [s.id, s]));
  const personMap = new Map(people.map((p) => [p.id, p]));

  return tasks
    .filter((t) => t.status !== 'done' && t.status !== 'closed' && !t.isPersonal)
    .map((task) => {
      const project = task.projectId ? projectMap.get(task.projectId) ?? null : null;
      const stage = task.stageId ? stageMap.get(task.stageId) ?? null : null;
      const person = personMap.get(task.assigneeId);
      const { score, isOverdue, isNeedsFreshnessCheck } = scoreTaskPriority({
        task,
        project,
        stage,
        referenceIsoDate,
      });

      return {
        task,
        project,
        stage,
        assigneeName: person?.name ?? 'Не назначен',
        score,
        isOverdue,
        isNeedsFreshnessCheck,
      };
    })
    .sort((a, b) => b.score.total - a.score.total);
}

export function detectPortfolioGapsAndBlockers(params: {
  projects: Project[];
  stages: ProjectStage[];
  tasks: Task[];
  dependencies: Dependency[];
  referenceIsoDate?: string;
}): PortfolioGapItem[] {
  const { projects, stages, tasks, dependencies, referenceIsoDate = '2026-12-10' } = params;
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const gaps: PortfolioGapItem[] = [];

  // 1. Blocked stages & critical risks on projects
  projects.forEach((p) => {
    p.risks.forEach((risk) => {
      if (risk.level === 'high' || risk.level === 'orange') {
        gaps.push({
          id: `gap-risk-${risk.id}`,
          kind: 'risk',
          severity: 'high',
          projectId: p.id,
          projectName: p.name,
          codeLabel: p.code ? `${p.code}` : 'Риск',
          title: risk.title,
          detail: risk.observedDate ? `Зафиксировано: ${risk.observedDate}` : 'Критический риск контура',
          suggestedAction: 'Сформировать решение по изоляции или разблокировке',
        });
      }
    });

    p.economicsSummary
      .filter((e) => e.verificationStatus === 'hypothesis' || e.verificationStatus === 'needs_update')
      .forEach((econ, idx) => {
        gaps.push({
          id: `gap-econ-${p.id}-${idx}`,
          kind: 'hypothesis',
          severity: 'medium',
          projectId: p.id,
          projectName: p.name,
          codeLabel: p.code ? `${p.code} · Гипотеза` : 'Гипотеза',
          title: `${econ.label}: ${econ.value}`,
          detail: 'Параметр не подтверждён финальным договором или расчётом',
          suggestedAction: 'Подтвердить документально или пересчитать модель',
        });
      });
  });

  // 2. Stages missing assigned owner or blocked
  stages.forEach((st) => {
    const project = projectMap.get(st.projectId);
    const projectName = project?.name ?? 'Проект';
    if (st.status === 'blocked') {
      gaps.push({
        id: `gap-stage-blk-${st.id}`,
        kind: 'blocker',
        severity: 'high',
        projectId: st.projectId,
        projectName,
        codeLabel: st.code || 'Этап',
        title: `Заблокировано направление: ${st.title}`,
        detail: st.expectedArtifact ? `Ожидаемый артефакт: ${st.expectedArtifact}` : 'Требуется снятие блокера',
        suggestedAction: 'Разобрать на ближайшем созвоне и сменить статус',
        linkedStageId: st.id,
      });
    }
    if (!st.ownerName || st.ownerName.toLowerCase().includes('уточн') || st.ownerName.toLowerCase().includes('не назначен')) {
      gaps.push({
        id: `gap-stage-owner-${st.id}`,
        kind: 'missing_owner',
        severity: st.isCriticalPath ? 'high' : 'medium',
        projectId: st.projectId,
        projectName,
        codeLabel: st.code || 'Владелец?',
        title: `Нет подтверждённого ответственного: ${st.title}`,
        detail: st.isCriticalPath ? 'Направление входит в критический путь' : 'Назначение подлежит уточнению',
        suggestedAction: 'Назначить владельца и дату контрольной точки',
        linkedStageId: st.id,
      });
    }
  });

  // 3. Overdue / stale Dec 8 / unassigned tasks
  tasks
    .filter((t) => t.status !== 'done' && t.status !== 'closed')
    .forEach((t) => {
      const project = t.projectId ? projectMap.get(t.projectId) : undefined;
      const projectName = project?.name ?? 'Без проекта';
      if (t.originalDeadline && t.originalDeadline < referenceIsoDate) {
        gaps.push({
          id: `gap-task-due-${t.id}`,
          kind: 'stale_sample',
          severity: 'high',
          projectId: t.projectId,
          projectName,
          codeLabel: t.externalId || t.directionCode || 'Срок',
          title: t.title,
          detail: `Дедлайн ${t.originalDeadline} прошёл · статус от 08.12 открыт`,
          suggestedAction: 'Актуализировать факт выполнения и задать новый шаг',
          linkedTaskId: t.id,
        });
      } else if (t.verificationStatus === 'needs_update' && t.externalId) {
        gaps.push({
          id: `gap-task-stale-${t.id}`,
          kind: 'stale_sample',
          severity: 'medium',
          projectId: t.projectId,
          projectName,
          codeLabel: t.externalId,
          title: t.title,
          detail: t.updatedAtLabel || 'Выборка YouGile от 8 декабря — требует проверки актуальности',
          suggestedAction: 'Подтвердить статус в YouGile и зафиксировать ожидаемый артефакт',
          linkedTaskId: t.id,
        });
      }
      if (!t.expectedArtifact && t.isClarificationTask) {
        gaps.push({
          id: `gap-task-art-${t.id}`,
          kind: 'missing_artifact',
          severity: 'medium',
          projectId: t.projectId,
          projectName,
          codeLabel: t.directionCode || 'Уточнение',
          title: t.title,
          detail: 'Не указан артефакт приёмки результата',
          suggestedAction: 'Задать конкретный измеримый артефакт приёмки',
          linkedTaskId: t.id,
        });
      }
    });

  // 4. Waiting external dependencies
  dependencies
    .filter((d) => d.status === 'waiting')
    .forEach((dep) => {
      const project = dep.projectId ? projectMap.get(dep.projectId) : undefined;
      gaps.push({
        id: `gap-dep-${dep.id}`,
        kind: 'blocker',
        severity: 'medium',
        projectId: dep.projectId,
        projectName: project?.name ?? 'Портфель',
        codeLabel: dep.waitingOn,
        title: `Ожидание от ${dep.waitingOn}: ${dep.expectedArtifact}`,
        detail: `Запрошено: ${dep.requestedAt || 'дата не зафиксирована'}`,
        suggestedAction: 'Пингануть контрагента и зафиксировать дату ответа',
        linkedTaskId: dep.taskId,
      });
    });

  const severityOrder = { high: 0, medium: 1 };
  return gaps.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

export function buildWeeklySmartPlan(params: {
  projects: Project[];
  stages: ProjectStage[];
  tasks: Task[];
  people: Person[];
  dependencies: Dependency[];
  commitments: Commitment[];
  meetings: Meeting[];
  referenceIsoDate?: string;
}): WeeklySmartPlanResult {
  const {
    projects,
    stages,
    tasks,
    people,
    dependencies,
    meetings,
    referenceIsoDate = '2026-12-10',
  } = params;

  const ranked = rankPortfolioTasks({
    tasks,
    projects,
    stages,
    people,
    referenceIsoDate,
  });

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const personMap = new Map(people.map((p) => [p.id, p]));

  // 1. Mandatory weekly results (up to 6 top critical items across projects)
  const mandatoryResults = ranked
    .filter((item) => item.stage?.isCriticalPath || item.task.isMainResult || item.isOverdue)
    .slice(0, 6)
    .map((item) => ({
      id: `mres-${item.task.id}`,
      projectCode: item.project?.code ?? '00',
      projectName: item.project?.name ?? 'Портфель',
      directionCode: item.task.directionCode || item.stage?.code || '—',
      title: item.task.expectedArtifact || item.task.title,
      taskId: item.task.id,
      score: item.score.total,
    }));

  // 2. Sergey / owner actions
  const sergeyActions = ranked
    .filter(
      (item) =>
        item.task.assigneeId === 'person-sergey' ||
        item.task.assigneeId === 'person-owner'
    )
    .slice(0, 8);

  // 3. Delegated tasks grouped by team member
  const delegatedMap = new Map<string, { person: Person; tasks: RankedTaskItem[] }>();
  ranked.forEach((item) => {
    if (
      item.task.assigneeId === 'person-sergey' ||
      item.task.assigneeId === 'person-owner'
    ) {
      return;
    }
    const person = personMap.get(item.task.assigneeId);
    if (!person) return;
    const bucket = delegatedMap.get(person.id) ?? { person, tasks: [] };
    bucket.tasks.push(item);
    delegatedMap.set(person.id, bucket);
  });

  const delegatedByPerson = Array.from(delegatedMap.values())
    .map((entry) => ({
      personId: entry.person.id,
      personName: entry.person.name,
      personRole: entry.person.role,
      tasks: entry.tasks,
    }))
    .sort((a, b) => b.tasks.length - a.tasks.length);

  // 4. Expected counterparty replies
  const depReplies = dependencies
    .filter((d) => d.status === 'waiting')
    .map((d) => ({
      id: d.id,
      waitingOn: d.waitingOn,
      expectedArtifact: d.expectedArtifact,
      projectName: (d.projectId ? projectMap.get(d.projectId)?.name : undefined) ?? 'Портфель',
      requestedAt: d.requestedAt || 'без даты',
      taskId: d.taskId,
      isOverdue: Boolean(d.requestedAt && d.requestedAt.includes('01.12')),
    }));

  const taskReplies = ranked
    .filter((item) => item.task.status === 'waiting' && item.task.waitingOn)
    .filter((item) => !depReplies.some((d) => d.taskId === item.task.id))
    .map((item) => ({
      id: `wait-${item.task.id}`,
      waitingOn: item.task.waitingOn!,
      expectedArtifact: item.task.expectedArtifact || item.task.nextStep || item.task.title,
      projectName: item.project?.name ?? 'Портфель',
      requestedAt: item.task.originalDeadline || 'контроль недели',
      taskId: item.task.id,
      isOverdue: item.isOverdue,
    }));

  const expectedCounterpartyReplies = [...depReplies, ...taskReplies].slice(0, 8);

  // 5. Meetings & status update checkpoints
  const syncPointsAndClarifications: WeeklySmartPlanResult['syncPointsAndClarifications'] = [
    ...meetings.slice(0, 4).map((m) => ({
      id: `sync-m-${m.id}`,
      kind: 'meeting' as const,
      title: `${m.title} (${m.dateLabel} · ${m.startTime})`,
      context: m.agenda || 'Повестка требует фиксации',
    })),
    ...ranked
      .filter((item) => item.task.isClarificationTask || item.isOverdue)
      .slice(0, 6)
      .map((item) => ({
        id: `sync-c-${item.task.id}`,
        kind: (item.task.isClarificationTask ? 'clarification' : 'stale_yougile') as
          | 'clarification'
          | 'stale_yougile',
        title: `${item.task.externalId ? `[${item.task.externalId}] ` : ''}${item.task.title}`,
        context: `${item.project?.name ?? 'Портфель'} · ${item.score.reasons.slice(0, 2).join(' · ')}`,
        taskId: item.task.id,
      })),
  ];

  return {
    generatedAtLabel: 'Карта от 10.12.2026',
    mandatoryResults,
    sergeyActions,
    delegatedByPerson,
    expectedCounterpartyReplies,
    syncPointsAndClarifications,
  };
}
