import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { INITIAL_APP_STATE } from '../data/seedData';
import {
  AppState,
  Commitment,
  Decision,
  Dependency,
  Evidence,
  FinancialRecord,
  Goal,
  InboxItem,
  IntegrationSecrets,
  Meeting,
  Partner,
  Person,
  Project,
  ProjectStage,
  ResultRecord,
  SyncLog,
  Task,
} from '../types/weekflow';
import { filterUpcomingWeekMeetings, getCalendarWeekDaysForOffset, getCalendarWeekLabel } from './dateUtils';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  isValidId,
  normalizeReminderPrefs,
  stripUndefined,
  toBedrinCandidatePayload,
  toCommitmentPayload,
  toDecisionPayload,
  toDependencyPayload,
  toEvidencePayload,
  toFinancialRecordPayload,
  toGoalPayload,
  toInboxItemPayload,
  toMeetingPayload,
  toPartnerPayload,
  toPersonPayload,
  toPrivateIntegrationsPayload,
  toPrivateProfilePayload,
  toProjectPayload,
  toResultPayload,
  toStagePayload,
  toSyncLogPayload,
  toTaskPayload,
  toUserWorkspacePayload,
} from './firestoreValidation';

async function loadCollection<T>(
  uid: string,
  subcollection: string,
  mapper: (id: string, data: Record<string, unknown>) => T
): Promise<T[]> {
  const colPath = `users/${uid}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'users', uid, subcollection),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapper(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function loadWorkspaceFromFirestore(
  uid: string,
  authFallback: { name: string; email: string }
): Promise<{ exists: boolean; state: AppState | null; integrationSecrets?: IntegrationSecrets }> {
  const userPath = `users/${uid}`;
  let userSnap;
  try {
    userSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!userSnap.exists()) {
    return { exists: false, state: null };
  }

  const ws = userSnap.data() as Record<string, unknown>;
  let profileData: Record<string, unknown> | null = null;
  try {
    const profileSnap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (profileSnap.exists()) {
      profileData = profileSnap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${userPath}/private/profile`);
  }

  let integrationSecrets: IntegrationSecrets = { yougileToken: '', gcalUrl: '' };
  try {
    const integSnap = await getDoc(doc(db, 'users', uid, 'private', 'integrations'));
    if (integSnap.exists()) {
      const integData = integSnap.data() as Record<string, unknown>;
      integrationSecrets = {
        yougileToken: typeof integData.yougileToken === 'string' ? integData.yougileToken : '',
        gcalUrl: typeof integData.gcalUrl === 'string' ? integData.gcalUrl : '',
      };
    }
  } catch {
    // Non-fatal fallback to local cache if integrations doc not yet permitted/created
  }

  const [
    goals,
    projects,
    stages,
    tasks,
    people,
    partners,
    meetings,
    commitments,
    dependencies,
    financialRecords,
    results,
    inbox,
    decisions,
    evidence,
    bedrinCandidates,
    syncLogs,
  ] = await Promise.all([
    loadCollection<Goal>(uid, 'goals', (id, d) => ({
      id,
      title: String(d.title ?? ''),
      description: String(d.description ?? ''),
      horizon: String(d.horizon ?? ''),
      targetAmount: typeof d.targetAmount === 'number' ? d.targetAmount : null,
      currency: String(d.currency ?? 'RUB'),
      scope: 'private',
      focusAreas: Array.isArray(d.focusAreas) ? (d.focusAreas as string[]) : [],
      verificationStatus: (d.verificationStatus as Goal['verificationStatus']) ?? 'confirmed',
    })),
    loadCollection<Project>(uid, 'projects', (id, d) => ({
      id,
      code: typeof d.code === 'string' ? d.code : undefined,
      name: String(d.name ?? ''),
      portfolioCategory: (d.portfolioCategory as Project['portfolioCategory']) ?? 'operating',
      priority: Number(d.priority ?? 1),
      status: (d.status as Project['status']) ?? 'active',
      purpose: String(d.purpose ?? ''),
      expectedOutcome: String(d.expectedOutcome ?? ''),
      currentState: String(d.currentState ?? ''),
      nearestResult: String(d.nearestResult ?? ''),
      nextStep: String(d.nextStep ?? ''),
      criticalPath: typeof d.criticalPath === 'string' ? d.criticalPath : undefined,
      blockers: Array.isArray(d.blockers) ? (d.blockers as string[]) : [],
      partnerIds: Array.isArray(d.partnerIds) ? (d.partnerIds as string[]) : [],
      sharedResourceIds: Array.isArray(d.sharedResourceIds) ? (d.sharedResourceIds as string[]) : undefined,
      risks: Array.isArray(d.risks) ? (d.risks as Project['risks']) : [],
      economicsSummary: Array.isArray(d.economicsSummary)
        ? (d.economicsSummary as Project['economicsSummary'])
        : [],
      modelOptions: Array.isArray(d.modelOptions)
        ? (d.modelOptions as Project['modelOptions'])
        : undefined,
      corporateEntities: Array.isArray(d.corporateEntities)
        ? (d.corporateEntities as Project['corporateEntities'])
        : undefined,
      publicConstraints: Array.isArray(d.publicConstraints)
        ? (d.publicConstraints as string[])
        : undefined,
      verificationStatus: (d.verificationStatus as Project['verificationStatus']) ?? 'confirmed',
      visibilityScope: (d.visibilityScope as Project['visibilityScope']) ?? 'business',
      pilotConfig: (d.pilotConfig as Project['pilotConfig']) ?? undefined,
      source: (d.source as Project['source']) ?? 'user',
    })),
    loadCollection<ProjectStage>(uid, 'stages', (id, d) => ({
      id,
      projectId: String(d.projectId ?? ''),
      code: typeof d.code === 'string' ? d.code : undefined,
      title: String(d.title ?? ''),
      description: typeof d.description === 'string' ? d.description : undefined,
      status: (d.status as ProjectStage['status']) ?? 'pending',
      order: Number(d.order ?? 1),
      ownerName: typeof d.ownerName === 'string' ? d.ownerName : undefined,
      expectedArtifact: typeof d.expectedArtifact === 'string' ? d.expectedArtifact : undefined,
      isCriticalPath: typeof d.isCriticalPath === 'boolean' ? d.isCriticalPath : undefined,
      sharedResourceIds: Array.isArray(d.sharedResourceIds) ? (d.sharedResourceIds as string[]) : undefined,
      dependsOnCodes: Array.isArray(d.dependsOnCodes) ? (d.dependsOnCodes as string[]) : undefined,
      verificationStatus: (d.verificationStatus as ProjectStage['verificationStatus']) ?? undefined,
      verifiedResult: typeof d.verifiedResult === 'string' ? d.verifiedResult : undefined,
    })),
    loadCollection<Task>(uid, 'tasks', (id, d) => ({
      id,
      externalId: typeof d.externalId === 'string' ? d.externalId : undefined,
      directionCode: typeof d.directionCode === 'string' ? d.directionCode : undefined,
      title: String(d.title ?? ''),
      description: typeof d.description === 'string' ? d.description : undefined,
      nextStep: typeof d.nextStep === 'string' ? d.nextStep : undefined,
      status: (d.status as Task['status']) ?? 'in_progress',
      projectId: typeof d.projectId === 'string' ? d.projectId : null,
      stageId: typeof d.stageId === 'string' ? d.stageId : undefined,
      assigneeId: String(d.assigneeId ?? 'person-owner'),
      creatorId: String(d.creatorId ?? 'person-owner'),
      isFocus: Boolean(d.isFocus),
      isMainResult: Boolean(d.isMainResult),
      isPersonal: Boolean(d.isPersonal),
      isNonUrgent: Boolean(d.isNonUrgent),
      isClarificationTask: Boolean(d.isClarificationTask),
      originalDeadline: typeof d.originalDeadline === 'string' ? d.originalDeadline : undefined,
      updatedAtLabel: typeof d.updatedAtLabel === 'string' ? d.updatedAtLabel : undefined,
      plannedPeriod: (d.plannedPeriod as Task['plannedPeriod']) ?? 'this_week',
      plannedDay: typeof d.plannedDay === 'string' ? (d.plannedDay as Task['plannedDay']) : undefined,
      actualCompletedAt: typeof d.actualCompletedAt === 'string' ? d.actualCompletedAt : undefined,
      completionResult: typeof d.completionResult === 'string' ? d.completionResult : undefined,
      waitingOn: typeof d.waitingOn === 'string' ? d.waitingOn : undefined,
      delayReason: typeof d.delayReason === 'string' ? d.delayReason : undefined,
      expectedArtifact: typeof d.expectedArtifact === 'string' ? d.expectedArtifact : undefined,
      expectedEffect: typeof d.expectedEffect === 'string' ? d.expectedEffect : undefined,
      sharedResourceIds: Array.isArray(d.sharedResourceIds) ? (d.sharedResourceIds as string[]) : undefined,
      subtasks: Array.isArray(d.subtasks) ? (d.subtasks as Task['subtasks']) : [],
      dependencies: Array.isArray(d.dependencies) ? (d.dependencies as string[]) : [],
      source: (d.source as Task['source']) ?? 'user',
      verificationStatus: (d.verificationStatus as Task['verificationStatus']) ?? 'confirmed',
      history: Array.isArray(d.history) ? (d.history as Task['history']) : [],
    })),
    loadCollection<Person>(uid, 'people', (id, d) => ({
      id,
      name: String(d.name ?? ''),
      role: String(d.role ?? ''),
      phone: typeof d.phone === 'string' && d.phone ? d.phone : undefined,
      telegram: typeof d.telegram === 'string' && d.telegram ? d.telegram : undefined,
      isOwner: Boolean(d.isOwner),
      externalUserId: typeof d.externalUserId === 'string' ? d.externalUserId : undefined,
    })),
    loadCollection<Partner>(uid, 'partners', (id, d) => ({
      id,
      name: String(d.name ?? ''),
      kind: (d.kind as Partner['kind']) ?? 'counterparty',
      summary: String(d.summary ?? ''),
      projectIds: Array.isArray(d.projectIds) ? (d.projectIds as string[]) : [],
      constraints: typeof d.constraints === 'string' ? d.constraints : undefined,
      verificationStatus: (d.verificationStatus as Partner['verificationStatus']) ?? 'confirmed',
    })),
    loadCollection<Meeting>(uid, 'meetings', (id, d) => ({
      id,
      externalEventId: typeof d.externalEventId === 'string' ? d.externalEventId : undefined,
      title: String(d.title ?? ''),
      dateLabel: String(d.dateLabel ?? ''),
      dayKey: (d.dayKey as Meeting['dayKey']) ?? 'mon',
      startTime: String(d.startTime ?? '10:00'),
      durationMinutes: Number(d.durationMinutes ?? 45),
      participants: Array.isArray(d.participants) ? (d.participants as string[]) : [],
      location: typeof d.location === 'string' ? d.location : undefined,
      meetingUrl: typeof d.meetingUrl === 'string' ? d.meetingUrl : undefined,
      projectId: typeof d.projectId === 'string' ? d.projectId : null,
      agenda: String(d.agenda ?? ''),
      notes: String(d.notes ?? ''),
      decisions: Array.isArray(d.decisions) ? (d.decisions as string[]) : [],
      commitmentsDraft: Array.isArray(d.commitmentsDraft)
        ? (d.commitmentsDraft as Meeting['commitmentsDraft'])
        : [],
      source: (d.source as Meeting['source']) ?? 'user',
    })),
    loadCollection<Commitment>(uid, 'commitments', (id, d) => ({
      id,
      title: String(d.title ?? ''),
      taskId: typeof d.taskId === 'string' ? d.taskId : undefined,
      meetingId: typeof d.meetingId === 'string' ? d.meetingId : undefined,
      projectId: typeof d.projectId === 'string' ? d.projectId : null,
      ownerName: String(d.ownerName ?? ''),
      expectedResult: String(d.expectedResult ?? ''),
      dueLabel: typeof d.dueLabel === 'string' ? d.dueLabel : undefined,
      status: (d.status as Commitment['status']) ?? 'open',
      delayReason: typeof d.delayReason === 'string' ? d.delayReason : undefined,
      source: (d.source as Commitment['source']) ?? 'user',
    })),
    loadCollection<Dependency>(uid, 'dependencies', (id, d) => ({
      id,
      taskId: typeof d.taskId === 'string' ? d.taskId : undefined,
      projectId: typeof d.projectId === 'string' ? d.projectId : null,
      waitingOn: String(d.waitingOn ?? ''),
      expectedArtifact: String(d.expectedArtifact ?? ''),
      requestedAt: String(d.requestedAt ?? ''),
      status: (d.status as Dependency['status']) ?? 'waiting',
    })),
    loadCollection<FinancialRecord>(uid, 'financialRecords', (id, d) => ({
      id,
      amount: Number(d.amount ?? 0),
      currency: String(d.currency ?? 'RUB'),
      date: String(d.date ?? ''),
      category: String(d.category ?? ''),
      direction: (d.direction as FinancialRecord['direction']) ?? 'income',
      projectId: typeof d.projectId === 'string' ? d.projectId : null,
      contour: (d.contour as FinancialRecord['contour']) ?? 'personal',
      stageType: (d.stageType as FinancialRecord['stageType']) ?? 'actual',
      source: (d.source as FinancialRecord['source']) ?? 'user',
      isConfirmed: Boolean(d.isConfirmed),
      note: typeof d.note === 'string' ? d.note : undefined,
    })),
    loadCollection<ResultRecord>(uid, 'results', (id, d) => ({
      id,
      title: String(d.title ?? ''),
      periodType: (d.periodType as ResultRecord['periodType']) ?? 'day',
      projectId: typeof d.projectId === 'string' ? d.projectId : null,
      date: String(d.date ?? ''),
      evidenceNote: typeof d.evidenceNote === 'string' ? d.evidenceNote : undefined,
    })),
    loadCollection<InboxItem>(uid, 'inbox', (id, d) => ({
      id,
      rawText: String(d.rawText ?? ''),
      itemType: (d.itemType as InboxItem['itemType']) ?? 'task',
      suggestedProjectId: typeof d.suggestedProjectId === 'string' ? d.suggestedProjectId : null,
      suggestedNextStep: typeof d.suggestedNextStep === 'string' ? d.suggestedNextStep : undefined,
      suggestedPeriod:
        typeof d.suggestedPeriod === 'string'
          ? (d.suggestedPeriod as InboxItem['suggestedPeriod'])
          : undefined,
      suggestedDay:
        typeof d.suggestedDay === 'string' ? (d.suggestedDay as InboxItem['suggestedDay']) : undefined,
      isLater: Boolean(d.isLater),
      createdAt: String(d.createdAtLabel ?? '05.12.2026'),
      source: (d.source as InboxItem['source']) ?? 'user',
    })),
    loadCollection<Decision>(uid, 'decisions', (id, d) => ({
      id,
      projectId: typeof d.projectId === 'string' ? d.projectId : null,
      title: String(d.title ?? ''),
      rationale: String(d.rationale ?? ''),
      decidedAt: String(d.decidedAt ?? ''),
      verificationStatus: (d.verificationStatus as Decision['verificationStatus']) ?? 'confirmed',
    })),
    loadCollection<Evidence>(uid, 'evidence', (id, d) => ({
      id,
      entityId: String(d.entityId ?? ''),
      summary: String(d.summary ?? ''),
      observedDate: String(d.observedDate ?? ''),
      verificationStatus: (d.verificationStatus as Evidence['verificationStatus']) ?? 'confirmed',
    })),
    loadCollection<AppState['bedrinCandidates'][number]>(uid, 'bedrinCandidates', (id, d) => ({
      id,
      title: String(d.title ?? ''),
      reason: String(d.reason ?? ''),
      originalDeadline: typeof d.originalDeadline === 'string' ? d.originalDeadline : undefined,
      projectId: typeof d.projectId === 'string' ? d.projectId : null,
      addedToWeek: Boolean(d.addedToWeek),
    })),
    loadCollection<SyncLog>(uid, 'syncLogs', (id, d) => ({
      id,
      provider: (d.provider as SyncLog['provider']) ?? 'backup',
      timestamp: String(d.timestampLabel ?? ''),
      status: (d.status as SyncLog['status']) ?? 'info',
      message: String(d.message ?? ''),
    })),
  ]);

  const activeGoal = goals[0] ?? {
    ...INITIAL_APP_STATE.goal,
    title: 'Сформулировать личную финансовую цель',
    description: '',
    targetAmount: null,
    focusAreas: [],
    verificationStatus: 'missing' as const,
  };

  const filteredMeetings = filterUpcomingWeekMeetings(meetings);
  const currentWeekDays = getCalendarWeekDaysForOffset(0);
  const nextWeekDays = getCalendarWeekDaysForOffset(1);
  const defaultCurrentWeekLabel = getCalendarWeekLabel(currentWeekDays);
  const defaultNextWeekLabel = getCalendarWeekLabel(nextWeekDays);

  const hydratedIntegrations = INITIAL_APP_STATE.integrations.map((item) => {
    if (item.provider === 'yougile') {
      const connected = typeof ws.yougileConnected === 'boolean' ? ws.yougileConnected : item.status === 'connected';
      return {
        ...item,
        status: (connected ? 'connected' : 'disconnected') as 'connected' | 'disconnected',
        lastCheckedAt: typeof ws.yougileLastCheckedAt === 'string' ? ws.yougileLastCheckedAt : item.lastCheckedAt,
        note: typeof ws.yougileNote === 'string' && ws.yougileNote ? ws.yougileNote : item.note,
      };
    }
    const connected = typeof ws.gcalConnected === 'boolean' ? ws.gcalConnected : item.status === 'connected';
    return {
      ...item,
      status: (connected ? 'connected' : 'disconnected') as 'connected' | 'disconnected',
      lastCheckedAt: typeof ws.gcalLastCheckedAt === 'string' ? ws.gcalLastCheckedAt : item.lastCheckedAt,
      note: typeof ws.gcalNote === 'string' && ws.gcalNote ? ws.gcalNote : item.note,
    };
  });

  return {
    exists: true,
    integrationSecrets,
    state: {
      isAuthenticated: true,
      user: {
        id: uid,
        name: String(profileData?.name ?? authFallback.name ?? 'Владелец'),
        email: String(profileData?.email ?? authFallback.email ?? ''),
        reviewDay: (ws.reviewDay as AppState['user']['reviewDay']) ?? 'sat',
        workingDays: Array.isArray(ws.workingDays)
          ? (ws.workingDays as AppState['user']['workingDays'])
          : INITIAL_APP_STATE.user.workingDays,
        privateAmountsHidden: Boolean(ws.privateAmountsHidden),
        reminders: normalizeReminderPrefs(ws.reminderPrefs as AppState['user']['reminders']),
      },
      goal: activeGoal,
      projects,
      stages,
      tasks,
      people,
      partners,
      meetings: filteredMeetings,
      commitments,
      dependencies,
      financialRecords,
      financeCurrencies: Array.isArray(ws.financeCurrencies)
        ? (ws.financeCurrencies as string[])
        : ['RUB', 'USDT'],
      financeIncomeCategories: Array.isArray(ws.financeIncomeCategories)
        ? (ws.financeIncomeCategories as string[])
        : INITIAL_APP_STATE.financeIncomeCategories,
      financeExpenseCategories: Array.isArray(ws.financeExpenseCategories)
        ? (ws.financeExpenseCategories as string[])
        : INITIAL_APP_STATE.financeExpenseCategories,
      results,
      inbox,
      weeklyReview: {
        id: 'rev-current',
        weekLabel: String(ws.weeklyReviewWeekLabel ?? defaultCurrentWeekLabel),
        completedAt: typeof ws.weeklyReviewCompletedAt === 'string' ? ws.weeklyReviewCompletedAt : undefined,
        currentWeekResults: Array.isArray(ws.weeklyReviewCurrentWeekResults)
          ? (ws.weeklyReviewCurrentWeekResults as string[])
          : undefined,
        nextWeekLabel: typeof ws.weeklyReviewNextWeekLabel === 'string' ? ws.weeklyReviewNextWeekLabel : defaultNextWeekLabel,
        planApprovedAt: typeof ws.weeklyReviewPlanApprovedAt === 'string' ? ws.weeklyReviewPlanApprovedAt : undefined,
        nextWeekResults: Array.isArray(ws.weeklyReviewNextWeekResults)
          ? (ws.weeklyReviewNextWeekResults as string[])
          : [],
        bedrinApprovedIds: Array.isArray(ws.weeklyReviewBedrinApprovedIds)
          ? (ws.weeklyReviewBedrinApprovedIds as string[])
          : [],
      },
      integrations: hydratedIntegrations,
      syncLogs,
      decisions,
      evidence,
      bedrinCandidates,
    },
  };
}

