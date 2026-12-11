import type {
  PortfolioCategory,
  ProjectStage,
  ProjectStatus,
  Task,
} from '../types/weekflow.js';
import { clampStr, FIELD_LIMITS } from './firestoreValidation.js';

export type ProjectAiMode = 'create' | 'edit';

export type ProjectAiAction = 'propose' | 'chat' | 'assemble' | 'refine' | 'speak';

export type ProjectAiWorkflowStep = 'discuss' | 'review' | 'confirm';

export type ProjectAiRiskLevel = 'low' | 'medium' | 'orange' | 'high';

export interface ProjectAiClarificationAnswer {
  question: string;
  answer: string;
}

export interface ProjectAiChatMessage {
  role: 'user' | 'assistant';
  text: string;
  source?: 'voice' | 'text';
}

export interface ProjectAiVoiceAudio {
  dataBase64: string;
  mimeType: string;
}

export interface ProjectAiAgreedBrief {
  titleHint: string;
  goal: string;
  horizon: string;
  constraints: string[];
  nextMove: string;
}

export interface ProjectAiPortfolioContextItem {
  id: string;
  name: string;
  portfolioCategory: PortfolioCategory;
  status: ProjectStatus;
  priority: number;
}

export interface ProjectAiDraftInput {
  name?: string;
  portfolioCategory?: PortfolioCategory;
  status?: ProjectStatus;
  priority?: number;
  purpose?: string;
  expectedOutcome?: string;
  currentState?: string;
  nearestResult?: string;
  nextStep?: string;
}

export interface ProjectAiCurrentProjectSnapshot {
  id: string;
  name: string;
  portfolioCategory: PortfolioCategory;
  status: ProjectStatus;
  priority: number;
  purpose: string;
  expectedOutcome: string;
  currentState: string;
  nearestResult: string;
  nextStep: string;
  blockers: string[];
  risks: { title: string; level: ProjectAiRiskLevel }[];
  stages: { title: string; status: ProjectStage['status']; verifiedResult?: string }[];
  openTasks: { title: string; status: Task['status']; nextStep?: string }[];
  decisions: { title: string; rationale: string }[];
}

export interface ProjectAiProposal {
  analysisSummary: string;
  name: string;
  portfolioCategory: PortfolioCategory;
  status: ProjectStatus;
  priority: number;
  purpose: string;
  expectedOutcome: string;
  currentState: string;
  nearestResult: string;
  nextStep: string;
  stages: string[];
  blockers: string[];
  risks: { title: string; level: ProjectAiRiskLevel }[];
  firstTasks: string[];
  blindSpots: string[];
  clarifyingQuestions: string[];
}

export interface ProjectAiRequest {
  action?: 'propose' | 'chat' | 'assemble' | 'refine';
  mode: ProjectAiMode;
  brief: string;
  draft?: ProjectAiDraftInput;
  project?: ProjectAiCurrentProjectSnapshot;
  portfolioContext?: ProjectAiPortfolioContextItem[];
  clarifications?: ProjectAiClarificationAnswer[];
  messages?: ProjectAiChatMessage[];
  agreedBrief?: ProjectAiAgreedBrief;
  audio?: ProjectAiVoiceAudio;
  currentProposal?: ProjectAiProposal;
  speakReply?: boolean;
  voiceName?: string;
}

export interface ProjectAiChatResult {
  transcript?: string;
  assistantReply: string;
  agreedBrief: ProjectAiAgreedBrief;
  openQuestions: string[];
  readyToAssemble: boolean;
  replyAudioBase64?: string;
  replyAudioMimeType?: string;
}

export interface ProjectAiRefineResult {
  transcript?: string;
  assistantReply: string;
  proposal: ProjectAiProposal;
  replyAudioBase64?: string;
  replyAudioMimeType?: string;
}

export interface ProjectAiSpeakRequest {
  text: string;
  voiceName?: string;
}

