export type DataSource =
  | 'user'
  | 'yougile'
  | 'yougile_bedrin'
  | 'google_calendar'
  | 'voice_parsed'
  | 'initial_context';

export type VerificationStatus =
  | 'confirmed'
  | 'agreement'
  | 'hypothesis'
  | 'needs_update'
  | 'missing';

export type VisibilityScope = 'private' | 'business';

export type PortfolioCategory =
  | 'strategic'
  | 'operating'
  | 'pilot'
  | 'personal';

export type ProjectStatus =
  | 'active'
  | 'waiting'
  | 'pilot'
  | 'completed'
  | 'later';

export type TaskStatus =
  | 'inbox'
  | 'today'
  | 'in_progress'
  | 'waiting'
  | 'delegated'
  | 'done'
  | 'closed';

export type PlannedPeriod =
  | 'today'
  | 'this_week'
  | 'next_week'
  | 'unscheduled';

export type WeekDayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type InboxItemType =
  | 'task'
  | 'idea'
  | 'assignment'
  | 'question'
  | 'promise'
  | 'meeting'
  | 'commitment';

export type FinanceStageType = 'forecast' | 'agreement' | 'accrual' | 'actual';

export type FinanceDirection = 'income' | 'expense' | 'savings' | 'capital' | 'obligation';

export interface ReminderPreferences {
  enabled: boolean;
  meetingLeadMinutes: number[];
  notifyNewBedrinTasks: boolean;
  notifyWeeklyReviewDay: boolean;
  notifyTaskDeadlines?: boolean;
  notifyNextWeekPlan?: boolean;
  notifyStaleWaiting?: boolean;
  notifyMorningBriefing?: boolean;
  morningBriefingTime?: string;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
}

export interface IntegrationSecrets {
  yougileToken: string;
  gcalUrl: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  reviewDay: WeekDayKey;
  workingDays: WeekDayKey[];
  privateAmountsHidden: boolean;
  reminders?: ReminderPreferences;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  horizon: string;
  targetAmount: number | null;
  currency: string;
  scope: 'private';
  focusAreas: string[];
  verificationStatus: VerificationStatus;
}

export interface ProjectStage {
  id: string;
  projectId: string;
  code?: string;
  title: string;
  description?: string;
  status: 'pending' | 'in_progress' | 'done' | 'blocked';
  order: number;
  ownerName?: string;
  expectedArtifact?: string;
  isCriticalPath?: boolean;
  sharedResourceIds?: string[];
  dependsOnCodes?: string[];
  verificationStatus?: VerificationStatus;
  verifiedResult?: string;
}

export interface ProjectModelOption {
  id: string;
  title: string;
  jurisdiction: string;
  architecture: string;
  partnersLabel: string;
  constraints: string;
  status: 'candidate' | 'selected' | 'rejected';
  verificationStatus: VerificationStatus;
}

export interface ProjectCorporateEntity {
  id: string;
  name: string;
  contour: string;
  riskTag?: string;
  statusLabel: string;
  verificationStatus: VerificationStatus;
}

export interface PilotConfig {
  durationLabel: string;
  checkpointLabel: string;
  startLabel: string;
  teamMembers: string[];
  products: string[];
  budgetLimitRub: number;
  hypotheses: {
    id: string;
    label: string;
    status: 'pending' | 'confirmed' | 'rejected';
    note: string;
  }[];
  economicNotes: {
    label: string;
    value: string;
    verificationStatus: VerificationStatus;
  }[];
  decision?: 'scale' | 'change_model' | 'continue' | 'stop';
}

export interface Project {
  id: string;
  code?: string;
  name: string;
  portfolioCategory: PortfolioCategory;
  priority: number;
  status: ProjectStatus;
  purpose: string;
  expectedOutcome: string;
  currentState: string;
  nearestResult: string;
  nextStep: string;
  criticalPath?: string;
  blockers: string[];
  partnerIds: string[];
  sharedResourceIds?: string[];
  risks: {
    id: string;
    title: string;
    level: 'low' | 'medium' | 'orange' | 'high';
    observedDate?: string;
    verificationStatus: VerificationStatus;
  }[];
  economicsSummary: {
    label: string;
    value: string;
    verificationStatus: VerificationStatus;
  }[];
  modelOptions?: ProjectModelOption[];
  corporateEntities?: ProjectCorporateEntity[];
  publicConstraints?: string[];
  verificationStatus: VerificationStatus;
  visibilityScope: VisibilityScope;
  pilotConfig?: PilotConfig;
  source: DataSource;
}

export interface Subtask {
  id: string;
  title: string;
  isDone: boolean;
}

export interface TaskHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  note?: string;
}

export interface Task {
  id: string;
  externalId?: string;
  directionCode?: string;
  title: string;
  description?: string;
  nextStep?: string;
  status: TaskStatus;
  projectId: string | null;
  stageId?: string;
  assigneeId: string;
  creatorId: string;
  isFocus?: boolean;
  isMainResult?: boolean;
  isPersonal?: boolean;
  isNonUrgent?: boolean;
  isClarificationTask?: boolean;
  originalDeadline?: string;
  updatedAtLabel?: string;
  plannedPeriod: PlannedPeriod;
  plannedDay?: WeekDayKey;
  actualCompletedAt?: string;
  completionResult?: string;
  waitingOn?: string;
  delayReason?: string;
  expectedArtifact?: string;
  expectedEffect?: string;
  sharedResourceIds?: string[];
  subtasks: Subtask[];
  dependencies: string[];
  source: DataSource;
  verificationStatus: VerificationStatus;
  history: TaskHistoryEntry[];
}

