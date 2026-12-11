import type {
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
  ReminderPreferences,
  ResultRecord,
  SyncLog,
  Task,
} from '../types/weekflow.js';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  idMax: 128,
  userNameMax: 120,
  userEmailMax: 160,
  weekLabelMax: 80,
  dateLabelMax: 40,
  goalTitleMax: 200,
  goalDescriptionMax: 1500,
  goalHorizonMax: 120,
  currencyMax: 16,
  projectNameMax: 180,
  projectTextMax: 1000,
  projectShortMax: 600,
  stageTitleMax: 240,
  taskTitleMax: 300,
  taskDescriptionMax: 2000,
  taskNextStepMax: 600,
  taskNoteMax: 500,
  completionResultMax: 800,
  waitingOnMax: 200,
  partnerNameMax: 160,
  partnerSummaryMax: 800,
  meetingTitleMax: 240,
  meetingAgendaMax: 1500,
  meetingNotesMax: 3000,
  categoryMax: 120,
  inboxRawTextMax: 1500,
  decisionRationaleMax: 1200,
  syncLogMessageMax: 600,
  arraySmallMax: 30,
  arrayMediumMax: 50,
  arrayHistoryMax: 100,
} as const;

export function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= FIELD_LIMITS.idMax && ID_REGEX.test(id);
}