export type ProjectDiffFieldKey =
  | 'name'
  | 'portfolioCategory'
  | 'status'
  | 'priority'
  | 'purpose'
  | 'expectedOutcome'
  | 'currentState'
  | 'nearestResult'
  | 'nextStep';

export interface ProjectFieldDiffItem {
  key: ProjectDiffFieldKey;
  label: string;
  before: string;
  after: string;
}

const VALID_CATEGORIES = new Set<PortfolioCategory>(['strategic', 'operating', 'pilot', 'personal']);
const VALID_STATUSES = new Set<ProjectStatus>(['active', 'waiting', 'pilot', 'completed', 'later']);
const VALID_RISK_LEVELS = new Set<ProjectAiRiskLevel>(['low', 'medium', 'orange', 'high']);
const VALID_ACTIONS = new Set(['propose', 'chat', 'assemble', 'refine']);
const VALID_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
]);
const VALID_VOICE_NAMES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

const MAX_AUDIO_BASE64_LENGTH = 3_500_000;

export function normalizePortfolioCategory(
  val: unknown,
  fallback: PortfolioCategory = 'operating'
): PortfolioCategory {
  return typeof val === 'string' && VALID_CATEGORIES.has(val as PortfolioCategory)
    ? (val as PortfolioCategory)
    : fallback;
}

export function normalizeProjectStatus(
  val: unknown,
  fallback: ProjectStatus = 'active'
): ProjectStatus {
  return typeof val === 'string' && VALID_STATUSES.has(val as ProjectStatus)
    ? (val as ProjectStatus)
    : fallback;
}

export function normalizeRiskLevel(
  val: unknown,
  fallback: ProjectAiRiskLevel = 'medium'
): ProjectAiRiskLevel {
  return typeof val === 'string' && VALID_RISK_LEVELS.has(val as ProjectAiRiskLevel)
    ? (val as ProjectAiRiskLevel)
    : fallback;
}

export function normalizeAudioMimeType(rawMime: unknown): string | null {
  if (typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0]?.trim().toLowerCase();
  if (!base || !VALID_AUDIO_MIMES.has(base)) return null;
  return base === 'audio/x-wav' ? 'audio/wav' : base;
}