export async function bootstrapWorkspaceInFirestore(
  uid: string,
  profile: { name: string; email: string },
  mode: 'starter' | 'empty'
): Promise<AppState> {
  const ts = serverTimestamp();
  const baseState: AppState =
    mode === 'starter'
      ? {
          ...INITIAL_APP_STATE,
          isAuthenticated: true,
          user: {
            ...INITIAL_APP_STATE.user,
            id: uid,
            name: profile.name || INITIAL_APP_STATE.user.name,
            email: profile.email || INITIAL_APP_STATE.user.email,
          },
        }
      : {
          ...INITIAL_APP_STATE,
          isAuthenticated: true,
          user: {
            ...INITIAL_APP_STATE.user,
            id: uid,
            name: profile.name || 'Владелец',
            email: profile.email,
          },
          goal: {
            id: 'goal-freedom',
            title: 'Личная финансовая цель',
            description: 'Опишите главную личную цель.',
            horizon: 'Долгосрочно',
            targetAmount: null,
            currency: 'RUB',
            scope: 'private',
            focusAreas: [],
            verificationStatus: 'missing',
          },
          projects: [],
          stages: [],
          tasks: [],
          people: [{ id: 'person-owner', name: profile.name || 'Вы', role: 'Владелец', isOwner: true }],
          partners: [],
          meetings: [],
          commitments: [],
          dependencies: [],
          financialRecords: [],
          results: [],
          inbox: [],
          weeklyReview: {
            id: 'rev-current',
            weekLabel: 'Текущая неделя',
            nextWeekResults: [],
            bedrinApprovedIds: [],
          },
          decisions: [],
          evidence: [],
          bedrinCandidates: [],
          syncLogs: [
            {
              id: 'log-init',
              provider: 'backup',
              timestamp: 'Сегодня',
              status: 'ok',
              message: 'Создано чистое рабочее пространство.',
            },
          ],
        };

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    ...toUserWorkspacePayload(uid, baseState, mode === 'starter'),
    createdAt: ts,
    updatedAt: ts,
  });
  batch.set(doc(db, 'users', uid, 'private', 'profile'), {
    ...toPrivateProfilePayload(uid, baseState.user.name, baseState.user.email),
    createdAt: ts,
    updatedAt: ts,
  });
  batch.set(doc(db, 'users', uid, 'goals', baseState.goal.id), {
    ...toGoalPayload(uid, baseState.goal),
    createdAt: ts,
    updatedAt: ts,
  });

  for (const p of baseState.projects) {
    batch.set(doc(db, 'users', uid, 'projects', p.id), {
      ...toProjectPayload(uid, p),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const s of baseState.stages) {
    batch.set(doc(db, 'users', uid, 'stages', s.id), {
      ...toStagePayload(uid, s),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const person of baseState.people) {
    batch.set(doc(db, 'users', uid, 'people', person.id), {
      ...toPersonPayload(uid, person),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const partner of baseState.partners) {
    batch.set(doc(db, 'users', uid, 'partners', partner.id), {
      ...toPartnerPayload(uid, partner),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const t of baseState.tasks) {
    batch.set(doc(db, 'users', uid, 'tasks', t.id), {
      ...toTaskPayload(uid, t),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const m of baseState.meetings) {
    batch.set(doc(db, 'users', uid, 'meetings', m.id), {
      ...toMeetingPayload(uid, m),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const c of baseState.commitments) {
    batch.set(doc(db, 'users', uid, 'commitments', c.id), {
      ...toCommitmentPayload(uid, c),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const d of baseState.dependencies) {
    batch.set(doc(db, 'users', uid, 'dependencies', d.id), {
      ...toDependencyPayload(uid, d),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const r of baseState.results) {
    batch.set(doc(db, 'users', uid, 'results', r.id), {
      ...toResultPayload(uid, r),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const i of baseState.inbox) {
    batch.set(doc(db, 'users', uid, 'inbox', i.id), {
      ...toInboxItemPayload(uid, i),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const dec of baseState.decisions) {
    batch.set(doc(db, 'users', uid, 'decisions', dec.id), {
      ...toDecisionPayload(uid, dec),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const ev of baseState.evidence) {
    batch.set(doc(db, 'users', uid, 'evidence', ev.id), {
      ...toEvidencePayload(uid, ev),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const fin of baseState.financialRecords) {
    batch.set(doc(db, 'users', uid, 'financialRecords', fin.id), {
      ...toFinancialRecordPayload(uid, fin),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const bc of baseState.bedrinCandidates) {
    batch.set(doc(db, 'users', uid, 'bedrinCandidates', bc.id), {
      ...toBedrinCandidatePayload(uid, bc),
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const log of baseState.syncLogs) {
    batch.set(doc(db, 'users', uid, 'syncLogs', log.id), {
      ...toSyncLogPayload(uid, log),
      createdAt: ts,
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  return baseState;
}

export async function createSubDoc(
  uid: string,
  col: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!isValidId(uid) || !isValidId(docId)) return;
  const path = `users/${uid}/${col}/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, col, docId), {
      ...stripUndefined(payload),
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubDocFields(
  uid: string,
  col: string,
  docId: string,
  fields: Record<string, unknown>
): Promise<void> {
  if (!isValidId(uid) || !isValidId(docId)) return;
  const path = `users/${uid}/${col}/${docId}`;
  try {
    await updateDoc(doc(db, 'users', uid, col, docId), {
      ...stripUndefined(fields),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubDoc(uid: string, col: string, docId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(docId)) return;
  const path = `users/${uid}/${col}/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, col, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateWorkspaceFields(
  uid: string,
  fields: Record<string, unknown>
): Promise<void> {
  if (!isValidId(uid)) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...stripUndefined(fields),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveIntegrationSecretsToFirestore(
  uid: string,
  patch: Partial<IntegrationSecrets>
): Promise<void> {
  if (!isValidId(uid)) return;
  const ref = doc(db, 'users', uid, 'private', 'integrations');
  const path = `users/${uid}/private/integrations`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      const merged = toPrivateIntegrationsPayload(uid, {
        yougileToken:
          patch.yougileToken !== undefined
            ? patch.yougileToken
            : typeof existing.yougileToken === 'string'
              ? existing.yougileToken
              : '',
        gcalUrl:
          patch.gcalUrl !== undefined
            ? patch.gcalUrl
            : typeof existing.gcalUrl === 'string'
              ? existing.gcalUrl
              : '',
      });
      await updateDoc(ref, {
        yougileToken: merged.yougileToken,
        gcalUrl: merged.gcalUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload = toPrivateIntegrationsPayload(uid, {
        yougileToken: patch.yougileToken ?? '',
        gcalUrl: patch.gcalUrl ?? '',
      });
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function replaceGoogleCalendarMeetingsInFirestore(
  uid: string,
  incomingMeetings: Meeting[]
): Promise<void> {
  if (!isValidId(uid)) return;

  // Deduplicate incoming meetings by valid Firestore doc ID
  const uniqueMeetingsMap = new Map<string, Meeting>();
  for (const m of incomingMeetings) {
    if (m && isValidId(m.id) && !uniqueMeetingsMap.has(m.id)) {
      uniqueMeetingsMap.set(m.id, m);
    }
  }
  const uniqueIncoming = Array.from(uniqueMeetingsMap.values());
  const incomingIds = new Set(uniqueIncoming.map((m) => m.id));

  // 1. Delete ALL existing Google Calendar meetings (or any doc whose ID collides with incomingIds)
  // Query using only ownerId single-field index to avoid composite index requirements.
  const colPath = `users/${uid}/meetings`;
  let existingDocsToDelete: string[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'meetings'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    existingDocsToDelete = snap.docs
      .filter((d) => {
        const data = d.data() as Record<string, unknown>;
        return data.source === 'google_calendar' || incomingIds.has(d.id);
      })
      .map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }

  const BATCH_CHUNK = 400;
  for (let i = 0; i < existingDocsToDelete.length; i += BATCH_CHUNK) {
    const chunk = existingDocsToDelete.slice(i, i + BATCH_CHUNK);
    const batch = writeBatch(db);
    for (const docId of chunk) {
      batch.delete(doc(db, 'users', uid, 'meetings', docId));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${colPath}/${chunk[0]}`);
    }
  }

  // 2. Create new Google Calendar meetings only AFTER deletions have committed
  const ts = serverTimestamp();
  for (let i = 0; i < uniqueIncoming.length; i += BATCH_CHUNK) {
    const chunk = uniqueIncoming.slice(i, i + BATCH_CHUNK);
    const batch = writeBatch(db);
    for (const m of chunk) {
      batch.set(doc(db, 'users', uid, 'meetings', m.id), {
        ...toMeetingPayload(uid, m),
        ownerId: uid,
        createdAt: ts,
        updatedAt: ts,
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${colPath}/${chunk[0].id}`);
    }
  }
}

export async function restoreWorkspaceToFirestore(
  uid: string,
  parsedState: AppState,
  profileFallback: { name: string; email: string }
): Promise<void> {
  if (!isValidId(uid)) return;

  const subcollections = [
    'goals',
    'projects',
    'stages',
    'people',
    'partners',
    'tasks',
    'meetings',
    'commitments',
    'dependencies',
    'results',
    'inbox',
    'decisions',
    'evidence',
    'financialRecords',
    'bedrinCandidates',
    'syncLogs',
  ];

  // 1. Delete existing documents across all subcollections in 400-op batches
  const deleteRefs: ReturnType<typeof doc>[] = [];
  await Promise.all(
    subcollections.map(async (sub) => {
      try {
        const q = query(collection(db, 'users', uid, sub), where('ownerId', '==', uid), limit(500));
        const snap = await getDocs(q);
        snap.docs.forEach((d) => deleteRefs.push(doc(db, 'users', uid, sub, d.id)));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/${sub}`);
      }
    })
  );

  const BATCH_CHUNK = 400;
  for (let i = 0; i < deleteRefs.length; i += BATCH_CHUNK) {
    const chunk = deleteRefs.slice(i, i + BATCH_CHUNK);
    const batch = writeBatch(db);
    chunk.forEach((r) => batch.delete(r));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    }
  }

  // 2. Prepare writes with validated IDs and clean project references
  const ts = serverTimestamp();
  const validProjects = (parsedState.projects ?? []).filter((p) => p && isValidId(p.id));
  const validProjectIds = new Set(validProjects.map((p) => p.id));
  const safeProjRef = (pid: string | null | undefined) => (pid && validProjectIds.has(pid) ? pid : null);

  interface WriteOp {
    ref: ReturnType<typeof doc>;
    data: Record<string, unknown>;
  }
  const writeOps: WriteOp[] = [];

  writeOps.push({
    ref: doc(db, 'users', uid),
    data: {
      ...toUserWorkspacePayload(uid, parsedState, true),
      createdAt: ts,
      updatedAt: ts,
    },
  });

  writeOps.push({
    ref: doc(db, 'users', uid, 'private', 'profile'),
    data: {
      ...toPrivateProfilePayload(
        uid,
        parsedState.user?.name || profileFallback.name || 'Владелец',
        parsedState.user?.email || profileFallback.email || 'owner@weekflow.app'
      ),
      createdAt: ts,
      updatedAt: ts,
    },
  });

  if (parsedState.goal && isValidId(parsedState.goal.id)) {
    writeOps.push({
      ref: doc(db, 'users', uid, 'goals', parsedState.goal.id),
      data: { ...toGoalPayload(uid, parsedState.goal), createdAt: ts, updatedAt: ts },
    });
  }

  for (const p of validProjects) {
    writeOps.push({
      ref: doc(db, 'users', uid, 'projects', p.id),
      data: { ...toProjectPayload(uid, p), createdAt: ts, updatedAt: ts },
    });
  }
  for (const s of parsedState.stages ?? []) {
    if (s && isValidId(s.id) && validProjectIds.has(s.projectId)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'stages', s.id),
        data: { ...toStagePayload(uid, s), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const person of parsedState.people ?? []) {
    if (person && isValidId(person.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'people', person.id),
        data: { ...toPersonPayload(uid, person), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const partner of parsedState.partners ?? []) {
    if (partner && isValidId(partner.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'partners', partner.id),
        data: { ...toPartnerPayload(uid, partner), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const t of parsedState.tasks ?? []) {
    if (t && isValidId(t.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'tasks', t.id),
        data: { ...toTaskPayload(uid, { ...t, projectId: safeProjRef(t.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const m of parsedState.meetings ?? []) {
    if (m && isValidId(m.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'meetings', m.id),
        data: { ...toMeetingPayload(uid, { ...m, projectId: safeProjRef(m.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const c of parsedState.commitments ?? []) {
    if (c && isValidId(c.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'commitments', c.id),
        data: { ...toCommitmentPayload(uid, { ...c, projectId: safeProjRef(c.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const d of parsedState.dependencies ?? []) {
    if (d && isValidId(d.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'dependencies', d.id),
        data: { ...toDependencyPayload(uid, { ...d, projectId: safeProjRef(d.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const r of parsedState.results ?? []) {
    if (r && isValidId(r.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'results', r.id),
        data: { ...toResultPayload(uid, { ...r, projectId: safeProjRef(r.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const i of parsedState.inbox ?? []) {
    if (i && isValidId(i.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'inbox', i.id),
        data: { ...toInboxItemPayload(uid, { ...i, suggestedProjectId: safeProjRef(i.suggestedProjectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const dec of parsedState.decisions ?? []) {
    if (dec && isValidId(dec.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'decisions', dec.id),
        data: { ...toDecisionPayload(uid, { ...dec, projectId: safeProjRef(dec.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const ev of parsedState.evidence ?? []) {
    if (ev && isValidId(ev.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'evidence', ev.id),
        data: { ...toEvidencePayload(uid, ev), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const fin of parsedState.financialRecords ?? []) {
    if (fin && isValidId(fin.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'financialRecords', fin.id),
        data: { ...toFinancialRecordPayload(uid, { ...fin, projectId: safeProjRef(fin.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const bc of parsedState.bedrinCandidates ?? []) {
    if (bc && isValidId(bc.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'bedrinCandidates', bc.id),
        data: { ...toBedrinCandidatePayload(uid, { ...bc, projectId: safeProjRef(bc.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const log of (parsedState.syncLogs ?? []).slice(0, 50)) {
    if (log && isValidId(log.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'syncLogs', log.id),
        data: { ...toSyncLogPayload(uid, log), createdAt: ts, updatedAt: ts },
      });
    }
  }

  // Write workspace doc + projects first so parent/project references exist before subcollections
  const firstBatchCount = Math.min(BATCH_CHUNK, writeOps.length);
  if (firstBatchCount > 0) {
    const batch = writeBatch(db);
    writeOps.slice(0, firstBatchCount).forEach((op) => batch.set(op.ref, op.data));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }

  for (let i = firstBatchCount; i < writeOps.length; i += BATCH_CHUNK) {
    const chunk = writeOps.slice(i, i + BATCH_CHUNK);
    const batch = writeBatch(db);
    chunk.forEach((op) => batch.set(op.ref, op.data));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }
}

export async function migratePortfolioInFirestore(
  uid: string,
  freshPortfolio: AppState
): Promise<void> {
  if (!isValidId(uid)) return;

  const portfolioSubcollections = [
    'projects',
    'stages',
    'partners',
    'people',
    'tasks',
    'commitments',
    'dependencies',
    'decisions',
    'evidence',
    'inbox',
    'bedrinCandidates',
  ];

  // Preserve financialRecords, meetings, goals, results, syncLogs, and user/private docs
  const deleteRefs: ReturnType<typeof doc>[] = [];
  await Promise.all(
    portfolioSubcollections.map(async (sub) => {
      try {
        const q = query(collection(db, 'users', uid, sub), where('ownerId', '==', uid), limit(500));
        const snap = await getDocs(q);
        snap.docs.forEach((d) => deleteRefs.push(doc(db, 'users', uid, sub, d.id)));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/${sub}`);
      }
    })
  );

  const BATCH_CHUNK = 400;
  for (let i = 0; i < deleteRefs.length; i += BATCH_CHUNK) {
    const chunk = deleteRefs.slice(i, i + BATCH_CHUNK);
    const batch = writeBatch(db);
    chunk.forEach((r) => batch.delete(r));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    }
  }

  const ts = serverTimestamp();
  const validProjects = (freshPortfolio.projects ?? []).filter((p) => p && isValidId(p.id));
  const validProjectIds = new Set(validProjects.map((p) => p.id));
  const safeProjRef = (pid: string | null | undefined) => (pid && validProjectIds.has(pid) ? pid : null);

  interface WriteOp {
    ref: ReturnType<typeof doc>;
    data: Record<string, unknown>;
  }
  const writeOps: WriteOp[] = [];

  for (const p of validProjects) {
    writeOps.push({
      ref: doc(db, 'users', uid, 'projects', p.id),
      data: { ...toProjectPayload(uid, p), createdAt: ts, updatedAt: ts },
    });
  }
  for (const s of freshPortfolio.stages ?? []) {
    if (s && isValidId(s.id) && validProjectIds.has(s.projectId)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'stages', s.id),
        data: { ...toStagePayload(uid, s), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const person of freshPortfolio.people ?? []) {
    if (person && isValidId(person.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'people', person.id),
        data: { ...toPersonPayload(uid, person), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const partner of freshPortfolio.partners ?? []) {
    if (partner && isValidId(partner.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'partners', partner.id),
        data: { ...toPartnerPayload(uid, partner), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const t of freshPortfolio.tasks ?? []) {
    if (t && isValidId(t.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'tasks', t.id),
        data: { ...toTaskPayload(uid, { ...t, projectId: safeProjRef(t.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const c of freshPortfolio.commitments ?? []) {
    if (c && isValidId(c.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'commitments', c.id),
        data: { ...toCommitmentPayload(uid, { ...c, projectId: safeProjRef(c.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const d of freshPortfolio.dependencies ?? []) {
    if (d && isValidId(d.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'dependencies', d.id),
        data: { ...toDependencyPayload(uid, { ...d, projectId: safeProjRef(d.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const dec of freshPortfolio.decisions ?? []) {
    if (dec && isValidId(dec.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'decisions', dec.id),
        data: { ...toDecisionPayload(uid, { ...dec, projectId: safeProjRef(dec.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const ev of freshPortfolio.evidence ?? []) {
    if (ev && isValidId(ev.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'evidence', ev.id),
        data: { ...toEvidencePayload(uid, ev), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const i of freshPortfolio.inbox ?? []) {
    if (i && isValidId(i.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'inbox', i.id),
        data: { ...toInboxItemPayload(uid, { ...i, suggestedProjectId: safeProjRef(i.suggestedProjectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }
  for (const bc of freshPortfolio.bedrinCandidates ?? []) {
    if (bc && isValidId(bc.id)) {
      writeOps.push({
        ref: doc(db, 'users', uid, 'bedrinCandidates', bc.id),
        data: { ...toBedrinCandidatePayload(uid, { ...bc, projectId: safeProjRef(bc.projectId) }), createdAt: ts, updatedAt: ts },
      });
    }
  }

  for (let i = 0; i < writeOps.length; i += BATCH_CHUNK) {
    const chunk = writeOps.slice(i, i + BATCH_CHUNK);
    const batch = writeBatch(db);
    chunk.forEach((op) => batch.set(op.ref, op.data));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }
}



