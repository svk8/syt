import { InboxItem, Project, Task } from '../types/weekflow';
import { formatTodayShortRu } from './dateUtils';
import { clampStr, FIELD_LIMITS } from './firestoreValidation';

export interface YouGileUser {
  id: string;
  realName?: string;
  name?: string;
  email?: string;
}

export interface YouGileBoard {
  id: string;
  title?: string;
}

export interface YouGileColumn {
  id: string;
  title?: string;
  boardId?: string;
}

export interface YouGileTaskRaw {
  id: string;
  idTaskCommon?: string;
  title?: string;
  description?: string;
  columnId?: string;
  createdBy?: string;
  assigned?: string[];
  timestamp?: number;
  completed?: boolean;
  archived?: boolean;
  deleted?: boolean;
  deadline?: {
    deadline?: number | string;
    startDate?: number | string;
    deleted?: boolean;
  };
}

function parseYouGileTimestampMs(val: number | string | undefined): number | null {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val <= 0) return null;
    return val < 1e12 ? val * 1000 : val;
  }
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num <= 0) return null;
    return num < 1e12 ? num * 1000 : num;
  }
  const ruMatch = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (ruMatch) {
    return new Date(Number(ruMatch[3]), Number(ruMatch[2]) - 1, Number(ruMatch[1])).getTime();
  }
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Excludes tasks whose deadline is more than 1 calendar month away (past or future),
 * while strictly keeping tasks that have no deadline ("без срока").
 */
export function isWithinOneMonthDeadline(
  deadlineObj: YouGileTaskRaw['deadline'],
  nowMs = Date.now()
): boolean {
  if (!deadlineObj || deadlineObj.deleted || deadlineObj.deadline === undefined || deadlineObj.deadline === null || deadlineObj.deadline === '') {
    return true;
  }
  const dlMs = parseYouGileTimestampMs(deadlineObj.deadline);
  if (dlMs === null) return true;

  const minBound = new Date(nowMs);
  minBound.setHours(0, 0, 0, 0);
  minBound.setMonth(minBound.getMonth() - 1);

  const maxBound = new Date(nowMs);
  maxBound.setHours(23, 59, 59, 999);
  maxBound.setMonth(maxBound.getMonth() + 1);

  return dlMs >= minBound.getTime() && dlMs <= maxBound.getTime();
}

export function isYouGileInboxItemWithinOneMonth(item: InboxItem, nowMs = Date.now()): boolean {
  if (item.source !== 'yougile_bedrin') return true;
  const note = item.suggestedNextStep || '';
  const match = note.match(/Дедлайн:\s*(\d{2}\.\d{2}\.\d{4})/);
  if (!match) return true;
  return isWithinOneMonthDeadline({ deadline: match[1] }, nowMs);
}

export interface YouGileSyncResult {
  companyBoardCount: number;
  totalTasksScanned: number;
  bedrinFound: boolean;
  bedrinUserName: string | null;
  matchedTasksCount: number;
  newInboxItems: InboxItem[];
  closedInboxIds: string[];
  completedTaskIds: string[];
}

function extractList<T>(payload: unknown): { items: T[]; hasNext: boolean } {
  if (Array.isArray(payload)) {
    return { items: payload as T[], hasNext: false };
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as { content?: unknown; paging?: { next?: boolean } };
    if (Array.isArray(obj.content)) {
      return {
        items: obj.content as T[],
        hasNext: Boolean(obj.paging?.next),
      };
    }
  }
  return { items: [], hasNext: false };
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatYouGileDate(ts: number | string | undefined): string {
  if (!ts) return formatTodayShortRu();
  const dt = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(dt.getTime())) return formatTodayShortRu();
  return `${String(dt.getDate()).padStart(2, '0')}.${String(dt.getMonth() + 1).padStart(2, '0')}.${dt.getFullYear()}`;
}

export function buildYouGileInboxId(externalTaskId: string): string {
  const safe = externalTaskId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'yg';
  return `inb-yg-${safe}`;
}

export function extractYouGileExternalIdFromInboxId(inboxId: string): string | null {
  if (!inboxId || !inboxId.startsWith('inb-yg-')) return null;
  const raw = inboxId.slice('inb-yg-'.length).trim();
  return /^[a-zA-Z0-9_-]{1,128}$/.test(raw) ? raw : null;
}

export function getYouGileTaskUrl(externalId?: string | null): string | null {
  if (!externalId) return null;
  const clean = externalId.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(clean)) return null;
  return `https://www.yougile.com/team/tasks/${encodeURIComponent(clean)}`;
}