function dedupeCleanStrings(items: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const clean = clampStr(raw.trim().replace(/\s+/g, ' '), maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function parseOptionalAudio(rawAudio: unknown):
  | { ok: true; audio?: ProjectAiVoiceAudio }
  | { ok: false; error: string } {
  if (rawAudio === undefined || rawAudio === null) {
    return { ok: true, audio: undefined };
  }
  if (typeof rawAudio !== 'object') {
    return { ok: false, error: 'Некорректный формат аудиозаписи' };
  }
  const rec = rawAudio as Record<string, unknown>;
  const mimeType = normalizeAudioMimeType(rec.mimeType);
  if (!mimeType) {
    return { ok: false, error: 'Неподдерживаемый формат аудиозаписи' };
  }
  const rawData = typeof rec.dataBase64 === 'string' ? rec.dataBase64.trim() : '';
  if (!rawData) {
    return { ok: false, error: 'Голосовая запись пустая' };
  }
  if (rawData.length > MAX_AUDIO_BASE64_LENGTH) {
    return { ok: false, error: 'Голосовая запись слишком длинная (сократите до ~1–2 минут)' };
  }
  return {
    ok: true,
    audio: {
      dataBase64: rawData,
      mimeType,
    },
  };
}

export function sanitizeAgreedBrief(raw: unknown): ProjectAiAgreedBrief {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const strField = (k: string, maxLen: number) =>
    typeof obj[k] === 'string' ? clampStr(obj[k].trim().replace(/\s+/g, ' '), maxLen) : '';
  return {
    titleHint: strField('titleHint', FIELD_LIMITS.projectNameMax),
    goal: strField('goal', 500),
    horizon: strField('horizon', 240),
    constraints: dedupeCleanStrings(obj.constraints, 5, 220),
    nextMove: strField('nextMove', 300),
  };
}

export function validateProjectAiRequest(
  raw: unknown
): { ok: true; data: ProjectAiRequest } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Некорректное тело запроса' };
  }
  const body = raw as Record<string, unknown>;
  const actionRaw = typeof body.action === 'string' ? body.action : 'propose';
  if (!VALID_ACTIONS.has(actionRaw)) {
    return { ok: false, error: 'Неизвестное действие AI-архитектора' };
  }
  const action = actionRaw as 'propose' | 'chat' | 'assemble' | 'refine';

  const mode = body.mode;
  if (mode !== 'create' && mode !== 'edit') {
    return { ok: false, error: 'Режим запроса должен быть create или edit' };
  }

  const audioCheck = parseOptionalAudio(body.audio);
  if (!audioCheck.ok) {
    return { ok: false, error: audioCheck.error };
  }

  const rawBrief = typeof body.brief === 'string' ? body.brief.trim() : '';
  const draftObj =
    body.draft && typeof body.draft === 'object' ? (body.draft as Record<string, unknown>) : undefined;
  const draftName = draftObj && typeof draftObj.name === 'string' ? draftObj.name.trim() : '';

  const messages: ProjectAiChatMessage[] = Array.isArray(body.messages)
    ? body.messages
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .slice(-24)
        .map((m) => ({
          role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
          text: typeof m.text === 'string' ? clampStr(m.text.trim(), 1600) : '',
          source: (m.source === 'voice' ? 'voice' : 'text') as 'voice' | 'text',
        }))
        .filter((m) => m.text.length > 0)
    : [];

  const agreedBrief =
    body.agreedBrief && typeof body.agreedBrief === 'object'
      ? sanitizeAgreedBrief(body.agreedBrief)
      : undefined;

  if (action === 'propose') {
    if (mode === 'create' && !rawBrief && !draftName) {
      return { ok: false, error: 'Опишите идею или цель проекта перед анализом' };
    }
    if (mode === 'edit' && !rawBrief) {
      return { ok: false, error: 'Укажите, что именно нужно продумать или изменить в проекте' };
    }
  } else if (action === 'chat') {
    if (!rawBrief && !audioCheck.audio && messages.length === 0 && !(mode === 'create' && draftName)) {
      return { ok: false, error: 'Скажите или напишите, что вы хотите обсудить по проекту' };
    }
  } else if (action === 'assemble') {
    const hasBrief =
      Boolean(rawBrief) ||
      messages.length > 0 ||
      Boolean(agreedBrief?.goal) ||
      Boolean(agreedBrief?.titleHint) ||
      Boolean(mode === 'create' && draftName);
    if (!hasBrief) {
      return { ok: false, error: 'Сначала обсудите идею проекта хотя бы в одной реплике' };
    }
  } else if (action === 'refine') {
    if (!rawBrief && !audioCheck.audio) {
      return { ok: false, error: 'Скажите или напишите, что именно нужно скорректировать в плане' };
    }
    if (!body.currentProposal || typeof body.currentProposal !== 'object') {
      return { ok: false, error: 'Сначала сформируйте план проекта перед его корректировкой' };
    }
  }

  if (mode === 'edit' && (!body.project || typeof body.project !== 'object')) {
    return { ok: false, error: 'Не передана карточка проекта для доработки' };
  }

  const draft: ProjectAiDraftInput | undefined = draftObj
    ? {
        name: typeof draftObj.name === 'string' ? clampStr(draftObj.name.trim(), FIELD_LIMITS.projectNameMax) : undefined,
        portfolioCategory: draftObj.portfolioCategory
          ? normalizePortfolioCategory(draftObj.portfolioCategory)
          : undefined,
        status: draftObj.status ? normalizeProjectStatus(draftObj.status) : undefined,
        priority:
          typeof draftObj.priority === 'number' && Number.isFinite(draftObj.priority) && draftObj.priority > 0
            ? Math.min(99, Math.round(draftObj.priority))
            : undefined,
        purpose:
          typeof draftObj.purpose === 'string'
            ? clampStr(draftObj.purpose.trim(), FIELD_LIMITS.projectTextMax)
            : undefined,
        expectedOutcome:
          typeof draftObj.expectedOutcome === 'string'
            ? clampStr(draftObj.expectedOutcome.trim(), FIELD_LIMITS.projectTextMax)
            : undefined,
        currentState:
          typeof draftObj.currentState === 'string'
            ? clampStr(draftObj.currentState.trim(), FIELD_LIMITS.projectTextMax)
            : undefined,
        nearestResult:
          typeof draftObj.nearestResult === 'string'
            ? clampStr(draftObj.nearestResult.trim(), FIELD_LIMITS.projectShortMax)
            : undefined,
        nextStep:
          typeof draftObj.nextStep === 'string'
            ? clampStr(draftObj.nextStep.trim(), FIELD_LIMITS.projectShortMax)
            : undefined,
      }
    : undefined;

  let project: ProjectAiCurrentProjectSnapshot | undefined;
  if (mode === 'edit' && body.project && typeof body.project === 'object') {
    const p = body.project as Record<string, unknown>;
    const normalizedProject: ProjectAiCurrentProjectSnapshot = {
      id: typeof p.id === 'string' ? clampStr(p.id.trim(), FIELD_LIMITS.idMax) : '',
      name: typeof p.name === 'string' ? clampStr(p.name.trim(), FIELD_LIMITS.projectNameMax) : '',
      portfolioCategory: normalizePortfolioCategory(p.portfolioCategory),
      status: normalizeProjectStatus(p.status),
      priority:
        typeof p.priority === 'number' && Number.isFinite(p.priority) && p.priority > 0
          ? Math.min(99, Math.round(p.priority))
          : 1,
      purpose: typeof p.purpose === 'string' ? clampStr(p.purpose.trim(), FIELD_LIMITS.projectTextMax) : '',
      expectedOutcome:
        typeof p.expectedOutcome === 'string'
          ? clampStr(p.expectedOutcome.trim(), FIELD_LIMITS.projectTextMax)
          : '',
      currentState:
        typeof p.currentState === 'string'
          ? clampStr(p.currentState.trim(), FIELD_LIMITS.projectTextMax)
          : '',
      nearestResult:
        typeof p.nearestResult === 'string'
          ? clampStr(p.nearestResult.trim(), FIELD_LIMITS.projectShortMax)
          : '',
      nextStep:
        typeof p.nextStep === 'string' ? clampStr(p.nextStep.trim(), FIELD_LIMITS.projectShortMax) : '',
      blockers: dedupeCleanStrings(p.blockers, 15, 300),
      risks: Array.isArray(p.risks)
        ? p.risks
            .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
            .slice(0, 15)
            .map((r) => ({
              title: typeof r.title === 'string' ? clampStr(r.title.trim(), 240) : '',
              level: normalizeRiskLevel(r.level),
            }))
            .filter((r) => r.title.length > 0)
        : [],
      stages: Array.isArray(p.stages)
        ? p.stages
            .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
            .slice(0, 20)
            .map((s) => ({
              title: typeof s.title === 'string' ? clampStr(s.title.trim(), FIELD_LIMITS.stageTitleMax) : '',
              status: (
                s.status === 'pending' ||
                s.status === 'in_progress' ||
                s.status === 'done' ||
                s.status === 'blocked'
                  ? s.status
                  : 'pending'
              ) as ProjectStage['status'],
              verifiedResult:
                typeof s.verifiedResult === 'string'
                  ? clampStr(s.verifiedResult.trim(), FIELD_LIMITS.projectShortMax)
                  : undefined,
            }))
            .filter((s) => s.title.length > 0)
        : [],
      openTasks: Array.isArray(p.openTasks)
        ? p.openTasks
            .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
            .slice(0, 20)
            .map((t) => ({
              title: typeof t.title === 'string' ? clampStr(t.title.trim(), FIELD_LIMITS.taskTitleMax) : '',
              status: (
                t.status === 'inbox' ||
                t.status === 'today' ||
                t.status === 'in_progress' ||
                t.status === 'waiting' ||
                t.status === 'delegated' ||
                t.status === 'done' ||
                t.status === 'closed'
                  ? t.status
                  : 'in_progress'
              ) as Task['status'],
              nextStep:
                typeof t.nextStep === 'string'
                  ? clampStr(t.nextStep.trim(), FIELD_LIMITS.taskNextStepMax)
                  : undefined,
            }))
            .filter((t) => t.title.length > 0)
        : [],
      decisions: Array.isArray(p.decisions)
        ? p.decisions
            .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
            .slice(0, 12)
            .map((d) => ({
              title: typeof d.title === 'string' ? clampStr(d.title.trim(), FIELD_LIMITS.taskTitleMax) : '',
              rationale:
                typeof d.rationale === 'string'
                  ? clampStr(d.rationale.trim(), FIELD_LIMITS.decisionRationaleMax)
                  : '',
            }))
            .filter((d) => d.title.length > 0)
        : [],
    };
    if (!normalizedProject.name) {
      return { ok: false, error: 'Не указано название редактируемого проекта' };
    }
    project = normalizedProject;
  }

  const portfolioContext: ProjectAiPortfolioContextItem[] = Array.isArray(body.portfolioContext)
    ? body.portfolioContext
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 20)
        .map((item) => ({
          id: typeof item.id === 'string' ? clampStr(item.id.trim(), FIELD_LIMITS.idMax) : '',
          name: typeof item.name === 'string' ? clampStr(item.name.trim(), FIELD_LIMITS.projectNameMax) : '',
          portfolioCategory: normalizePortfolioCategory(item.portfolioCategory),
          status: normalizeProjectStatus(item.status),
          priority:
            typeof item.priority === 'number' && Number.isFinite(item.priority) && item.priority > 0
              ? Math.round(item.priority)
              : 1,
        }))
        .filter((item) => item.name.length > 0)
    : [];

  const clarifications: ProjectAiClarificationAnswer[] = Array.isArray(body.clarifications)
    ? body.clarifications
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .slice(0, 6)
        .map((c) => ({
          question: typeof c.question === 'string' ? clampStr(c.question.trim(), 300) : '',
          answer: typeof c.answer === 'string' ? clampStr(c.answer.trim(), 600) : '',
        }))
        .filter((c) => c.question.length > 0 && c.answer.length > 0)
    : [];

  const currentProposal =
    body.currentProposal && typeof body.currentProposal === 'object'
      ? sanitizeProjectAiProposal(body.currentProposal)
      : undefined;

  const voiceRaw = typeof body.voiceName === 'string' ? body.voiceName.trim() : 'Kore';
  const voiceName = VALID_VOICE_NAMES.has(voiceRaw) ? voiceRaw : 'Kore';

  return {
    ok: true,
    data: {
      action,
      mode,
      brief: clampStr(rawBrief, 2500),
      draft,
      project,
      portfolioContext,
      clarifications,
      messages: messages.length > 0 ? messages : undefined,
      agreedBrief,
      audio: audioCheck.audio,
      currentProposal,
      speakReply: Boolean(body.speakReply),
      voiceName,
    },
  };
}