export interface Person {
  id: string;
  name: string;
  role: string;
  phone?: string;
  telegram?: string;
  isOwner?: boolean;
  externalUserId?: string;
}

export interface Partner {
  id: string;
  name: string;
  kind: 'broker' | 'bank' | 'payment_provider' | 'counterparty';
  summary: string;
  projectIds: string[];
  constraints?: string;
  verificationStatus: VerificationStatus;
}

export type EventType = 'meeting' | 'call' | 'messenger' | 'note';

export interface Meeting {
  id: string;
  externalEventId?: string;
  title: string;
  dateLabel: string;
  dayKey: WeekDayKey;
  startTime: string;
  durationMinutes: number;
  participants: string[];
  location?: string;
  meetingUrl?: string;
  projectId: string | null;
  agenda: string;
  notes: string;
  decisions: string[];
  commitmentsDraft: {
    id: string;
    text: string;
    assigneeName: string;
    convertedToTaskId?: string;
  }[];
  source: DataSource;
  eventType?: EventType;
  reminderMinutes?: number | null;
}

export type CalendarEvent = Meeting;

export interface Commitment {
  id: string;
  title: string;
  taskId?: string;
  meetingId?: string;
  projectId: string | null;
  ownerName: string;
  expectedResult: string;
  dueLabel?: string;
  status: 'open' | 'waiting' | 'verified' | 'closed';
  delayReason?: string;
  source: DataSource;
}

export interface Dependency {
  id: string;
  taskId?: string;
  projectId: string | null;
  waitingOn: string;
  expectedArtifact: string;
  requestedAt: string;
  status: 'waiting' | 'received';
}

export interface FinancialRecord {
  id: string;
  amount: number;
  currency: string;
  date: string;
  category: string;
  direction: FinanceDirection;
  projectId: string | null;
  contour: 'personal' | 'business';
  stageType: FinanceStageType;
  source: DataSource;
  isConfirmed: boolean;
  note?: string;
}

export interface ResultRecord {
  id: string;
  title: string;
  periodType: 'day' | 'week' | 'stage';
  projectId: string | null;
  date: string;
  evidenceNote?: string;
}

export interface InboxItem {
  id: string;
  rawText: string;
  itemType: InboxItemType;
  suggestedProjectId: string | null;
  suggestedNextStep?: string;
  suggestedPeriod?: PlannedPeriod;
  suggestedDay?: WeekDayKey;
  isLater: boolean;
  createdAt: string;
  source: DataSource;
}

export interface WeeklyReview {
  id: string;
  weekLabel: string;
  completedAt?: string;
  currentWeekResults?: string[];
  nextWeekLabel?: string;
  planApprovedAt?: string;
  nextWeekResults: string[];
  bedrinApprovedIds: string[];
}

export interface IntegrationState {
  provider: 'yougile' | 'google_calendar';
  title: string;
  status: 'disconnected' | 'connected';
  note: string;
  lastCheckedAt?: string;
  targetStructure?: string;
}

export interface SyncLog {
  id: string;
  provider: 'yougile' | 'google_calendar' | 'backup';
  timestamp: string;
  status: 'info' | 'warning' | 'error' | 'ok';
  message: string;
}

export interface Decision {
  id: string;
  projectId: string | null;
  title: string;
  rationale: string;
  decidedAt: string;
  verificationStatus: VerificationStatus;
}

export interface Evidence {
  id: string;
  entityId: string;
  summary: string;
  observedDate: string;
  verificationStatus: VerificationStatus;
}

export interface VoiceProposalItem {
  id: string;
  selected: boolean;
  kind: 'task' | 'meeting' | 'project_note' | 'idea_later' | 'delegation' | 'reschedule';
  title: string;
  projectId: string | null;
  dayKey?: WeekDayKey;
  plannedPeriod: PlannedPeriod;
  startTime?: string;
  assigneeName?: string;
  rescheduleFromDay?: WeekDayKey;
  rescheduleToDay?: WeekDayKey;
  onlyNonUrgent?: boolean;
  affectedTaskIds?: string[];
  rationale: string;
}

export interface AppState {
  isAuthenticated: boolean;
  user: User;
  goal: Goal;
  projects: Project[];
  stages: ProjectStage[];
  tasks: Task[];
  people: Person[];
  partners: Partner[];
  meetings: Meeting[];
  commitments: Commitment[];
  dependencies: Dependency[];
  financialRecords: FinancialRecord[];
  financeCurrencies: string[];
  financeIncomeCategories: string[];
  financeExpenseCategories: string[];
  results: ResultRecord[];
  inbox: InboxItem[];
  weeklyReview: WeeklyReview;
  integrations: IntegrationState[];
  syncLogs: SyncLog[];
  decisions: Decision[];
  evidence: Evidence[];
  bedrinCandidates: {
    id: string;
    title: string;
    reason: string;
    originalDeadline?: string;
    projectId: string | null;
    addedToWeek: boolean;
  }[];
}