export function reconcileYouGileRemotes(params: {
  rawTasks: YouGileTaskRaw[];
  existingInbox: InboxItem[];
  existingTasks: Task[];
}): { closedInboxIds: string[]; completedTaskIds: string[] } {
  const { rawTasks, existingInbox, existingTasks } = params;
  const closedRemoteIds = new Set<string>();

  for (const t of rawTasks) {
    if (!t || !t.id) continue;
    if (t.completed || t.archived || t.deleted) {
      closedRemoteIds.add(t.id);
    }
  }

  const closedInboxIds: string[] = [];
  for (const item of existingInbox) {
    if (item.source !== 'yougile_bedrin' && item.source !== 'yougile') continue;
    const extId = extractYouGileExternalIdFromInboxId(item.id);
    if (extId && closedRemoteIds.has(extId)) {
      closedInboxIds.push(item.id);
    }
  }

  const completedTaskIds: string[] = [];
  for (const task of existingTasks) {
    if (task.status === 'done' || task.status === 'closed') continue;
    if (task.externalId && closedRemoteIds.has(task.externalId)) {
      completedTaskIds.push(task.id);
    }
  }

  return { closedInboxIds, completedTaskIds };
}

export function extractYouGileTasksFromBedrin(params: {
  rawTasks: YouGileTaskRaw[];
  users: YouGileUser[];
  boards: YouGileBoard[];
  columns: YouGileColumn[];
  projects: Project[];
  existingInbox: InboxItem[];
  existingTasks: Task[];
  dismissedIds: Set<string>;
  ownerEmail?: string;
  nowMs?: number;
}): Omit<YouGileSyncResult, 'companyBoardCount'> {
  const {
    rawTasks,
    users,
    boards,
    columns,
    projects,
    existingInbox,
    existingTasks,
    dismissedIds,
    ownerEmail,
    nowMs = Date.now(),
  } = params;

  const bedrinUsers = users.filter((u) => {
    const haystack = `${u.realName ?? ''} ${u.name ?? ''} ${u.email ?? ''}`.toLowerCase();
    return haystack.includes('бедрин') || haystack.includes('bedrin');
  });
  const bedrinUserIds = new Set(bedrinUsers.map((u) => u.id));
  const bedrinUserName =
    bedrinUsers[0]?.realName || bedrinUsers[0]?.name || (bedrinUsers[0] ? 'Андрей Бедрин' : null);

  const normalizedOwnerEmail = (ownerEmail || '').trim().toLowerCase();
  const currentUser = normalizedOwnerEmail
    ? users.find((u) => (u.email || '').trim().toLowerCase() === normalizedOwnerEmail)
    : undefined;

  const colMap = new Map(columns.map((c) => [c.id, c]));
  const boardMap = new Map(boards.map((b) => [b.id, b]));

  const existingInboxIds = new Set(existingInbox.map((i) => i.id));
  const existingExternalTaskIds = new Set(
    existingTasks.map((t) => t.externalId).filter((id): id is string => Boolean(id))
  );

  const matchedTasks = rawTasks.filter((t) => {
    if (!t || !t.id || t.deleted || t.archived || t.completed) return false;
    if (!bedrinUserIds.has(t.createdBy ?? '')) return false;
    if (!isWithinOneMonthDeadline(t.deadline, nowMs)) return false;

    // On /team/my-tasks, tasks are assigned to current user (or unassigned on shared personal board)
    if (currentUser && Array.isArray(t.assigned) && t.assigned.length > 0) {
      return t.assigned.includes(currentUser.id);
    }
    return true;
  });

  // Newest first so latest tasks land at the top of Stream
  const sorted = [...matchedTasks].sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));

  const newInboxItems: InboxItem[] = [];
  for (const t of sorted) {
    const inboxId = buildYouGileInboxId(t.id);
    if (
      existingInboxIds.has(inboxId) ||
      existingExternalTaskIds.has(t.id) ||
      dismissedIds.has(inboxId) ||
      dismissedIds.has(t.id)
    ) {
      continue;
    }

    const col = t.columnId ? colMap.get(t.columnId) : undefined;
    const board = col?.boardId ? boardMap.get(col.boardId) : undefined;
    const cleanTitle = (t.title || 'Задача из YouGile').trim();
    const codePrefix = t.idTaskCommon ? `[${t.idTaskCommon}] ` : '';
    const locationParts = [board?.title, col?.title].filter(Boolean).join(' · ');

    const rawText = clampStr(
      `${codePrefix}${cleanTitle}${locationParts ? ` (${locationParts})` : ''}`,
      FIELD_LIMITS.inboxRawTextMax
    );

    const cleanDesc = t.description ? stripHtmlTags(t.description) : '';
    const parsedDlMs = t.deadline && !t.deadline.deleted ? parseYouGileTimestampMs(t.deadline.deadline) : null;
    const deadlineText = parsedDlMs !== null
      ? `Дедлайн: ${formatYouGileDate(parsedDlMs)}`
      : '';
    const nextStepText = [
      `От: ${bedrinUserName || 'А. Бедрин'} (YouGile)`,
      deadlineText,
      cleanDesc,
    ]
      .filter(Boolean)
      .join(' · ');

    const matchedProject = board?.title
      ? projects.find(
          (p) =>
            p.name.toLowerCase().includes(board.title!.toLowerCase()) ||
            board.title!.toLowerCase().includes(p.name.toLowerCase())
        )
      : undefined;

    newInboxItems.push({
      id: inboxId,
      rawText,
      itemType: 'assignment',
      suggestedProjectId: matchedProject?.id ?? null,
      suggestedNextStep: clampStr(nextStepText, FIELD_LIMITS.taskNoteMax),
      isLater: false,
      createdAt: formatYouGileDate(t.timestamp),
      source: 'yougile_bedrin',
    });
  }

  const { closedInboxIds, completedTaskIds } = reconcileYouGileRemotes({
    rawTasks,
    existingInbox,
    existingTasks,
  });

  return {
    totalTasksScanned: rawTasks.length,
    bedrinFound: bedrinUserIds.size > 0,
    bedrinUserName,
    matchedTasksCount: matchedTasks.length,
    newInboxItems,
    closedInboxIds,
    completedTaskIds,
  };
}