export function validateProjectAiSpeakRequest(
  raw: unknown
): { ok: true; data: ProjectAiSpeakRequest } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Некорректное тело запроса озвучки' };
  }
  const body = raw as Record<string, unknown>;
  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    return { ok: false, error: 'Нет текста для озвучки' };
  }
  const voiceRaw = typeof body.voiceName === 'string' ? body.voiceName.trim() : 'Kore';
  const voiceName = VALID_VOICE_NAMES.has(voiceRaw) ? voiceRaw : 'Kore';
  return {
    ok: true,
    data: {
      text: clampStr(rawText.replace(/\s+/g, ' '), 1200),
      voiceName,
    },
  };
}

export function sanitizeProjectAiProposal(
  raw: unknown,
  fallback?: Partial<ProjectAiProposal>
): ProjectAiProposal {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const str = (key: keyof ProjectAiProposal, maxLen: number, fb = ''): string => {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return clampStr(val.trim(), maxLen);
    }
    return clampStr(fb, maxLen);
  };

  const rawPriority = Number(obj.priority);
  const priority =
    Number.isFinite(rawPriority) && rawPriority >= 1
      ? Math.min(99, Math.round(rawPriority))
      : fallback?.priority && fallback.priority >= 1
        ? fallback.priority
        : 1;

  const rawRisks = Array.isArray(obj.risks) ? obj.risks : [];
  const seenRiskTitles = new Set<string>();
  const risks: { title: string; level: ProjectAiRiskLevel }[] = [];
  for (const item of rawRisks) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? clampStr(rec.title.trim().replace(/\s+/g, ' '), 240) : '';
    if (!title) continue;
    const key = title.toLowerCase();
    if (seenRiskTitles.has(key)) continue;
    seenRiskTitles.add(key);
    risks.push({
      title,
      level: normalizeRiskLevel(rec.level, 'medium'),
    });
    if (risks.length >= 5) break;
  }

  return {
    analysisSummary: str(
      'analysisSummary',
      1200,
      fallback?.analysisSummary ?? 'Проект структурирован для работы в контуре.'
    ),
    name: str('name', FIELD_LIMITS.projectNameMax, fallback?.name ?? 'Новый проект'),
    portfolioCategory: normalizePortfolioCategory(
      obj.portfolioCategory,
      fallback?.portfolioCategory ?? 'operating'
    ),
    status: normalizeProjectStatus(obj.status, fallback?.status ?? 'active'),
    priority,
    purpose: str('purpose', FIELD_LIMITS.projectTextMax, fallback?.purpose ?? ''),
    expectedOutcome: str('expectedOutcome', FIELD_LIMITS.projectTextMax, fallback?.expectedOutcome ?? ''),
    currentState: str(
      'currentState',
      FIELD_LIMITS.projectTextMax,
      fallback?.currentState ?? 'Начальная проработка контура проекта'
    ),
    nearestResult: str('nearestResult', FIELD_LIMITS.projectShortMax, fallback?.nearestResult ?? ''),
    nextStep: str('nextStep', FIELD_LIMITS.projectShortMax, fallback?.nextStep ?? ''),
    stages: dedupeCleanStrings(obj.stages, 6, FIELD_LIMITS.stageTitleMax),
    blockers: dedupeCleanStrings(obj.blockers, 5, 280),
    risks,
    firstTasks: dedupeCleanStrings(obj.firstTasks, 5, FIELD_LIMITS.taskTitleMax),
    blindSpots: dedupeCleanStrings(obj.blindSpots, 4, 280),
    clarifyingQuestions: dedupeCleanStrings(obj.clarifyingQuestions, 3, 240),
  };
}