export function createSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'item';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}-${Date.now()}-${rand}`.slice(0, FIELD_LIMITS.idMax);
}

export function clampStr(val: string | undefined | null, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

function cleanValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map(cleanValue);
  }
  if (val !== null && typeof val === 'object') {
    const proto = Object.getPrototypeOf(val);
    if (proto === Object.prototype || proto === null) {
      return stripUndefined(val as Record<string, unknown>);
    }
  }
  return val;
}

export function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = cleanValue(v);
    }
  }
  return out as T;
}

export const DEFAULT_REMINDER_PREFS: Required<ReminderPreferences> = {
  enabled: true,
  meetingLeadMinutes: [15],
  notifyNewBedrinTasks: true,
  notifyWeeklyReviewDay: true,
  notifyTaskDeadlines: true,
  notifyNextWeekPlan: true,
  notifyStaleWaiting: true,
  notifyMorningBriefing: true,
  morningBriefingTime: '09:00',
  quietHoursEnabled: true,
  quietHoursStart: '22:00',
  quietHoursEnd: '08:30',
};

function sanitizeTimeStr(raw: unknown, fallback: string): string {
  if (typeof raw === 'string') {
    const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (match) {
      const h = Number(match[1]);
      const m = Number(match[2]);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      }
    }
  }
  return fallback;
}

export function normalizeReminderPrefs(
  prefs?: Partial<ReminderPreferences> | null
): Required<ReminderPreferences> {
  const rawLeads = Array.isArray(prefs?.meetingLeadMinutes)
    ? prefs.meetingLeadMinutes
    : DEFAULT_REMINDER_PREFS.meetingLeadMinutes;
  const normalizedLeads = Array.from(
    new Set(
      rawLeads
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 10080)
    )
  )
    .sort((a, b) => a - b)
    .slice(0, 10);

  return {
    enabled: typeof prefs?.enabled === 'boolean' ? prefs.enabled : DEFAULT_REMINDER_PREFS.enabled,
    meetingLeadMinutes: normalizedLeads,
    notifyNewBedrinTasks:
      typeof prefs?.notifyNewBedrinTasks === 'boolean'
        ? prefs.notifyNewBedrinTasks
        : DEFAULT_REMINDER_PREFS.notifyNewBedrinTasks,
    notifyWeeklyReviewDay:
      typeof prefs?.notifyWeeklyReviewDay === 'boolean'
        ? prefs.notifyWeeklyReviewDay
        : DEFAULT_REMINDER_PREFS.notifyWeeklyReviewDay,
    notifyTaskDeadlines:
      typeof prefs?.notifyTaskDeadlines === 'boolean'
        ? prefs.notifyTaskDeadlines
        : DEFAULT_REMINDER_PREFS.notifyTaskDeadlines,
    notifyNextWeekPlan:
      typeof prefs?.notifyNextWeekPlan === 'boolean'
        ? prefs.notifyNextWeekPlan
        : DEFAULT_REMINDER_PREFS.notifyNextWeekPlan,
    notifyStaleWaiting:
      typeof prefs?.notifyStaleWaiting === 'boolean'
        ? prefs.notifyStaleWaiting
        : DEFAULT_REMINDER_PREFS.notifyStaleWaiting,
    notifyMorningBriefing:
      typeof prefs?.notifyMorningBriefing === 'boolean'
        ? prefs.notifyMorningBriefing
        : DEFAULT_REMINDER_PREFS.notifyMorningBriefing,
    morningBriefingTime: sanitizeTimeStr(
      prefs?.morningBriefingTime,
      DEFAULT_REMINDER_PREFS.morningBriefingTime
    ),
    quietHoursEnabled:
      typeof prefs?.quietHoursEnabled === 'boolean'
        ? prefs.quietHoursEnabled
        : DEFAULT_REMINDER_PREFS.quietHoursEnabled,
    quietHoursStart: sanitizeTimeStr(
      prefs?.quietHoursStart,
      DEFAULT_REMINDER_PREFS.quietHoursStart
    ),
    quietHoursEnd: sanitizeTimeStr(
      prefs?.quietHoursEnd,
      DEFAULT_REMINDER_PREFS.quietHoursEnd
    ),
  };
}

export function sanitizeGcalInputUrl(url: string | undefined | null): string {
  const trimmed = clampStr((url || '').trim(), 1200);
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || /^webcal:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function toPrivateIntegrationsPayload(
  uid: string,
  secrets: Partial<IntegrationSecrets>
) {
  return {
    ownerId: uid,
    yougileToken: clampStr((secrets.yougileToken || '').trim(), 400),
    gcalUrl: sanitizeGcalInputUrl(secrets.gcalUrl),
  };
}

export function toUserWorkspacePayload(uid: string, state: AppState, seedInitialized: boolean) {
  const yg = state.integrations.find((i) => i.provider === 'yougile');
  const gc = state.integrations.find((i) => i.provider === 'google_calendar');
  return stripUndefined({
    ownerId: uid,
    reviewDay: state.user.reviewDay,
    workingDays: state.user.workingDays.slice(0, 7),
    privateAmountsHidden: Boolean(state.user.privateAmountsHidden),
    financeCurrencies: state.financeCurrencies.slice(0, 20).map((c) => clampStr(c, FIELD_LIMITS.currencyMax)),
    financeIncomeCategories: state.financeIncomeCategories.slice(0, 40).map((c) => clampStr(c, FIELD_LIMITS.categoryMax)),
    financeExpenseCategories: state.financeExpenseCategories.slice(0, 40).map((c) => clampStr(c, FIELD_LIMITS.categoryMax)),
    weeklyReviewWeekLabel: clampStr(state.weeklyReview.weekLabel || 'Текущая неделя', FIELD_LIMITS.weekLabelMax),
    weeklyReviewCompletedAt: state.weeklyReview.completedAt
      ? clampStr(state.weeklyReview.completedAt, FIELD_LIMITS.dateLabelMax)
      : undefined,
    weeklyReviewCurrentWeekResults: state.weeklyReview.currentWeekResults
      ? state.weeklyReview.currentWeekResults.slice(0, 10).map((r) => clampStr(r, 300))
      : undefined,
    weeklyReviewNextWeekLabel: state.weeklyReview.nextWeekLabel
      ? clampStr(state.weeklyReview.nextWeekLabel, FIELD_LIMITS.weekLabelMax)
      : undefined,
    weeklyReviewPlanApprovedAt: state.weeklyReview.planApprovedAt
      ? clampStr(state.weeklyReview.planApprovedAt, FIELD_LIMITS.dateLabelMax)
      : undefined,
    weeklyReviewNextWeekResults: state.weeklyReview.nextWeekResults.slice(0, 10).map((r) => clampStr(r, 300)),
    weeklyReviewBedrinApprovedIds: state.weeklyReview.bedrinApprovedIds.slice(0, 20),
    yougileConnected: yg ? yg.status === 'connected' : false,
    yougileLastCheckedAt: yg?.lastCheckedAt ? clampStr(yg.lastCheckedAt, FIELD_LIMITS.dateLabelMax) : undefined,
    yougileNote: yg?.note ? clampStr(yg.note, 400) : undefined,
    gcalConnected: gc ? gc.status === 'connected' : false,
    gcalLastCheckedAt: gc?.lastCheckedAt ? clampStr(gc.lastCheckedAt, FIELD_LIMITS.dateLabelMax) : undefined,
    gcalNote: gc?.note ? clampStr(gc.note, 400) : undefined,
    reminderPrefs: normalizeReminderPrefs(state.user.reminders),
    seedInitialized,
  });
}

export function toPrivateProfilePayload(uid: string, name: string, email: string) {
  return {
    ownerId: uid,
    name: clampStr(name || 'Владелец', FIELD_LIMITS.userNameMax),
    email: clampStr(email || 'owner@weekflow.app', FIELD_LIMITS.userEmailMax),
  };
}

export function toGoalPayload(uid: string, goal: Goal) {
  return stripUndefined({
    ownerId: uid,
    title: clampStr(goal.title || 'Личная цель', FIELD_LIMITS.goalTitleMax),
    description: clampStr(goal.description, FIELD_LIMITS.goalDescriptionMax),
    horizon: clampStr(goal.horizon, FIELD_LIMITS.goalHorizonMax),
    targetAmount: goal.targetAmount === null || Number.isFinite(goal.targetAmount) ? goal.targetAmount : null,
    currency: clampStr(goal.currency || 'RUB', FIELD_LIMITS.currencyMax),
    scope: 'private' as const,
    focusAreas: goal.focusAreas.slice(0, 20),
    verificationStatus: goal.verificationStatus,
  });
}

export function toProjectPayload(uid: string, p: Project) {
  return stripUndefined({
    ownerId: uid,
    code: p.code ? clampStr(p.code, 16) : undefined,
    name: clampStr(p.name, FIELD_LIMITS.projectNameMax),
    portfolioCategory: p.portfolioCategory,
    priority: Number.isFinite(p.priority) ? p.priority : 1,
    status: p.status,
    purpose: clampStr(p.purpose, FIELD_LIMITS.projectTextMax),
    expectedOutcome: clampStr(p.expectedOutcome, FIELD_LIMITS.projectTextMax),
    currentState: clampStr(p.currentState, FIELD_LIMITS.projectTextMax),
    nearestResult: clampStr(p.nearestResult, FIELD_LIMITS.projectShortMax),
    nextStep: clampStr(p.nextStep, FIELD_LIMITS.projectShortMax),
    criticalPath: p.criticalPath ? clampStr(p.criticalPath, FIELD_LIMITS.projectShortMax) : undefined,
    blockers: p.blockers.slice(0, FIELD_LIMITS.arraySmallMax),
    partnerIds: p.partnerIds.slice(0, FIELD_LIMITS.arraySmallMax),
    sharedResourceIds: p.sharedResourceIds ? p.sharedResourceIds.slice(0, 20) : undefined,
    risks: p.risks.slice(0, FIELD_LIMITS.arraySmallMax),
    economicsSummary: p.economicsSummary.slice(0, FIELD_LIMITS.arraySmallMax),
    modelOptions: p.modelOptions ? p.modelOptions.slice(0, 10) : undefined,
    corporateEntities: p.corporateEntities ? p.corporateEntities.slice(0, 15) : undefined,
    publicConstraints: p.publicConstraints ? p.publicConstraints.slice(0, 20) : undefined,
    verificationStatus: p.verificationStatus,
    visibilityScope: p.visibilityScope,
    pilotConfig: p.pilotConfig ?? undefined,
    source: p.source,
  });
}

export function toStagePayload(uid: string, s: ProjectStage) {
  return stripUndefined({
    ownerId: uid,
    projectId: s.projectId,
    code: s.code ? clampStr(s.code, 24) : undefined,
    title: clampStr(s.title, FIELD_LIMITS.stageTitleMax),
    description: s.description ? clampStr(s.description, FIELD_LIMITS.projectTextMax) : undefined,
    status: s.status,
    order: Number.isFinite(s.order) ? s.order : 1,
    ownerName: s.ownerName ? clampStr(s.ownerName, FIELD_LIMITS.userNameMax) : undefined,
    expectedArtifact: s.expectedArtifact ? clampStr(s.expectedArtifact, FIELD_LIMITS.taskNoteMax) : undefined,
    isCriticalPath: s.isCriticalPath,
    sharedResourceIds: s.sharedResourceIds ? s.sharedResourceIds.slice(0, 20) : undefined,
    dependsOnCodes: s.dependsOnCodes ? s.dependsOnCodes.slice(0, 20) : undefined,
    verificationStatus: s.verificationStatus,
    verifiedResult: s.verifiedResult ? clampStr(s.verifiedResult, FIELD_LIMITS.projectShortMax) : undefined,
  });
}

export function toTaskPayload(uid: string, t: Task) {
  return stripUndefined({
    ownerId: uid,
    externalId: t.externalId ? clampStr(t.externalId, FIELD_LIMITS.idMax) : undefined,
    directionCode: t.directionCode ? clampStr(t.directionCode, 24) : undefined,
    title: clampStr(t.title, FIELD_LIMITS.taskTitleMax),
    description: t.description !== undefined ? clampStr(t.description, FIELD_LIMITS.taskDescriptionMax) : undefined,
    nextStep: t.nextStep !== undefined ? clampStr(t.nextStep, FIELD_LIMITS.taskNextStepMax) : undefined,
    status: t.status,
    projectId: t.projectId ?? null,
    stageId: t.stageId || undefined,
    assigneeId: clampStr(t.assigneeId || 'person-owner', FIELD_LIMITS.idMax),
    creatorId: clampStr(t.creatorId || 'person-owner', FIELD_LIMITS.idMax),
    isFocus: t.isFocus,
    isMainResult: t.isMainResult,
    isPersonal: t.isPersonal,
    isNonUrgent: t.isNonUrgent,
    isClarificationTask: t.isClarificationTask,
    originalDeadline: t.originalDeadline ? clampStr(t.originalDeadline, 32) : undefined,
    updatedAtLabel: t.updatedAtLabel ? clampStr(t.updatedAtLabel, FIELD_LIMITS.dateLabelMax) : undefined,
    plannedPeriod: t.plannedPeriod,
    plannedDay: t.plannedDay ?? undefined,
    actualCompletedAt: t.actualCompletedAt ? clampStr(t.actualCompletedAt, FIELD_LIMITS.dateLabelMax) : undefined,
    completionResult: t.completionResult ? clampStr(t.completionResult, FIELD_LIMITS.completionResultMax) : undefined,
    waitingOn: t.waitingOn ? clampStr(t.waitingOn, FIELD_LIMITS.waitingOnMax) : undefined,
    delayReason: t.delayReason ? clampStr(t.delayReason, FIELD_LIMITS.taskNoteMax) : undefined,
    expectedArtifact: t.expectedArtifact ? clampStr(t.expectedArtifact, FIELD_LIMITS.taskNoteMax) : undefined,
    expectedEffect: t.expectedEffect ? clampStr(t.expectedEffect, FIELD_LIMITS.taskNoteMax) : undefined,
    sharedResourceIds: t.sharedResourceIds ? t.sharedResourceIds.slice(0, 20) : undefined,
    subtasks: t.subtasks.slice(0, FIELD_LIMITS.arrayMediumMax),
    dependencies: t.dependencies.slice(0, FIELD_LIMITS.arraySmallMax),
    source: t.source,
    verificationStatus: t.verificationStatus,
    history: t.history.slice(0, FIELD_LIMITS.arrayHistoryMax),
  });
}

export function toPersonPayload(uid: string, person: Person) {
  return stripUndefined({
    ownerId: uid,
    name: clampStr(person.name, FIELD_LIMITS.userNameMax),
    role: clampStr(person.role, 160),
    phone: person.phone ? clampStr(person.phone, 64) : undefined,
    telegram: person.telegram ? clampStr(person.telegram, 64) : undefined,
    isOwner: person.isOwner,
    externalUserId: person.externalUserId ? clampStr(person.externalUserId, FIELD_LIMITS.idMax) : undefined,
  });
}

export function toPartnerPayload(uid: string, partner: Partner) {
  return stripUndefined({
    ownerId: uid,
    name: clampStr(partner.name, FIELD_LIMITS.partnerNameMax),
    kind: partner.kind,
    summary: clampStr(partner.summary, FIELD_LIMITS.partnerSummaryMax),
    projectIds: partner.projectIds.slice(0, FIELD_LIMITS.arraySmallMax),
    constraints: partner.constraints ? clampStr(partner.constraints, FIELD_LIMITS.projectShortMax) : undefined,
    verificationStatus: partner.verificationStatus,
  });
}

const VALID_DAYS = new Set(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);

export function toMeetingPayload(uid: string, m: Meeting) {
  const safeParticipants = (Array.isArray(m.participants) ? m.participants : [])
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .slice(0, FIELD_LIMITS.arraySmallMax)
    .map((p) => clampStr(p, 120));

  const safeDecisions = (Array.isArray(m.decisions) ? m.decisions : [])
    .filter((d): d is string => typeof d === 'string')
    .slice(0, FIELD_LIMITS.arraySmallMax)
    .map((d) => clampStr(d, 300));

  const safeDrafts = (Array.isArray(m.commitmentsDraft) ? m.commitmentsDraft : [])
    .filter((c): c is NonNullable<typeof c> => Boolean(c && typeof c === 'object'))
    .slice(0, FIELD_LIMITS.arraySmallMax);

  return stripUndefined({
    ownerId: uid,
    externalEventId: m.externalEventId ? clampStr(m.externalEventId, FIELD_LIMITS.idMax) : undefined,
    title: clampStr((m.title || '').trim() || 'Встреча без названия', FIELD_LIMITS.meetingTitleMax),
    dateLabel: clampStr((m.dateLabel || '').trim() || '05.12.2026', FIELD_LIMITS.dateLabelMax),
    dayKey: VALID_DAYS.has(m.dayKey) ? m.dayKey : 'sat',
    startTime: clampStr((m.startTime || '').trim() || '10:00', 16),
    durationMinutes:
      Number.isFinite(m.durationMinutes) && m.durationMinutes > 0
        ? Math.round(m.durationMinutes)
        : 30,
    participants: safeParticipants,
    location: m.location ? clampStr(m.location, 200) : undefined,
    meetingUrl: m.meetingUrl ? clampStr(m.meetingUrl, 500) : undefined,
    projectId: m.projectId ?? null,
    agenda: clampStr(m.agenda ?? '', FIELD_LIMITS.meetingAgendaMax),
    notes: clampStr(m.notes ?? '', FIELD_LIMITS.meetingNotesMax),
    decisions: safeDecisions,
    commitmentsDraft: safeDrafts,
    source: m.source,
    eventType: m.eventType || 'meeting',
    reminderMinutes:
      typeof m.reminderMinutes === 'number' && Number.isFinite(m.reminderMinutes)
        ? Math.round(m.reminderMinutes)
        : m.reminderMinutes === null
          ? null
          : undefined,
  });
}

export function toFinancialRecordPayload(uid: string, r: FinancialRecord) {
  return stripUndefined({
    ownerId: uid,
    amount: Number.isFinite(r.amount) ? r.amount : 0,
    currency: clampStr(r.currency || 'RUB', FIELD_LIMITS.currencyMax),
    date: clampStr(r.date || '05.12.2026', 32),
    category: clampStr(r.category || 'Прочее', FIELD_LIMITS.categoryMax),
    direction: r.direction,
    projectId: r.projectId ?? null,
    contour: r.contour,
    stageType: r.stageType,
    source: r.source,
    isConfirmed: Boolean(r.isConfirmed),
    note: r.note ? clampStr(r.note, FIELD_LIMITS.taskNoteMax) : undefined,
  });
}

export function toInboxItemPayload(uid: string, i: InboxItem) {
  return stripUndefined({
    ownerId: uid,
    rawText: clampStr(i.rawText, FIELD_LIMITS.inboxRawTextMax),
    itemType: i.itemType,
    suggestedProjectId: i.suggestedProjectId ?? null,
    suggestedNextStep: i.suggestedNextStep ? clampStr(i.suggestedNextStep, FIELD_LIMITS.taskNoteMax) : undefined,
    suggestedPeriod: i.suggestedPeriod,
    suggestedDay: i.suggestedDay,
    isLater: Boolean(i.isLater),
    createdAtLabel: clampStr(i.createdAt || '05.12.2026', FIELD_LIMITS.dateLabelMax),
    source: i.source,
  });
}

export function toCommitmentPayload(uid: string, c: Commitment) {
  return stripUndefined({
    ownerId: uid,
    title: clampStr(c.title, FIELD_LIMITS.taskTitleMax),
    taskId: c.taskId,
    meetingId: c.meetingId,
    projectId: c.projectId ?? null,
    ownerName: clampStr(c.ownerName, FIELD_LIMITS.userNameMax),
    expectedResult: clampStr(c.expectedResult, FIELD_LIMITS.projectShortMax),
    dueLabel: c.dueLabel ? clampStr(c.dueLabel, FIELD_LIMITS.dateLabelMax) : undefined,
    status: c.status,
    delayReason: c.delayReason ? clampStr(c.delayReason, FIELD_LIMITS.taskNoteMax) : undefined,
    source: c.source,
  });
}

export function toDependencyPayload(uid: string, d: Dependency) {
  return stripUndefined({
    ownerId: uid,
    taskId: d.taskId,
    projectId: d.projectId ?? null,
    waitingOn: clampStr(d.waitingOn, FIELD_LIMITS.waitingOnMax),
    expectedArtifact: clampStr(d.expectedArtifact, FIELD_LIMITS.taskNoteMax),
    requestedAt: clampStr(d.requestedAt, FIELD_LIMITS.dateLabelMax),
    status: d.status,
  });
}

export function toResultPayload(uid: string, r: ResultRecord) {
  return stripUndefined({
    ownerId: uid,
    title: clampStr(r.title, FIELD_LIMITS.taskTitleMax),
    periodType: r.periodType,
    projectId: r.projectId ?? null,
    date: clampStr(r.date, FIELD_LIMITS.dateLabelMax),
    evidenceNote: r.evidenceNote ? clampStr(r.evidenceNote, FIELD_LIMITS.projectShortMax) : undefined,
  });
}

export function toDecisionPayload(uid: string, d: Decision) {
  return stripUndefined({
    ownerId: uid,
    projectId: d.projectId ?? null,
    title: clampStr(d.title, FIELD_LIMITS.taskTitleMax),
    rationale: clampStr(d.rationale, FIELD_LIMITS.decisionRationaleMax),
    decidedAt: clampStr(d.decidedAt, FIELD_LIMITS.dateLabelMax),
    verificationStatus: d.verificationStatus,
  });
}

export function toEvidencePayload(uid: string, e: Evidence) {
  return stripUndefined({
    ownerId: uid,
    entityId: clampStr(e.entityId, FIELD_LIMITS.idMax),
    summary: clampStr(e.summary, FIELD_LIMITS.partnerSummaryMax),
    observedDate: clampStr(e.observedDate, FIELD_LIMITS.dateLabelMax),
    verificationStatus: e.verificationStatus,
  });
}

export function toBedrinCandidatePayload(
  uid: string,
  b: AppState['bedrinCandidates'][number]
) {
  return stripUndefined({
    ownerId: uid,
    title: clampStr(b.title, FIELD_LIMITS.taskTitleMax),
    reason: clampStr(b.reason, FIELD_LIMITS.projectShortMax),
    originalDeadline: b.originalDeadline ? clampStr(b.originalDeadline, 32) : undefined,
    projectId: b.projectId ?? null,
    addedToWeek: Boolean(b.addedToWeek),
  });
}

export function toSyncLogPayload(uid: string, l: SyncLog) {
  return stripUndefined({
    ownerId: uid,
    provider: l.provider,
    timestampLabel: clampStr(l.timestamp, FIELD_LIMITS.dateLabelMax),
    status: l.status,
    message: clampStr(l.message, FIELD_LIMITS.syncLogMessageMax),
  });
}

// Client-side invariant check mirroring firestore.rules Dirty Dozen protections
export function assertValidPayloadInvariant(
  entityType: 'task' | 'project' | 'stage' | 'financialRecord' | 'goal',
  docId: string,
  payload: Record<string, unknown>,
  authUid: string | null,
  emailVerified: boolean,
  existingProjectIds?: Set<string>
): { ok: true } | { ok: false; reason: string } {
  if (!authUid || !emailVerified) {
    return { ok: false, reason: 'PERMISSION_DENIED: Verified authentication required.' };
  }
  if (!isValidId(docId)) {
    return { ok: false, reason: 'PERMISSION_DENIED: Invalid document ID.' };
  }
  if (payload.ownerId !== authUid) {
    return { ok: false, reason: 'PERMISSION_DENIED: ownerId mismatch.' };
  }
  if (entityType === 'task') {
    const allowed = new Set([
      'ownerId', 'externalId', 'directionCode', 'title', 'description', 'nextStep', 'status',
      'projectId', 'stageId', 'assigneeId', 'creatorId', 'isFocus', 'isMainResult',
      'isPersonal', 'isNonUrgent', 'isClarificationTask', 'originalDeadline', 'updatedAtLabel',
      'plannedPeriod', 'plannedDay', 'actualCompletedAt', 'completionResult', 'waitingOn',
      'delayReason', 'expectedArtifact', 'expectedEffect', 'sharedResourceIds',
      'subtasks', 'dependencies', 'source', 'verificationStatus', 'history',
    ]);
    for (const k of Object.keys(payload)) {
      if (!allowed.has(k)) return { ok: false, reason: `PERMISSION_DENIED: Ghost field ${k}` };
    }
    if (typeof payload.title !== 'string' || payload.title.length === 0 || payload.title.length > FIELD_LIMITS.taskTitleMax) {
      return { ok: false, reason: 'PERMISSION_DENIED: Invalid task title length.' };
    }
    if (payload.projectId && existingProjectIds && !existingProjectIds.has(String(payload.projectId))) {
      return { ok: false, reason: 'PERMISSION_DENIED: Orphaned projectId reference.' };
    }
  }
  if (entityType === 'project') {
    if (Array.isArray(payload.blockers) && payload.blockers.length > FIELD_LIMITS.arraySmallMax) {
      return { ok: false, reason: 'PERMISSION_DENIED: Unbounded blockers array.' };
    }
  }
  if (entityType === 'stage') {
    if (!payload.projectId || (existingProjectIds && !existingProjectIds.has(String(payload.projectId)))) {
      return { ok: false, reason: 'PERMISSION_DENIED: Orphaned stage projectId.' };
    }
  }
  return { ok: true };
}