async function yougileGet(token: string, path: string): Promise<Response> {
  return fetch(`/api/yougile${path}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
}

async function fetchPaginatedYouGileList<T>(token: string, endpoint: string, maxPages = 15): Promise<T[]> {
  const all: T[] = [];
  const limit = 100;
  let offset = 0;

  for (let page = 0; page < maxPages; page += 1) {
    const sep = endpoint.includes('?') ? '&' : '?';
    const res = await yougileGet(token, `${endpoint}${sep}limit=${limit}&offset=${offset}`);
    if (!res.ok) {
      if (page === 0) {
        throw new Error(`HTTP_${res.status}`);
      }
      break;
    }
    const json = await res.json();
    const { items, hasNext } = extractList<T>(json);
    all.push(...items);
    if (!hasNext || items.length < limit) break;
    offset += limit;
  }

  return all;
}

export async function syncYouGileBedrinTasks(params: {
  token: string;
  projects: Project[];
  existingInbox: InboxItem[];
  existingTasks: Task[];
  dismissedIds: Set<string>;
  ownerEmail?: string;
  nowMs?: number;
}): Promise<YouGileSyncResult> {
  const cleanToken = params.token.trim();
  if (!cleanToken) {
    throw new Error('Введите API-токен YouGile для проверки подключения.');
  }

  // 1. Verify token & fetch boards
  const boardsRes = await yougileGet(cleanToken, '/boards?limit=100');
  if (!boardsRes.ok) {
    if (boardsRes.status === 401 || boardsRes.status === 403) {
      throw new Error('Токен YouGile недействителен или у него отозваны права.');
    }
    if (boardsRes.status === 404) {
      throw new Error('Токен не распознан либо конечная точка YouGile недоступна.');
    }
    throw new Error(`Ошибка сервиса YouGile (код ${boardsRes.status}).`);
  }
  const boardsJson = await boardsRes.json();
  const { items: boards } = extractList<YouGileBoard>(boardsJson);

  // 2. Fetch users & columns in parallel (non-fatal if columns fail)
  const [users, columns] = await Promise.all([
    fetchPaginatedYouGileList<YouGileUser>(cleanToken, '/users', 5).catch(() => []),
    fetchPaginatedYouGileList<YouGileColumn>(cleanToken, '/columns', 10).catch(() => []),
  ]);

  // 3. Fetch tasks via /task-list (primary YouGile v2 endpoint), falling back to /tasks
  let rawTasks: YouGileTaskRaw[] = [];
  try {
    rawTasks = await fetchPaginatedYouGileList<YouGileTaskRaw>(cleanToken, '/task-list', 20);
  } catch (err) {
    if (err instanceof Error && err.message === 'HTTP_404') {
      rawTasks = await fetchPaginatedYouGileList<YouGileTaskRaw>(cleanToken, '/tasks', 20);
    } else {
      throw err;
    }
  }

  const extracted = extractYouGileTasksFromBedrin({
    rawTasks,
    users,
    boards,
    columns,
    projects: params.projects,
    existingInbox: params.existingInbox,
    existingTasks: params.existingTasks,
    dismissedIds: params.dismissedIds,
    ownerEmail: params.ownerEmail,
    nowMs: params.nowMs,
  });

  return {
    companyBoardCount: boards.length,
    ...extracted,
  };
}

export async function completeTaskInYouGile(
  token: string,
  externalId: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanToken = token.trim();
  const cleanId = externalId.trim();
  if (!cleanToken) {
    return { ok: false, error: 'Токен YouGile не настроен.' };
  }
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
    return { ok: false, error: 'Некорректный ID задачи YouGile.' };
  }

  try {
    const res = await fetch(`/api/yougile/tasks/${encodeURIComponent(cleanId)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ completed: true }),
    });
    if (!res.ok) {
      return { ok: false, error: `YouGile вернул HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Сетевая ошибка при обновлении YouGile',
    };
  }
}