export function sanitizeProjectAiChatResult(
  raw: unknown,
  fallbackBrief?: ProjectAiAgreedBrief,
  transcript?: string
): ProjectAiChatResult {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawBrief =
    obj.agreedBrief && typeof obj.agreedBrief === 'object' ? obj.agreedBrief : fallbackBrief;
  const agreedBrief = sanitizeAgreedBrief(rawBrief);
  const replyRaw =
    typeof obj.assistantReply === 'string' && obj.assistantReply.trim().length > 0
      ? obj.assistantReply.trim()
      : 'Понял вводные. Что ещё важно учесть по срокам, бюджету или ожидаемому результату?';

  return {
    ...(transcript ? { transcript: clampStr(transcript.trim(), 2500) } : {}),
    assistantReply: clampStr(replyRaw, 1600),
    agreedBrief,
    openQuestions: dedupeCleanStrings(obj.openQuestions, 3, 200),
    readyToAssemble: Boolean(obj.readyToAssemble),
  };
}

export function sanitizeProjectAiRefineResult(
  raw: unknown,
  fallbackProposal?: Partial<ProjectAiProposal>,
  transcript?: string
): ProjectAiRefineResult {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const proposal = sanitizeProjectAiProposal(obj.proposal ?? obj, fallbackProposal);
  const replyRaw =
    typeof obj.assistantReply === 'string' && obj.assistantReply.trim().length > 0
      ? obj.assistantReply.trim()
      : 'Внёс запрошенную корректировку в план проекта.';

  return {
    ...(transcript ? { transcript: clampStr(transcript.trim(), 2500) } : {}),
    assistantReply: clampStr(replyRaw, 1200),
    proposal,
  };
}

const CATEGORY_TEXT: Record<PortfolioCategory, string> = {
  strategic: 'Стратегический',
  operating: 'Действующее направление',
  pilot: 'Пилот',
  personal: 'Личное',
};

const STATUS_TEXT: Record<ProjectStatus, string> = {
  active: 'Активен',
  waiting: 'На паузе / ожидание',
  pilot: 'Пилот',
  completed: 'Завершён',
  later: 'На потом',
};

export function buildProjectFieldDiff(
  current: Pick<
    ProjectAiCurrentProjectSnapshot,
    | 'name'
    | 'portfolioCategory'
    | 'status'
    | 'priority'
    | 'purpose'
    | 'expectedOutcome'
    | 'currentState'
    | 'nearestResult'
    | 'nextStep'
  >,
  proposal: ProjectAiProposal
): ProjectFieldDiffItem[] {
  const diffs: ProjectFieldDiffItem[] = [];

  if (proposal.name && proposal.name !== current.name) {
    diffs.push({ key: 'name', label: 'Название', before: current.name, after: proposal.name });
  }
  if (proposal.portfolioCategory !== current.portfolioCategory) {
    diffs.push({
      key: 'portfolioCategory',
      label: 'Категория портфеля',
      before: CATEGORY_TEXT[current.portfolioCategory],
      after: CATEGORY_TEXT[proposal.portfolioCategory],
    });
  }
  if (proposal.status !== current.status) {
    diffs.push({
      key: 'status',
      label: 'Статус',
      before: STATUS_TEXT[current.status],
      after: STATUS_TEXT[proposal.status],
    });
  }
  if (proposal.priority !== current.priority) {
    diffs.push({
      key: 'priority',
      label: 'Приоритет',
      before: `№${current.priority}`,
      after: `№${proposal.priority}`,
    });
  }
  if (proposal.purpose && proposal.purpose !== current.purpose) {
    diffs.push({
      key: 'purpose',
      label: 'Зачем проект (суть и цель)',
      before: current.purpose || '—',
      after: proposal.purpose,
    });
  }
  if (proposal.expectedOutcome && proposal.expectedOutcome !== current.expectedOutcome) {
    diffs.push({
      key: 'expectedOutcome',
      label: 'Ожидаемый измеримый результат',
      before: current.expectedOutcome || '—',
      after: proposal.expectedOutcome,
    });
  }
  if (proposal.currentState && proposal.currentState !== current.currentState) {
    diffs.push({
      key: 'currentState',
      label: 'Текущее состояние',
      before: current.currentState || '—',
      after: proposal.currentState,
    });
  }
  if (proposal.nearestResult && proposal.nearestResult !== current.nearestResult) {
    diffs.push({
      key: 'nearestResult',
      label: 'Ближайший результат',
      before: current.nearestResult || '—',
      after: proposal.nearestResult,
    });
  }
  if (proposal.nextStep && proposal.nextStep !== current.nextStep) {
    diffs.push({
      key: 'nextStep',
      label: 'Ближайший шаг',
      before: current.nextStep || '—',
      after: proposal.nextStep,
    });
  }

  return diffs;
}
