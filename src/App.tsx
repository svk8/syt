import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  CalendarDays,
  CheckCircle2,
  FolderKanban,
  Inbox,
  Lock,
  LogOut,
  Mic,
  Moon,
  Plug,
  SlidersHorizontal,
  Sun,
  Target,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BRAND_VARIANTS, BrandLogo, BrandVariant } from './components/BrandLogo';
import { CardMockupsPreview } from './components/CardMockupsPreview';
import { ConfirmActionModal, ConfirmActionRequest } from './components/ConfirmActionModal';
import { IntegrationsView } from './components/IntegrationsView';
import { MeetingModal } from './components/MeetingModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PeoplePartnersDirectory } from './components/PeoplePartnersDirectory';
import { PersonalViews } from './components/PersonalViews';
import { ProjectDetailView } from './components/ProjectDetailView';
import { ProjectsView } from './components/ProjectsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { StreamView } from './components/StreamView';
import { TaskDetailModal } from './components/TaskDetailModal';
import { TodayView } from './components/TodayView';
import { VoiceCaptureSheet } from './components/VoiceCaptureSheet';
import { WaitingView } from './components/WaitingView';
import { WeeklyReviewView } from './components/WeeklyReviewView';
import { WeekView } from './components/WeekView';
import { WorkspaceSetupScreen } from './components/WorkspaceSetupScreen';
import { WorkspaceSkeleton } from './components/WorkspaceSkeleton';
import { INITIAL_APP_STATE } from './data/seedData';
import { fetchAndParseGoogleCalendar } from './lib/calendarSync';
import {
  formatMeetingDateLabel,
  formatNowTimestampRu,
  formatTodayShortRu,
  getCalendarWeekDaysForOffset,
  getCalendarWeekLabel,
  getTodayIso,
  getTodayKey,
  parseIsoToDate,
  sortInboxItemsByDate,
} from './lib/dateUtils';
import { auth } from './lib/firebase';
import {
  bootstrapWorkspaceInFirestore,
  createSubDoc,
  deleteSubDoc,
  loadWorkspaceFromFirestore,
  migratePortfolioInFirestore,
  replaceGoogleCalendarMeetingsInFirestore,
  restoreWorkspaceToFirestore,
  saveIntegrationSecretsToFirestore,
  updateSubDocFields,
  updateWorkspaceFields,
} from './lib/firestoreSync';
import {
  clampStr,
  createSafeId,
  FIELD_LIMITS,
  normalizeReminderPrefs,
  sanitizeGcalInputUrl,
  toDecisionPayload,
  toDependencyPayload,
  toFinancialRecordPayload,
  toInboxItemPayload,
  toMeetingPayload,
  toPartnerPayload,
  toPersonPayload,
  toProjectPayload,
  toResultPayload,
  toStagePayload,
  toSyncLogPayload,
  toTaskPayload,
} from './lib/firestoreValidation';
import { isSafeHttpUrl } from './lib/icalParser';
import {
  MAIN_CARD_BORDER_PRESETS,
  MainCardBorderStyle,
  PALETTE_PRESETS,
  PaletteId,
  ThemeMode,
} from './lib/palettes';
import {
  applyIncompleteDisposition,
  ProposedWeekSlot,
  rescheduleTaskPlan,
  WeeklyDispositionAction,
} from './lib/plannerRules';
import {
  DEFAULT_REMINDER_PREFERENCES,
  dispatchAppNotification,
  evaluateDueMeetingReminders,
} from './lib/reminderRules';
import {
  completeTaskInYouGile,
  isYouGileInboxItemWithinOneMonth,
  syncYouGileBedrinTasks,
  YouGileSyncResult,
} from './lib/yougileSync';
import {
  AppState,
  Decision,
  Dependency,
  FinancialRecord,
  Goal,
  InboxItem,
  IntegrationSecrets,
  IntegrationState,
  Meeting,
  Partner,
  Person,
  PlannedPeriod,
  PortfolioCategory,
  Project,
  ProjectStage,
  ProjectStatus,
  ReminderPreferences,
  ResultRecord,
  SyncLog,
  Task,
  VoiceProposalItem,
  WeekDayKey,
} from './types/weekflow';

type RootTab = 'today' | 'week' | 'projects' | 'stream';
type SubView =
  | { type: 'none' }
  | { type: 'project_detail'; projectId: string }
  | { type: 'people_partners' }
  | { type: 'waiting' }
  | { type: 'weekly_review'; initialMode?: 'review' | 'plan' | 'smart'; targetOffset?: number }
  | { type: 'personal'; tab: 'goals' | 'money' }
  | { type: 'integrations' }
  | { type: 'settings' };

const YG_DISMISSED_STORAGE_KEY = 'weekflow_yg_dismissed_ids';
const INTEGRATIONS_META_STORAGE_KEY = 'weekflow_integrations_meta';
const FIRED_REMINDERS_STORAGE_KEY = 'sut_fired_reminders_v1';

function readFiredReminderKeys(): Set<string> {
  try {
    const raw = window.localStorage.getItem(FIRED_REMINDERS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeFiredReminderKeys(keys: Set<string>): void {
  try {
    window.localStorage.setItem(
      FIRED_REMINDERS_STORAGE_KEY,
      JSON.stringify(Array.from(keys).slice(-250))
    );
  } catch {
    // ignore
  }
}

function readLocalSecrets(): IntegrationSecrets {
  try {
    return {
      yougileToken: (window.localStorage.getItem('weekflow_yougile_token') || '').trim(),
      gcalUrl: sanitizeGcalInputUrl(window.localStorage.getItem('weekflow_gcal_url') || ''),
    };
  } catch {
    return { yougileToken: '', gcalUrl: '' };
  }
}

function getDismissedYouGileIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(YG_DISMISSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function addDismissedYouGileIds(ids: string[]): void {
  const clean = ids.filter(Boolean);
  if (clean.length === 0) return;
  try {
    const current = getDismissedYouGileIds();
    clean.forEach((id) => current.add(id));
    window.localStorage.setItem(YG_DISMISSED_STORAGE_KEY, JSON.stringify(Array.from(current).slice(-500)));
  } catch {
    // ignore
  }
}

function hydrateLocalIntegrations(base: IntegrationState[]): IntegrationState[] {
  try {
    const raw = window.localStorage.getItem(INTEGRATIONS_META_STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<Record<'yougile' | 'google_calendar', Partial<IntegrationState>>>;
    return base.map((item) => (saved[item.provider] ? { ...item, ...saved[item.provider] } : item));
  } catch {
    return base;
  }
}

function saveLocalIntegrationMeta(provider: 'yougile' | 'google_calendar', patch: Partial<IntegrationState>) {
  try {
    const raw = window.localStorage.getItem(INTEGRATIONS_META_STORAGE_KEY);
    const saved = raw ? (JSON.parse(raw) as Record<string, Partial<IntegrationState>>) : {};
    saved[provider] = { ...(saved[provider] ?? {}), ...patch };
    window.localStorage.setItem(INTEGRATIONS_META_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // ignore
  }
}

export default function App() {
  const [showMockupsRoute, setShowMockupsRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const normalizedPath = window.location.pathname.replace(/\/+$/, '');
    const params = new URLSearchParams(window.location.search);
    return normalizedPath === '/mockups' || params.has('mockups');
  });

  const isPreviewMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const isEmptyMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('empty') === '1';

  const [authReady, setAuthReady] = useState<boolean>(isPreviewMode);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [workspaceStatus, setWorkspaceStatus] = useState<'idle' | 'loading' | 'needs_setup' | 'ready'>(
    isPreviewMode ? 'ready' : 'idle'
  );
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [state, setState] = useState<AppState>(() => {
    const currentDays = getCalendarWeekDaysForOffset(0);
    const nextDays = getCalendarWeekDaysForOffset(1);
    const base = INITIAL_APP_STATE;
    return {
      ...base,
      projects: isEmptyMode ? [] : base.projects,
      stages: isEmptyMode ? [] : base.stages,
      tasks: isEmptyMode ? [] : base.tasks,
      isAuthenticated: isPreviewMode,
      integrations: isPreviewMode
        ? hydrateLocalIntegrations(base.integrations)
        : base.integrations,
      weeklyReview: {
        ...base.weeklyReview,
        weekLabel: getCalendarWeekLabel(currentDays),
        nextWeekLabel: getCalendarWeekLabel(nextDays),
      },
    };
  });

  const [activeTab, setActiveTab] = useState<RootTab>('today');
  const [subView, setSubView] = useState<SubView>({ type: 'none' });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmActionRequest | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [yougileSyncing, setYougileSyncing] = useState(false);
  const [integrationSecrets, setIntegrationSecrets] = useState<IntegrationSecrets>(() => readLocalSecrets());

  const latestStateRef = useRef<AppState>(state);
  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  const integrationSecretsRef = useRef<IntegrationSecrets>(integrationSecrets);
  useEffect(() => {
    integrationSecretsRef.current = integrationSecrets;
  }, [integrationSecrets]);

  const yougileSyncInFlightRef = useRef(false);
  const lastYouGileErrorAtRef = useRef(0);
  const gcalSyncInFlightRef = useRef(false);
  const lastGcalSyncAtRef = useRef(0);
  const lastGcalErrorAtRef = useRef(0);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('weekflow_theme_mode');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [paletteId, setPaletteId] = useState<PaletteId>(() => {
    try {
      const saved = window.localStorage.getItem('weekflow_palette_id') as PaletteId | null;
      return PALETTE_PRESETS.some((p) => p.id === saved) ? (saved as PaletteId) : 'teal-navy';
    } catch {
      return 'teal-navy';
    }
  });
  const [brandVariant, setBrandVariant] = useState<BrandVariant>(() => {
    try {
      const saved = window.localStorage.getItem('weekflow_brand_variant') as BrandVariant | null;
      if (saved === 'focus') return saved;
    } catch {
      // ignore
    }
    return 'sut';
  });
  const [mainCardBorderStyle, setMainCardBorderStyle] = useState<MainCardBorderStyle>(() => {
    try {
      const saved = window.localStorage.getItem(
        'weekflow_main_card_border'
      ) as MainCardBorderStyle | null;
      return MAIN_CARD_BORDER_PRESETS.some((p) => p.id === saved)
        ? (saved as MainCardBorderStyle)
        : 'dual-pulse';
    } catch {
      return 'dual-pulse';
    }
  });

  useEffect(() => {
    const brandName = BRAND_VARIANTS.find((b) => b.id === brandVariant)?.name || 'Суть';
    document.title = `${brandName} — Управление проектами, временем и результатами`;
  }, [brandVariant]);

  useEffect(() => {
    const preset = PALETTE_PRESETS.find((p) => p.id === paletteId) ?? PALETTE_PRESETS[0];
    const tokens = themeMode === 'dark' ? preset.dark : preset.light;
    const html = document.documentElement;
    html.setAttribute('data-theme', themeMode);
    const root = html.style;
    root.setProperty('--wf-bg', tokens.bg);
    root.setProperty('--wf-surface', tokens.surface);
    root.setProperty('--wf-surface-muted', tokens.surfaceMuted);
    root.setProperty('--wf-border', tokens.border);
    root.setProperty('--wf-ink', tokens.ink);
    root.setProperty('--wf-muted', tokens.muted);
    root.setProperty('--wf-accent', tokens.accent);
    root.setProperty('--wf-accent-hover', tokens.accentHover);
    root.setProperty('--wf-accent-soft', tokens.accentSoft);
    root.setProperty('--wf-accent-text', tokens.accentText);
    root.setProperty('--wf-nav-active-bg', tokens.navActiveBg);
    root.setProperty('--wf-nav-active-text', tokens.navActiveText);
    try {
      window.localStorage.setItem('weekflow_theme_mode', themeMode);
      window.localStorage.setItem('weekflow_palette_id', paletteId);
    } catch {
      // ignore storage errors
    }
  }, [paletteId, themeMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem('weekflow_main_card_border', mainCardBorderStyle);
    } catch {
      // ignore storage errors
    }
  }, [mainCardBorderStyle]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const uid = firebaseUser?.uid ?? null;
  const canSync = Boolean(uid && !isPreviewMode);

  const persist = useCallback(
    (fn: (activeUid: string) => Promise<void>) => {
      if (!canSync || !uid) return;
      void fn(uid).catch((err: Error) => {
        setFatalError(err);
      });
    },
    [canSync, uid]
  );

  const notify = useCallback((msg: string) => setToast(msg), []);

  const handleAddSyncLog = useCallback(
    (logData: Omit<SyncLog, 'id'>) => {
      const newLog: SyncLog = {
        id: createSafeId('log'),
        ...logData,
      };
      setState((prev) => ({
        ...prev,
        syncLogs: [newLog, ...prev.syncLogs],
      }));
      persist(async (activeUid) => {
        await createSubDoc(activeUid, 'syncLogs', newLog.id, toSyncLogPayload(activeUid, newLog));
      });
    },
    [persist]
  );

  const handleUpdateIntegration = useCallback(
    (provider: 'yougile' | 'google_calendar', patch: Partial<IntegrationState>, silent = false) => {
      setState((prev) => ({
        ...prev,
        integrations: prev.integrations.map((item) =>
          item.provider === provider ? { ...item, ...patch } : item
        ),
      }));
      saveLocalIntegrationMeta(provider, patch);

      const wsFields: Record<string, unknown> = {};
      if (provider === 'yougile') {
        if (patch.status !== undefined) wsFields.yougileConnected = patch.status === 'connected';
        if (patch.lastCheckedAt !== undefined) {
          wsFields.yougileLastCheckedAt = clampStr(patch.lastCheckedAt, FIELD_LIMITS.dateLabelMax);
        }
        if (patch.note !== undefined) wsFields.yougileNote = clampStr(patch.note, 400);
      } else {
        if (patch.status !== undefined) wsFields.gcalConnected = patch.status === 'connected';
        if (patch.lastCheckedAt !== undefined) {
          wsFields.gcalLastCheckedAt = clampStr(patch.lastCheckedAt, FIELD_LIMITS.dateLabelMax);
        }
        if (patch.note !== undefined) wsFields.gcalNote = clampStr(patch.note, 400);
      }

      if (Object.keys(wsFields).length > 0) {
        persist(async (activeUid) => {
          await updateWorkspaceFields(activeUid, wsFields);
        });
      }
      if (!silent) {
        notify('Настройки подключения сохранены');
      }
    },
    [notify, persist]
  );

  const handleSaveIntegrationSecrets = useCallback(
    async (patch: Partial<IntegrationSecrets>) => {
      const next: IntegrationSecrets = {
        yougileToken:
          patch.yougileToken !== undefined
            ? patch.yougileToken.trim()
            : integrationSecretsRef.current.yougileToken,
        gcalUrl:
          patch.gcalUrl !== undefined
            ? sanitizeGcalInputUrl(patch.gcalUrl)
            : integrationSecretsRef.current.gcalUrl,
      };
      setIntegrationSecrets(next);

      try {
        if (next.yougileToken) {
          window.localStorage.setItem('weekflow_yougile_token', next.yougileToken);
        } else {
          window.localStorage.removeItem('weekflow_yougile_token');
        }
        if (next.gcalUrl) {
          window.localStorage.setItem('weekflow_gcal_url', next.gcalUrl);
        } else {
          window.localStorage.removeItem('weekflow_gcal_url');
        }
      } catch {
        // ignore
      }

      if (canSync && uid) {
        try {
          await saveIntegrationSecretsToFirestore(uid, patch);
        } catch {
          // Non-fatal: local cache remains available
        }
      }
    },
    [canSync, uid]
  );

  const handleSyncYouGile = useCallback(
    async (tokenOverride?: string, options?: { silent?: boolean }): Promise<YouGileSyncResult> => {
      const silent = Boolean(options?.silent);
      let storedToken = integrationSecretsRef.current.yougileToken || '';
      if (!storedToken) {
        try {
          storedToken = window.localStorage.getItem('weekflow_yougile_token') || '';
        } catch {
          // ignore
        }
      }
      const token = (tokenOverride ?? storedToken).trim();
      if (!token) {
        throw new Error('Введите API-токен YouGile для синхронизации.');
      }

      if (yougileSyncInFlightRef.current) {
        return {
          companyBoardCount: 0,
          totalTasksScanned: 0,
          bedrinFound: false,
          bedrinUserName: null,
          matchedTasksCount: 0,
          newInboxItems: [],
          closedInboxIds: [],
          completedTaskIds: [],
        };
      }

      yougileSyncInFlightRef.current = true;
      if (!silent) setYougileSyncing(true);

      try {
        const snapshot = latestStateRef.current;
        const result = await syncYouGileBedrinTasks({
          token,
          projects: snapshot.projects,
          existingInbox: snapshot.inbox,
          existingTasks: snapshot.tasks,
          dismissedIds: getDismissedYouGileIds(),
          ownerEmail: snapshot.user.email,
        });

        const freshItems = result.newInboxItems;
        const staleYouGileIds = snapshot.inbox
          .filter((item) => !isYouGileInboxItemWithinOneMonth(item))
          .map((item) => item.id);
        const closedInboxSet = new Set([...staleYouGileIds, ...result.closedInboxIds]);
        const completedTaskSet = new Set(result.completedTaskIds);
        const todayLabel = formatTodayShortRu();
        const remoteClosedTasks: Task[] = [];

        if (freshItems.length > 0 || closedInboxSet.size > 0 || completedTaskSet.size > 0) {
          setState((prev) => {
            const cleanedPrevInbox = prev.inbox.filter((item) => !closedInboxSet.has(item.id));
            const existingInboxIds = new Set(cleanedPrevInbox.map((i) => i.id));
            const existingExtIds = new Set(prev.tasks.map((t) => t.externalId).filter(Boolean));
            const toInsert = freshItems.filter(
              (item) =>
                !existingInboxIds.has(item.id) &&
                !existingExtIds.has(item.id.replace(/^inb-yg-/, ''))
            );

            const nextTasks =
              completedTaskSet.size > 0
                ? prev.tasks.map((t) => {
                    if (completedTaskSet.has(t.id) && t.status !== 'done' && t.status !== 'closed') {
                      const updated: Task = {
                        ...t,
                        status: 'done',
                        actualCompletedAt: t.actualCompletedAt ?? todayLabel,
                        completionResult: t.completionResult ?? 'Закрыто в YouGile',
                        isFocus: false,
                        isMainResult: false,
                        history: [
                          {
                            id: createSafeId('h'),
                            timestamp: 'Сегодня',
                            action: 'Закрыто в YouGile (двусторонняя синхронизация)',
                          },
                          ...t.history,
                        ].slice(0, FIELD_LIMITS.arrayHistoryMax),
                      };
                      remoteClosedTasks.push(updated);
                      return updated;
                    }
                    return t;
                  })
                : prev.tasks;

            return {
              ...prev,
              inbox: sortInboxItemsByDate([...toInsert, ...cleanedPrevInbox], 'desc'),
              tasks: nextTasks,
            };
          });

          const firestoreTasksToClose = snapshot.tasks
            .filter((t) => completedTaskSet.has(t.id) && t.status !== 'done' && t.status !== 'closed')
            .map((t) => ({
              id: t.id,
              actualCompletedAt: t.actualCompletedAt ?? todayLabel,
              completionResult: t.completionResult ?? 'Закрыто в YouGile',
              history: [
                {
                  id: createSafeId('h'),
                  timestamp: 'Сегодня',
                  action: 'Закрыто в YouGile (двусторонняя синхронизация)',
                },
                ...t.history,
              ].slice(0, FIELD_LIMITS.arrayHistoryMax),
            }));

          persist(async (activeUid) => {
            await Promise.all([
              ...freshItems.map((item) =>
                createSubDoc(activeUid, 'inbox', item.id, toInboxItemPayload(activeUid, item))
              ),
              ...Array.from(closedInboxSet).map((id) => deleteSubDoc(activeUid, 'inbox', id)),
              ...firestoreTasksToClose.map((t) =>
                updateSubDocFields(activeUid, 'tasks', t.id, {
                  status: 'done',
                  actualCompletedAt: t.actualCompletedAt,
                  completionResult: clampStr(t.completionResult, FIELD_LIMITS.completionResultMax),
                  isFocus: false,
                  isMainResult: false,
                  history: t.history,
                })
              ),
            ]);
          });
        }

        const timeStr = formatNowTimestampRu();
        const authorLabel = result.bedrinUserName || 'А. Бедрин';
        const noteText = result.bedrinFound
          ? `Подключено (${result.companyBoardCount} досок). Задач от ${authorLabel}: ${result.matchedTasksCount}.`
          : `Подключено (${result.companyBoardCount} досок). Автор «Бедрин» среди участников не найден.`;

        handleUpdateIntegration(
          'yougile',
          {
            status: 'connected',
            lastCheckedAt: timeStr,
            note: noteText,
          },
          true
        );

        const reconciledCount = result.closedInboxIds.length + result.completedTaskIds.length;
        if (!silent || freshItems.length > 0 || reconciledCount > 0) {
          handleAddSyncLog({
            provider: 'yougile',
            timestamp: timeStr,
            status: 'ok',
            message:
              freshItems.length > 0 || reconciledCount > 0
                ? `YouGile: новых от ${authorLabel}: ${freshItems.length}, закрыто по статусу YouGile: ${reconciledCount} (всего открытых: ${result.matchedTasksCount}).`
                : `YouGile проверен (${result.companyBoardCount} досок, задач ${authorLabel}: ${result.matchedTasksCount}). Новых задач нет.`,
          });
        }

        const reminderPrefs = normalizeReminderPrefs(snapshot.user.reminders);
        if (freshItems.length > 0) {
          if (reminderPrefs.enabled && reminderPrefs.notifyNewBedrinTasks) {
            void dispatchAppNotification(
              {
                title: `Новые задачи от Бедрина (${freshItems.length})`,
                body: freshItems[0]?.rawText ?? 'Добавлены в «Поток»',
              },
              notify
            );
          } else {
            notify(`Новых задач от Бедрина в «Поток»: ${freshItems.length}`);
          }
        } else if (reconciledCount > 0) {
          notify(`YouGile: закрытых задач синхронизировано (${reconciledCount})`);
        } else if (!silent) {
          notify(`YouGile проверен — новых задач нет (${result.matchedTasksCount} в работе)`);
        }

        return result;
      } catch (err) {
        lastYouGileErrorAtRef.current = Date.now();
        throw err;
      } finally {
        yougileSyncInFlightRef.current = false;
        if (!silent) setYougileSyncing(false);
      }
    },
    [handleAddSyncLog, handleUpdateIntegration, notify, persist]
  );

  useEffect(() => {
    if (isPreviewMode) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setWorkspaceStatus('idle');
        setState({ ...INITIAL_APP_STATE, isAuthenticated: false });
        return;
      }

      setWorkspaceStatus('loading');
      void loadWorkspaceFromFirestore(user.uid, {
        name: user.displayName || 'Владелец',
        email: user.email || '',
      })
        .then((res) => {
          if (!res.exists || !res.state) {
            setWorkspaceStatus('needs_setup');
          } else {
            setState(res.state);

            const local = readLocalSecrets();
            const cloud = res.integrationSecrets ?? { yougileToken: '', gcalUrl: '' };
            const mergedSecrets: IntegrationSecrets = {
              yougileToken: cloud.yougileToken || local.yougileToken || '',
              gcalUrl: cloud.gcalUrl || local.gcalUrl || '',
            };
            setIntegrationSecrets(mergedSecrets);

            try {
              if (mergedSecrets.yougileToken) {
                window.localStorage.setItem('weekflow_yougile_token', mergedSecrets.yougileToken);
              }
              if (mergedSecrets.gcalUrl) {
                window.localStorage.setItem('weekflow_gcal_url', mergedSecrets.gcalUrl);
              }
            } catch {
              // ignore
            }

            if (
              (!cloud.yougileToken && local.yougileToken) ||
              (!cloud.gcalUrl && local.gcalUrl)
            ) {
              void saveIntegrationSecretsToFirestore(user.uid, mergedSecrets).catch(() => {});
            }

            setWorkspaceStatus('ready');
          }
        })
        .catch((err: Error) => {
          setFatalError(err);
        });
    });

    return unsubscribe;
  }, [isPreviewMode]);

  useEffect(() => {
    if (workspaceStatus !== 'ready') return;

    const trySilentPoll = () => {
      let token = integrationSecretsRef.current.yougileToken || '';
      if (!token) {
        try {
          token = window.localStorage.getItem('weekflow_yougile_token') || '';
        } catch {
          return;
        }
      }
      if (!token.trim()) return;
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastYouGileErrorAtRef.current < 120_000) return;

      void handleSyncYouGile(token, { silent: true }).catch(() => {
        // silent background poll backoff handled via lastYouGileErrorAtRef
      });
    };

    const initialTimer = window.setTimeout(trySilentPoll, 1200);
    const intervalId = window.setInterval(trySilentPoll, 45_000);
    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'hidden') {
        trySilentPoll();
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [workspaceStatus, handleSyncYouGile]);

  // Background Google Calendar polling (every 12 min + focus refresh throttled)
  useEffect(() => {
    if (workspaceStatus !== 'ready') return;

    const syncCalendarInBackground = async (isFocusTrigger: boolean) => {
      let gcalUrl = integrationSecretsRef.current.gcalUrl || '';
      if (!gcalUrl) {
        try {
          gcalUrl = sanitizeGcalInputUrl(window.localStorage.getItem('weekflow_gcal_url') || '');
        } catch {
          return;
        }
      }
      if (!gcalUrl) return;
      if (document.visibilityState === 'hidden') return;
      if (gcalSyncInFlightRef.current) return;
      if (Date.now() - lastGcalErrorAtRef.current < 180_000) return;
      if (isFocusTrigger && Date.now() - lastGcalSyncAtRef.current < 300_000) return;

      gcalSyncInFlightRef.current = true;
      try {
        const { meetings: parsedMeetings, totalEventsInFeed } =
          await fetchAndParseGoogleCalendar(gcalUrl);
        lastGcalSyncAtRef.current = Date.now();

        setState((prev) => {
          const nonGcal = prev.meetings.filter((m) => m.source !== 'google_calendar');
          return {
            ...prev,
            meetings: [...parsedMeetings, ...nonGcal],
          };
        });

        persist(async (activeUid) => {
          await replaceGoogleCalendarMeetingsInFirestore(activeUid, parsedMeetings);
        });

        const timeStr = formatNowTimestampRu();
        handleUpdateIntegration(
          'google_calendar',
          {
            status: 'connected',
            lastCheckedAt: timeStr,
            note: `Подключено к Google Calendar (${parsedMeetings.length} событий на ближайшие 7 дней, всего в ленте: ${totalEventsInFeed}).`,
          },
          true
        );
      } catch {
        lastGcalErrorAtRef.current = Date.now();
      } finally {
        gcalSyncInFlightRef.current = false;
      }
    };

    const initialTimer = window.setTimeout(() => {
      void syncCalendarInBackground(false);
    }, 2500);
    const intervalId = window.setInterval(() => {
      void syncCalendarInBackground(false);
    }, 12 * 60 * 1000);
    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'hidden') {
        void syncCalendarInBackground(true);
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [workspaceStatus, handleUpdateIntegration, persist]);

  // Gentle Reminders 60-sec interval evaluator
  useEffect(() => {
    if (workspaceStatus !== 'ready') return;

    const checkReminders = () => {
      const snapshot = latestStateRef.current;
      const prefs = normalizeReminderPrefs(snapshot.user.reminders);
      if (!prefs.enabled) return;

      const todayIso = getTodayIso();
      const weekDays = getCalendarWeekDaysForOffset(0);
      const weekStartIso = weekDays[0]?.isoDate ?? todayIso;
      const weekEndIso = weekDays[weekDays.length - 1]?.isoDate ?? todayIso;
      const reviewDoneThisWeek = Boolean(
        snapshot.weeklyReview.completedAt &&
          snapshot.weeklyReview.completedAt >= weekStartIso &&
          snapshot.weeklyReview.completedAt <= weekEndIso
      );

      const firedKeys = readFiredReminderKeys();
      const dueAlerts = evaluateDueMeetingReminders({
        meetings: snapshot.meetings,
        tasks: snapshot.tasks,
        weeklyReview: snapshot.weeklyReview,
        workingDays: snapshot.user.workingDays,
        prefs,
        firedKeys,
        reviewDay: snapshot.user.reviewDay,
        reviewDoneThisWeek,
      });

      if (dueAlerts.length === 0) return;

      dueAlerts.forEach((alert) => firedKeys.add(alert.dedupeKey));
      writeFiredReminderKeys(firedKeys);

      dueAlerts.slice(0, 2).forEach((alert) => {
        void dispatchAppNotification(alert, notify);
      });
    };

    const initialTimer = window.setTimeout(checkReminders, 4000);
    const intervalId = window.setInterval(checkReminders, 60_000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [workspaceStatus, notify]);

  if (showMockupsRoute) {
    return (
      <CardMockupsPreview
        onBackToApp={() => {
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/');
          }
          setShowMockupsRoute(false);
        }}
      />
    );
  }

  if (fatalError) {
    throw fatalError;
  }

  if (!authReady || (firebaseUser && workspaceStatus === 'loading')) {
    return (
      <WorkspaceSkeleton
        label={!authReady ? 'Проверка входа…' : 'Загружаем ваш рабочий контур…'}
      />
    );
  }

  if (!isPreviewMode && !firebaseUser) {
    return (
      <AuthScreen
        ownerEmailHint={INITIAL_APP_STATE.user.email}
        projects={INITIAL_APP_STATE.projects}
        integrations={INITIAL_APP_STATE.integrations}
      />
    );
  }

  if (!isPreviewMode && firebaseUser && workspaceStatus === 'needs_setup') {
    return (
      <WorkspaceSetupScreen
        userEmail={firebaseUser.email || ''}
        userName={firebaseUser.displayName || ''}
        onBootstrap={async (mode) => {
          const bootstrapped = await bootstrapWorkspaceInFirestore(
            firebaseUser.uid,
            {
              name: firebaseUser.displayName || 'Владелец',
              email: firebaseUser.email || '',
            },
            mode
          );
          setState(bootstrapped);
          setWorkspaceStatus('ready');
        }}
        onSignOut={async () => {
          await signOut(auth);
        }}
      />
    );
  }

  const handleSignOut = async () => {
    if (!isPreviewMode && firebaseUser) {
      await signOut(auth);
      setSubView({ type: 'none' });
      setActiveTab('today');
    } else {
      notify('Вы открыли контур в режиме локального предпросмотра');
    }
  };

  const selectedTask = state.tasks.find((t) => t.id === selectedTaskId) ?? null;
  const selectedMeeting = state.meetings.find((m) => m.id === selectedMeetingId) ?? null;
  const inboxBadgeCount = state.inbox.filter((i) => !i.isLater).length;

  // --- Task Handlers ---
  const handleAddTaskQuick = (
    title: string,
    plannedPeriod: PlannedPeriod,
    dayKey: WeekDayKey | undefined,
    projectId: string | null
  ) => {
    const clean = clampStr(title.trim(), FIELD_LIMITS.taskTitleMax);
    if (!clean) return;
    const created: Task = {
      id: createSafeId('task'),
      title: clean,
      status: plannedPeriod === 'today' ? 'today' : 'in_progress',
      projectId,
      assigneeId: 'person-owner',
      creatorId: 'person-owner',
      plannedPeriod,
      plannedDay: dayKey,
      subtasks: [],
      dependencies: [],
      source: 'user',
      verificationStatus: 'confirmed',
      history: [{ id: createSafeId('h'), timestamp: 'Сегодня', action: 'Создано вручную' }],
    };
    setState((prev) => ({ ...prev, tasks: [created, ...prev.tasks] }));
    persist(async (activeUid) => {
      await createSubDoc(activeUid, 'tasks', created.id, toTaskPayload(activeUid, created));
    });
    notify('Задача добавлена');
  };

  const handleUpdateTask = (
    taskId: string,
    patch: Partial<
      Pick<
        Task,
        | 'title'
        | 'description'
        | 'nextStep'
        | 'originalDeadline'
        | 'projectId'
        | 'assigneeId'
        | 'status'
        | 'plannedPeriod'
        | 'plannedDay'
        | 'waitingOn'
        | 'delayReason'
        | 'expectedArtifact'
        | 'isMainResult'
        | 'isFocus'
        | 'isPersonal'
        | 'isNonUrgent'
      >
    >
  ) => {
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target || target.status === 'closed') return;

    const nextPatch = { ...patch };
    if (nextPatch.isFocus === true && !target.isFocus) {
      const activeFocusCount = state.tasks.filter(
        (t) => t.isFocus && t.id !== taskId && t.status !== 'done' && t.status !== 'closed'
      ).length;
      if (activeFocusCount >= 3) {
        nextPatch.isFocus = false;
        notify('В фокусе дня уже максимум 3 задачи — снимите одну, чтобы добавить новую');
      }
    }

    const nextHistory = [
      { id: createSafeId('h'), timestamp: 'Сегодня', action: 'Карточка задачи обновлена' },
      ...target.history,
    ].slice(0, FIELD_LIMITS.arrayHistoryMax);

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId ? { ...t, ...nextPatch, history: nextHistory } : t
      ),
    }));

    // Build Firestore update payload strictly conforming to isOptStr (empty string, never null)
    const firestoreFields: Record<string, unknown> = { history: nextHistory };
    if (nextPatch.title !== undefined) firestoreFields.title = clampStr(nextPatch.title, FIELD_LIMITS.taskTitleMax);
    if ('description' in nextPatch) firestoreFields.description = clampStr(nextPatch.description, FIELD_LIMITS.taskDescriptionMax);
    if ('nextStep' in nextPatch) firestoreFields.nextStep = clampStr(nextPatch.nextStep, FIELD_LIMITS.taskNextStepMax);
    if ('originalDeadline' in nextPatch) firestoreFields.originalDeadline = clampStr(nextPatch.originalDeadline, 32);
    if ('projectId' in nextPatch) firestoreFields.projectId = nextPatch.projectId ?? null;
    if (nextPatch.assigneeId !== undefined) firestoreFields.assigneeId = clampStr(nextPatch.assigneeId, FIELD_LIMITS.idMax);
    if (nextPatch.status !== undefined) firestoreFields.status = nextPatch.status;
    if (nextPatch.plannedPeriod !== undefined) firestoreFields.plannedPeriod = nextPatch.plannedPeriod;
    if ('plannedDay' in nextPatch) firestoreFields.plannedDay = nextPatch.plannedDay ?? null;
    if ('waitingOn' in nextPatch) firestoreFields.waitingOn = clampStr(nextPatch.waitingOn, FIELD_LIMITS.waitingOnMax);
    if ('delayReason' in nextPatch) firestoreFields.delayReason = clampStr(nextPatch.delayReason, FIELD_LIMITS.taskNoteMax);
    if ('expectedArtifact' in nextPatch) firestoreFields.expectedArtifact = clampStr(nextPatch.expectedArtifact, FIELD_LIMITS.taskNoteMax);
    if (nextPatch.isMainResult !== undefined) firestoreFields.isMainResult = Boolean(nextPatch.isMainResult);
    if (nextPatch.isFocus !== undefined) firestoreFields.isFocus = Boolean(nextPatch.isFocus);
    if (nextPatch.isPersonal !== undefined) firestoreFields.isPersonal = Boolean(nextPatch.isPersonal);
    if (nextPatch.isNonUrgent !== undefined) firestoreFields.isNonUrgent = Boolean(nextPatch.isNonUrgent);

    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'tasks', taskId, firestoreFields);
    });
    notify('Задача обновлена');
  };

  const handleDeleteTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
    if (selectedTaskId === taskId) {
      setSelectedTaskId(null);
    }
    persist(async (activeUid) => {
      await deleteSubDoc(activeUid, 'tasks', taskId);
    });
    notify('Задача удалена');
  };

  const handleCompleteTask = (taskId: string, resultText: string) => {
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target || target.status === 'closed') return;

    const todayLabel = formatTodayShortRu();
    const historyEntry = {
      id: createSafeId('h'),
      timestamp: 'Сегодня',
      action: `Выполнено: ${resultText}`,
    };
    const nextHistory = [historyEntry, ...target.history];
    const newResult: ResultRecord = {
      id: createSafeId('res'),
      title: resultText || target.title,
      periodType: 'day',
      projectId: target.projectId,
      date: todayLabel,
    };

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: 'done',
              actualCompletedAt: todayLabel,
              completionResult: resultText,
              isFocus: false,
              isMainResult: false,
              history: nextHistory,
            }
          : t
      ),
      results: [newResult, ...prev.results],
    }));

    persist(async (activeUid) => {
      await Promise.all([
        updateSubDocFields(activeUid, 'tasks', taskId, {
          status: 'done',
          actualCompletedAt: todayLabel,
          completionResult: clampStr(resultText, FIELD_LIMITS.completionResultMax),
          isFocus: false,
          isMainResult: false,
          history: nextHistory,
        }),
        createSubDoc(activeUid, 'results', newResult.id, toResultPayload(activeUid, newResult)),
      ]);
    });

    if (target.externalId) {
      let token = integrationSecretsRef.current.yougileToken || '';
      if (!token) {
        try {
          token = window.localStorage.getItem('weekflow_yougile_token') || '';
        } catch {
          // ignore
        }
      }
      if (token.trim()) {
        void completeTaskInYouGile(token, target.externalId).then((res) => {
          const ts = formatNowTimestampRu();
          if (res.ok) {
            handleAddSyncLog({
              provider: 'yougile',
              timestamp: ts,
              status: 'ok',
              message: `Задача «${target.title}» отмечена выполненной в YouGile.`,
            });
            notify('Задача выполнена и закрыта в YouGile');
          } else {
            handleAddSyncLog({
              provider: 'yougile',
              timestamp: ts,
              status: 'warning',
              message: `Выполнено локально, но YouGile не обновился: ${res.error || 'неизвестная ошибка'}.`,
            });
            notify('Выполнено локально; не удалось обновить статус в YouGile');
          }
        });
        return;
      }
    }

    notify('Задача выполнена и зафиксирована в результатах');
  };

  const handleRescheduleTask = (taskId: string, period: PlannedPeriod, day?: WeekDayKey) => {
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target || target.status === 'closed') return;
    const updated = rescheduleTaskPlan(target, period, day);

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
    }));

    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'tasks', taskId, {
        plannedPeriod: updated.plannedPeriod,
        plannedDay: updated.plannedDay ?? null,
        history: updated.history,
      });
    });
    notify('Личный план обновлён, первоначальный дедлайн сохранён');
  };

  const handleDelegateTask = (
    taskId: string,
    personId: string,
    expectedArtifact: string,
    day?: WeekDayKey
  ) => {
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target || target.status === 'closed') return;
    const person = state.people.find((p) => p.id === personId);
    const nextHistory = [
      {
        id: createSafeId('h'),
        timestamp: 'Сегодня',
        action: `Поручено: ${person?.name ?? 'участник'}`,
        note: expectedArtifact,
      },
      ...target.history,
    ];
    const waitingOn = person?.name ?? 'Исполнитель';
    const nextDay = day ?? target.plannedDay;

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: 'delegated',
              assigneeId: personId,
              waitingOn,
              expectedArtifact,
              plannedDay: nextDay,
              isFocus: false,
              isMainResult: false,
              history: nextHistory,
            }
          : t
      ),
    }));

    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'tasks', taskId, {
        status: 'delegated',
        assigneeId: personId,
        waitingOn: clampStr(waitingOn, FIELD_LIMITS.waitingOnMax),
        expectedArtifact: clampStr(expectedArtifact, FIELD_LIMITS.taskNoteMax),
        plannedDay: nextDay ?? null,
        isFocus: false,
        isMainResult: false,
        history: nextHistory,
      });
    });
    notify(`Поручено: ${person?.name ?? 'исполнитель'} (добавлено в «Жду ответа»)`);
  };

  const handleWaitTask = (taskId: string, waitingOn: string, delayReason: string) => {
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target || target.status === 'closed') return;
    const nextHistory = [
      { id: createSafeId('h'), timestamp: 'Сегодня', action: `Переведено в «Жду ответа»: ${waitingOn}` },
      ...target.history,
    ];

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: 'waiting',
              waitingOn,
              delayReason,
              isFocus: false,
              isMainResult: false,
              history: nextHistory,
            }
          : t
      ),
    }));

    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'tasks', taskId, {
        status: 'waiting',
        waitingOn: clampStr(waitingOn, FIELD_LIMITS.waitingOnMax),
        delayReason: clampStr(delayReason, FIELD_LIMITS.taskNoteMax),
        isFocus: false,
        isMainResult: false,
        history: nextHistory,
      });
    });
    notify('Переведено в «Жду ответа»');
  };

  const handleAddPerson = (name: string, role: string, phone?: string, telegram?: string): Person => {
    const created: Person = {
      id: createSafeId('person'),
      name: clampStr(name.trim(), FIELD_LIMITS.userNameMax),
      role: clampStr(role.trim() || 'Участник', 160),
      phone: phone ? clampStr(phone.trim(), 64) : undefined,
      telegram: telegram ? clampStr(telegram.trim(), 64) : undefined,
    };
    setState((prev) => ({ ...prev, people: [...prev.people, created] }));
    persist(async (activeUid) => {
      await createSubDoc(activeUid, 'people', created.id, toPersonPayload(activeUid, created));
    });
    notify(`Участник «${created.name}» добавлен`);
    return created;
  };

  const handleUpdatePerson = (
    personId: string,
    patch: Partial<Pick<Person, 'name' | 'role' | 'phone' | 'telegram'>>
  ) => {
    const cleanPatch: Partial<Pick<Person, 'name' | 'role' | 'phone' | 'telegram'>> = {};
    if (patch.name !== undefined) cleanPatch.name = clampStr(patch.name.trim(), FIELD_LIMITS.userNameMax);
    if (patch.role !== undefined) cleanPatch.role = clampStr(patch.role.trim(), 160);
    if (patch.phone !== undefined) cleanPatch.phone = patch.phone ? clampStr(patch.phone.trim(), 64) : '';
    if (patch.telegram !== undefined) cleanPatch.telegram = patch.telegram ? clampStr(patch.telegram.trim(), 64) : '';

    setState((prev) => ({
      ...prev,
      people: prev.people.map((p) => (p.id === personId ? { ...p, ...cleanPatch } : p)),
    }));
    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'people', personId, cleanPatch);
    });
    notify('Карточка участника обновлена');
  };

  const handleDeletePerson = (personId: string) => {
    const target = state.people.find((p) => p.id === personId);
    if (!target || target.isOwner) return;
    const affectedTasks = state.tasks.filter((t) => t.assigneeId === personId && t.status !== 'closed');

    setState((prev) => ({
      ...prev,
      people: prev.people.filter((p) => p.id !== personId),
      tasks: prev.tasks.map((t) =>
        t.assigneeId === personId ? { ...t, assigneeId: 'person-owner' } : t
      ),
    }));

    persist(async (activeUid) => {
      await Promise.all([
        deleteSubDoc(activeUid, 'people', personId),
        ...affectedTasks.map((t) =>
          updateSubDocFields(activeUid, 'tasks', t.id, { assigneeId: 'person-owner' })
        ),
      ]);
    });
    notify(`Участник «${target.name}» удалён`);
  };

  const handleAddPartner = (input: Omit<Partner, 'id'>): Partner => {
    const created: Partner = {
      ...input,
      id: createSafeId('part'),
      name: clampStr(input.name.trim(), FIELD_LIMITS.partnerNameMax),
      summary: clampStr(input.summary.trim(), FIELD_LIMITS.partnerSummaryMax),
      constraints: input.constraints ? clampStr(input.constraints.trim(), FIELD_LIMITS.projectShortMax) : undefined,
      projectIds: input.projectIds.slice(0, FIELD_LIMITS.arraySmallMax),
    };

    const updatedProjects: Project[] = [];
    setState((prev) => ({
      ...prev,
      partners: [created, ...prev.partners],
      projects: prev.projects.map((p) => {
        if (created.projectIds.includes(p.id) && !p.partnerIds.includes(created.id)) {
          const nextProj = { ...p, partnerIds: [...p.partnerIds, created.id] };
          updatedProjects.push(nextProj);
          return nextProj;
        }
        return p;
      }),
    }));

    persist(async (activeUid) => {
      await Promise.all([
        createSubDoc(activeUid, 'partners', created.id, toPartnerPayload(activeUid, created)),
        ...updatedProjects.map((p) =>
          updateSubDocFields(activeUid, 'projects', p.id, { partnerIds: p.partnerIds })
        ),
      ]);
    });
    notify(`Партнёр «${created.name}» добавлен`);
    return created;
  };

  const handleUpdatePartner = (partnerId: string, patch: Partial<Omit<Partner, 'id'>>) => {
    const current = state.partners.find((p) => p.id === partnerId);
    if (!current) return;

    const nextPartner: Partner = {
      ...current,
      ...patch,
      name: clampStr((patch.name ?? current.name).trim(), FIELD_LIMITS.partnerNameMax),
      summary: clampStr((patch.summary ?? current.summary).trim(), FIELD_LIMITS.partnerSummaryMax),
      constraints:
        'constraints' in patch
          ? patch.constraints
            ? clampStr(patch.constraints.trim(), FIELD_LIMITS.projectShortMax)
            : undefined
          : current.constraints,
      projectIds: (patch.projectIds ?? current.projectIds).slice(0, FIELD_LIMITS.arraySmallMax),
    };

    const updatedProjects: Project[] = [];
    setState((prev) => ({
      ...prev,
      partners: prev.partners.map((p) => (p.id === partnerId ? nextPartner : p)),
      projects: prev.projects.map((proj) => {
        const shouldHave = nextPartner.projectIds.includes(proj.id);
        const hasNow = proj.partnerIds.includes(partnerId);
        if (shouldHave && !hasNow) {
          const nextProj = { ...proj, partnerIds: [...proj.partnerIds, partnerId] };
          updatedProjects.push(nextProj);
          return nextProj;
        }
        if (!shouldHave && hasNow) {
          const nextProj = {
            ...proj,
            partnerIds: proj.partnerIds.filter((id) => id !== partnerId),
          };
          updatedProjects.push(nextProj);
          return nextProj;
        }
        return proj;
      }),
    }));

    const firestorePatch: Record<string, unknown> = {
      name: nextPartner.name,
      kind: nextPartner.kind,
      summary: nextPartner.summary,
      projectIds: nextPartner.projectIds,
      constraints: clampStr(nextPartner.constraints ?? '', FIELD_LIMITS.projectShortMax),
      verificationStatus: nextPartner.verificationStatus,
    };

    persist(async (activeUid) => {
      await Promise.all([
        updateSubDocFields(activeUid, 'partners', partnerId, firestorePatch),
        ...updatedProjects.map((p) =>
          updateSubDocFields(activeUid, 'projects', p.id, { partnerIds: p.partnerIds })
        ),
      ]);
    });
    notify(`Партнёр «${nextPartner.name}» обновлён`);
  };

  const handleDeletePartner = (partnerId: string) => {
    const affectedProjects: Project[] = [];
    setState((prev) => ({
      ...prev,
      partners: prev.partners.filter((p) => p.id !== partnerId),
      projects: prev.projects.map((proj) => {
        if (proj.partnerIds.includes(partnerId)) {
          const nextProj = {
            ...proj,
            partnerIds: proj.partnerIds.filter((id) => id !== partnerId),
          };
          affectedProjects.push(nextProj);
          return nextProj;
        }
        return proj;
      }),
    }));

    persist(async (activeUid) => {
      await Promise.all([
        deleteSubDoc(activeUid, 'partners', partnerId),
        ...affectedProjects.map((p) =>
          updateSubDocFields(activeUid, 'projects', p.id, { partnerIds: p.partnerIds })
        ),
      ]);
    });
    notify('Партнёр удалён');
  };

  const handleToggleProjectPartner = (projectId: string, partnerId: string) => {
    const proj = state.projects.find((p) => p.id === projectId);
    const partner = state.partners.find((pt) => pt.id === partnerId);
    if (!proj || !partner) return;

    const isLinked = proj.partnerIds.includes(partnerId) || partner.projectIds.includes(projectId);
    const nextProjectPartnerIds = isLinked
      ? proj.partnerIds.filter((id) => id !== partnerId)
      : [...new Set([...proj.partnerIds, partnerId])];
    const nextPartnerProjectIds = isLinked
      ? partner.projectIds.filter((id) => id !== projectId)
      : [...new Set([...partner.projectIds, projectId])];

    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, partnerIds: nextProjectPartnerIds } : p
      ),
      partners: prev.partners.map((pt) =>
        pt.id === partnerId ? { ...pt, projectIds: nextPartnerProjectIds } : pt
      ),
    }));

    persist(async (activeUid) => {
      await Promise.all([
        updateSubDocFields(activeUid, 'projects', projectId, { partnerIds: nextProjectPartnerIds }),
        updateSubDocFields(activeUid, 'partners', partnerId, { projectIds: nextPartnerProjectIds }),
      ]);
    });
    notify(isLinked ? `Партнёр «${partner.name}» отвязан` : `Партнёр «${partner.name}» привязан к проекту`);
  };

  // --- Project & Stage Handlers ---
  const handleCreateProject = (input: {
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
    initialRisks?: { title: string; level: 'low' | 'medium' | 'orange' | 'high' }[];
    initialStages?: string[];
    initialTasks?: string[];
  }) => {
    const projectId = createSafeId('proj');
    const todayShort = formatTodayShortRu();
    const created: Project = {
      id: projectId,
      name: clampStr(input.name.trim(), FIELD_LIMITS.projectNameMax),
      portfolioCategory: input.portfolioCategory,
      priority: input.priority,
      status: input.status,
      purpose: clampStr(input.purpose.trim(), FIELD_LIMITS.projectTextMax),
      expectedOutcome: clampStr(input.expectedOutcome.trim(), FIELD_LIMITS.projectTextMax),
      currentState: clampStr(
        input.currentState?.trim() || 'Начальная фиксация в контуре',
        FIELD_LIMITS.projectTextMax
      ),
      nearestResult: clampStr(input.nearestResult?.trim() || '', FIELD_LIMITS.projectShortMax),
      nextStep: clampStr(input.nextStep.trim(), FIELD_LIMITS.projectShortMax),
      blockers: (input.initialBlockers ?? [])
        .map((b) => clampStr(b.trim(), 280))
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.arraySmallMax),
      partnerIds: [],
      risks: (input.initialRisks ?? [])
        .map((r) => ({
          id: createSafeId('risk'),
          title: clampStr(r.title.trim(), 240),
          level: r.level,
          observedDate: todayShort,
          verificationStatus: 'hypothesis' as const,
        }))
        .filter((r) => r.title.length > 0)
        .slice(0, FIELD_LIMITS.arraySmallMax),
      economicsSummary: [],
      verificationStatus: 'confirmed',
      visibilityScope: input.portfolioCategory === 'personal' ? 'private' : 'business',
      source: 'user',
    };

    const createdStages: ProjectStage[] = (input.initialStages ?? [])
      .map((s) => clampStr(s.trim(), FIELD_LIMITS.stageTitleMax))
      .filter(Boolean)
      .slice(0, 12)
      .map((title, idx) => ({
        id: createSafeId('stage'),
        projectId,
        title,
        status: idx === 0 ? ('in_progress' as const) : ('pending' as const),
        order: idx + 1,
      }));

    const createdTasks: Task[] = (input.initialTasks ?? [])
      .map((t) => clampStr(t.trim(), FIELD_LIMITS.taskTitleMax))
      .filter(Boolean)
      .slice(0, 10)
      .map((title) => ({
        id: createSafeId('task'),
        title,
        status: 'in_progress' as const,
        projectId,
        assigneeId: 'person-owner',
        creatorId: 'person-owner',
        plannedPeriod: 'this_week' as const,
        subtasks: [],
        dependencies: [],
        source: 'user' as const,
        verificationStatus: 'confirmed' as const,
        history: [{ id: createSafeId('h'), timestamp: 'Сегодня', action: 'Создано при проектировании' }],
      }));

    setState((prev) => ({
      ...prev,
      projects: [created, ...prev.projects],
      stages: [...prev.stages, ...createdStages],
      tasks: [...createdTasks, ...prev.tasks],
    }));

    persist(async (activeUid) => {
      await createSubDoc(activeUid, 'projects', created.id, toProjectPayload(activeUid, created));
      if (createdStages.length > 0 || createdTasks.length > 0) {
        await Promise.all([
          ...createdStages.map((s) => createSubDoc(activeUid, 'stages', s.id, toStagePayload(activeUid, s))),
          ...createdTasks.map((t) => createSubDoc(activeUid, 'tasks', t.id, toTaskPayload(activeUid, t))),
        ]);
      }
    });
    notify(
      createdStages.length > 0 || createdTasks.length > 0
        ? `Проект «${created.name}» создан (этапов: ${createdStages.length}, задач: ${createdTasks.length})`
        : `Проект «${created.name}» создан`
    );
  };

  const handleDeleteProject = (projectId: string) => {
    const stagesToDelete = state.stages.filter((s) => s.projectId === projectId);
    const tasksToDetach = state.tasks.filter((t) => t.projectId === projectId && t.status !== 'closed');
    const meetingsToDetach = state.meetings.filter((m) => m.projectId === projectId);
    const decisionsToDetach = state.decisions.filter((d) => d.projectId === projectId);
    const depsToDetach = state.dependencies.filter((d) => d.projectId === projectId);
    const finToDetach = state.financialRecords.filter((f) => f.projectId === projectId);
    const resultsToDetach = state.results.filter((r) => r.projectId === projectId);
    const inboxToDetach = state.inbox.filter((i) => i.suggestedProjectId === projectId);
    const partnersToClean = state.partners.filter((p) => p.projectIds.includes(projectId));

    setState((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== projectId),
      stages: prev.stages.filter((s) => s.projectId !== projectId),
      tasks: prev.tasks.map((t) => (t.projectId === projectId ? { ...t, projectId: null } : t)),
      meetings: prev.meetings.map((m) => (m.projectId === projectId ? { ...m, projectId: null } : m)),
      decisions: prev.decisions.map((d) => (d.projectId === projectId ? { ...d, projectId: null } : d)),
      dependencies: prev.dependencies.map((d) => (d.projectId === projectId ? { ...d, projectId: null } : d)),
      financialRecords: prev.financialRecords.map((f) =>
        f.projectId === projectId ? { ...f, projectId: null } : f
      ),
      results: prev.results.map((r) => (r.projectId === projectId ? { ...r, projectId: null } : r)),
      inbox: prev.inbox.map((i) =>
        i.suggestedProjectId === projectId ? { ...i, suggestedProjectId: null } : i
      ),
      partners: prev.partners.map((pt) =>
        pt.projectIds.includes(projectId)
          ? { ...pt, projectIds: pt.projectIds.filter((id) => id !== projectId) }
          : pt
      ),
    }));

    if (subView.type === 'project_detail' && subView.projectId === projectId) {
      setSubView({ type: 'none' });
    }

    persist(async (activeUid) => {
      await Promise.all([
        ...stagesToDelete.map((s) => deleteSubDoc(activeUid, 'stages', s.id)),
        ...tasksToDetach.map((t) => updateSubDocFields(activeUid, 'tasks', t.id, { projectId: null })),
        ...meetingsToDetach.map((m) => updateSubDocFields(activeUid, 'meetings', m.id, { projectId: null })),
        ...decisionsToDetach.map((d) => updateSubDocFields(activeUid, 'decisions', d.id, { projectId: null })),
        ...depsToDetach.map((d) => updateSubDocFields(activeUid, 'dependencies', d.id, { projectId: null })),
        ...finToDetach.map((f) => updateSubDocFields(activeUid, 'financialRecords', f.id, { projectId: null })),
        ...resultsToDetach.map((r) => updateSubDocFields(activeUid, 'results', r.id, { projectId: null })),
        ...inboxToDetach.map((i) => updateSubDocFields(activeUid, 'inbox', i.id, { suggestedProjectId: null })),
        ...partnersToClean.map((pt) =>
          updateSubDocFields(activeUid, 'partners', pt.id, {
            projectIds: pt.projectIds.filter((id) => id !== projectId),
          })
        ),
        deleteSubDoc(activeUid, 'projects', projectId),
      ]);
    });
    notify('Проект удалён, связанные задачи и записи отвязаны');
  };

  const handleAddStage = (projectId: string, title: string) => {
    const projectStages = state.stages.filter((s) => s.projectId === projectId);
    const maxOrder = projectStages.reduce((acc, s) => Math.max(acc, s.order), 0);
    const created: ProjectStage = {
      id: createSafeId('stage'),
      projectId,
      title: clampStr(title.trim(), FIELD_LIMITS.stageTitleMax),
      status: 'pending',
      order: maxOrder + 1,
    };
    setState((prev) => ({ ...prev, stages: [...prev.stages, created] }));
    persist(async (activeUid) => {
      await createSubDoc(activeUid, 'stages', created.id, toStagePayload(activeUid, created));
    });
    notify('Этап проекта добавлен');
  };

  const handleUpdateStage = (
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
  ) => {
    const cleanPatch: typeof patch = { ...patch };
    const firestorePatch: Record<string, unknown> = {};
    if (cleanPatch.code !== undefined) {
      cleanPatch.code = clampStr(cleanPatch.code, 24);
      firestorePatch.code = cleanPatch.code;
    }
    if (cleanPatch.title !== undefined) {
      cleanPatch.title = clampStr(cleanPatch.title, FIELD_LIMITS.stageTitleMax);
      firestorePatch.title = cleanPatch.title;
    }
    if (cleanPatch.description !== undefined) {
      cleanPatch.description = clampStr(cleanPatch.description, 1000);
      firestorePatch.description = cleanPatch.description;
    }
    if (cleanPatch.status !== undefined) firestorePatch.status = cleanPatch.status;
    if (cleanPatch.ownerName !== undefined) {
      cleanPatch.ownerName = clampStr(cleanPatch.ownerName, 120);
      firestorePatch.ownerName = cleanPatch.ownerName;
    }
    if (cleanPatch.expectedArtifact !== undefined) {
      cleanPatch.expectedArtifact = clampStr(cleanPatch.expectedArtifact, 500);
      firestorePatch.expectedArtifact = cleanPatch.expectedArtifact;
    }
    if (cleanPatch.isCriticalPath !== undefined) {
      firestorePatch.isCriticalPath = Boolean(cleanPatch.isCriticalPath);
    }
    if (cleanPatch.verificationStatus !== undefined) {
      firestorePatch.verificationStatus = cleanPatch.verificationStatus;
    }
    if ('verifiedResult' in cleanPatch) {
      cleanPatch.verifiedResult = clampStr(cleanPatch.verifiedResult ?? '', FIELD_LIMITS.projectShortMax);
      firestorePatch.verifiedResult = cleanPatch.verifiedResult;
    }

    setState((prev) => ({
      ...prev,
      stages: prev.stages.map((s) => (s.id === stageId ? { ...s, ...cleanPatch } : s)),
    }));
    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'stages', stageId, firestorePatch);
    });
    notify('Направление обновлено');
  };

  const handleDeleteStage = (stageId: string) => {
    setState((prev) => ({
      ...prev,
      stages: prev.stages.filter((s) => s.id !== stageId),
    }));
    persist(async (activeUid) => {
      await deleteSubDoc(activeUid, 'stages', stageId);
    });
    notify('Этап удалён');
  };

  // --- Bulk & Voice Handlers ---
  const handleMoveNonUrgentToFriday = (fromDay: WeekDayKey) => {
    const updatedTasks: Task[] = [];
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (
          t.plannedDay === fromDay &&
          t.status !== 'done' &&
          t.status !== 'closed' &&
          !t.isMainResult &&
          !t.isFocus
        ) {
          const moved = rescheduleTaskPlan(
            t,
            'this_week',
            'fri',
            'Разгрузка дня: перенос несрочного на пятницу'
          );
          updatedTasks.push(moved);
          return moved;
        }
        return t;
      }),
    }));

    persist(async (activeUid) => {
      await Promise.all(
        updatedTasks.map((t) =>
          updateSubDocFields(activeUid, 'tasks', t.id, {
            plannedPeriod: t.plannedPeriod,
            plannedDay: t.plannedDay ?? null,
            history: t.history,
          })
        )
      );
    });
    notify('Несрочные дела перенесены на пятницу с сохранением исходных дедлайнов');
  };

  const handleApplyVoiceProposals = (items: VoiceProposalItem[]) => {
    const createdMeetings: Meeting[] = [];
    const createdInbox: InboxItem[] = [];
    const createdTasks: Task[] = [];
    const createdPeople: Person[] = [];
    const updatedProjectNotes: { id: string; currentState: string }[] = [];
    const rescheduledTasks: Task[] = [];

    setState((prev) => {
      let nextTasks = [...prev.tasks];
      const nextMeetings: Meeting[] = [...prev.meetings];
      const nextInbox = [...prev.inbox];
      const nextProjects = [...prev.projects];
      const nextPeople = [...prev.people];

      items.forEach((item) => {
        if (item.kind === 'reschedule' && item.rescheduleFromDay && item.rescheduleToDay) {
          const targetIds = new Set(item.affectedTaskIds ?? []);
          nextTasks = nextTasks.map((t) => {
            if (targetIds.has(t.id) && t.status !== 'closed') {
              const moved = rescheduleTaskPlan(
                t,
                'this_week',
                item.rescheduleToDay,
                `Голосовой перенос с ${item.rescheduleFromDay} на ${item.rescheduleToDay}`
              );
              rescheduledTasks.push(moved);
              return moved;
            }
            return t;
          });
          return;
        }

        if (item.kind === 'meeting') {
          const currentWeekDays = getCalendarWeekDaysForOffset(0);
          const dayInfo = currentWeekDays.find((d) => d.key === (item.dayKey ?? getTodayKey()));
          const dt = dayInfo ? parseIsoToDate(dayInfo.isoDate) : new Date();
          const meeting: Meeting = {
            id: createSafeId('meet-v'),
            title: item.title,
            dateLabel: formatMeetingDateLabel(dt.getFullYear(), dt.getMonth(), dt.getDate(), dt.getDay()),
            dayKey: item.dayKey ?? getTodayKey(),
            startTime: item.startTime ?? '14:00',
            durationMinutes: 45,
            participants: ['Вы'],
            location: 'Слот из голосовой записи',
            projectId: item.projectId,
            agenda: item.title,
            notes: '',
            decisions: [],
            commitmentsDraft: [],
            source: 'voice_parsed',
          };
          nextMeetings.push(meeting);
          createdMeetings.push(meeting);
          return;
        }

        if (item.kind === 'idea_later') {
          const inboxItem: InboxItem = {
            id: createSafeId('inb-v'),
            rawText: item.title,
            itemType: 'idea',
            suggestedProjectId: item.projectId,
            isLater: true,
            createdAt: formatTodayShortRu(),
            source: 'voice_parsed',
          };
          nextInbox.unshift(inboxItem);
          createdInbox.push(inboxItem);
          return;
        }

        if (item.kind === 'project_note') {
          if (item.projectId) {
            const projIdx = nextProjects.findIndex((p) => p.id === item.projectId);
            if (projIdx >= 0) {
              const nextCurrentState = `${nextProjects[projIdx].currentState} · Заметка: ${item.title}`;
              nextProjects[projIdx] = {
                ...nextProjects[projIdx],
                currentState: nextCurrentState,
              };
              updatedProjectNotes.push({ id: nextProjects[projIdx].id, currentState: nextCurrentState });
            }
          } else {
            const inboxItem: InboxItem = {
              id: createSafeId('inb-v'),
              rawText: item.title,
              itemType: 'question',
              suggestedProjectId: null,
              isLater: false,
              createdAt: formatTodayShortRu(),
              source: 'voice_parsed',
            };
            nextInbox.unshift(inboxItem);
            createdInbox.push(inboxItem);
          }
          return;
        }

        if (item.kind === 'delegation') {
          let assignee = nextPeople.find((p) => p.name === item.assigneeName);
          if (!assignee && item.assigneeName && item.assigneeName !== 'Уточнить исполнителя') {
            assignee = {
              id: createSafeId('person-v'),
              name: item.assigneeName,
              role: 'Участник',
            };
            nextPeople.push(assignee);
            createdPeople.push(assignee);
          }
          const task: Task = {
            id: createSafeId('task-v'),
            title: item.title,
            status: 'delegated',
            projectId: item.projectId,
            assigneeId: assignee?.id ?? nextPeople[0]?.id ?? 'person-owner',
            creatorId: 'person-owner',
            waitingOn: assignee?.name ?? item.assigneeName ?? 'Исполнитель',
            expectedArtifact: 'Подтверждённый результат',
            plannedPeriod: item.plannedPeriod,
            plannedDay: item.dayKey,
            subtasks: [],
            dependencies: [],
            source: 'voice_parsed',
            verificationStatus: 'confirmed',
            history: [{ id: createSafeId('h'), timestamp: 'Сегодня', action: 'Создано голосом и поручено' }],
          };
          nextTasks.unshift(task);
          createdTasks.push(task);
          return;
        }

        const task: Task = {
          id: createSafeId('task-v'),
          title: item.title,
          status: item.plannedPeriod === 'today' ? 'today' : 'in_progress',
          projectId: item.projectId,
          assigneeId: 'person-owner',
          creatorId: 'person-owner',
          plannedPeriod: item.plannedPeriod,
          plannedDay: item.dayKey,
          subtasks: [],
          dependencies: [],
          source: 'voice_parsed',
          verificationStatus: 'confirmed',
          history: [{ id: createSafeId('h'), timestamp: 'Сегодня', action: 'Создано голосом' }],
        };
        nextTasks.unshift(task);
        createdTasks.push(task);
      });

      return {
        ...prev,
        tasks: nextTasks,
        meetings: nextMeetings,
        inbox: nextInbox,
        projects: nextProjects,
        people: nextPeople,
      };
    });

    persist(async (activeUid) => {
      await Promise.all([
        ...createdPeople.map((p) => createSubDoc(activeUid, 'people', p.id, toPersonPayload(activeUid, p))),
        ...createdMeetings.map((m) => createSubDoc(activeUid, 'meetings', m.id, toMeetingPayload(activeUid, m))),
        ...createdInbox.map((i) => createSubDoc(activeUid, 'inbox', i.id, toInboxItemPayload(activeUid, i))),
        ...createdTasks.map((t) => createSubDoc(activeUid, 'tasks', t.id, toTaskPayload(activeUid, t))),
        ...updatedProjectNotes.map((p) =>
          updateSubDocFields(activeUid, 'projects', p.id, { currentState: p.currentState })
        ),
        ...rescheduledTasks.map((t) =>
          updateSubDocFields(activeUid, 'tasks', t.id, {
            plannedPeriod: t.plannedPeriod,
            plannedDay: t.plannedDay ?? null,
            history: t.history,
          })
        ),
      ]);
    });

    notify(`Сохранено действий: ${items.length}`);
  };

  // --- Inbox / Stream Handlers ---
  const handleUpdateInboxItem = (
    itemId: string,
    patch: Partial<Pick<InboxItem, 'rawText' | 'itemType' | 'suggestedProjectId' | 'suggestedNextStep'>>
  ) => {
    const cleanPatch: Partial<InboxItem> = { ...patch };
    if (cleanPatch.rawText !== undefined) {
      cleanPatch.rawText = clampStr(cleanPatch.rawText, FIELD_LIMITS.inboxRawTextMax);
    }
    if ('suggestedNextStep' in cleanPatch) {
      cleanPatch.suggestedNextStep = cleanPatch.suggestedNextStep
        ? clampStr(cleanPatch.suggestedNextStep, FIELD_LIMITS.taskNoteMax)
        : undefined;
    }

    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((item) => (item.id === itemId ? { ...item, ...cleanPatch } : item)),
    }));

    const firestorePatch: Record<string, unknown> = {};
    if (cleanPatch.rawText !== undefined) firestorePatch.rawText = cleanPatch.rawText;
    if (cleanPatch.itemType !== undefined) firestorePatch.itemType = cleanPatch.itemType;
    if ('suggestedProjectId' in cleanPatch) firestorePatch.suggestedProjectId = cleanPatch.suggestedProjectId ?? null;
    if ('suggestedNextStep' in cleanPatch) firestorePatch.suggestedNextStep = cleanPatch.suggestedNextStep ?? '';

    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'inbox', itemId, firestorePatch);
    });
    notify('Запись в «Потоке» обновлена');
  };

  const handleRouteInboxItem = (
    itemId: string,
    action: 'do_today' | 'schedule' | 'delegate' | 'wait' | 'later' | 'unarchive' | 'close',
    options?: {
      projectId?: string | null;
      period?: PlannedPeriod;
      dayKey?: WeekDayKey;
      assigneeId?: string;
      waitingOn?: string;
    }
  ) => {
    const item = state.inbox.find((i) => i.id === itemId);
    if (!item) return;

    if (action === 'later') {
      setState((prev) => ({
        ...prev,
        inbox: prev.inbox.map((i) => (i.id === itemId ? { ...i, isLater: true } : i)),
      }));
      persist(async (activeUid) => {
        await updateSubDocFields(activeUid, 'inbox', itemId, { isLater: true });
      });
      notify('Сохранено в «Потом»');
      return;
    }

    if (action === 'unarchive') {
      setState((prev) => ({
        ...prev,
        inbox: prev.inbox.map((i) => (i.id === itemId ? { ...i, isLater: false } : i)),
      }));
      persist(async (activeUid) => {
        await updateSubDocFields(activeUid, 'inbox', itemId, { isLater: false });
      });
      notify('Возвращено на разбор в «Поток»');
      return;
    }

    if (action === 'close') {
      if (item.id.startsWith('inb-yg-') || item.source === 'yougile_bedrin') {
        addDismissedYouGileIds([item.id, item.id.replace(/^inb-yg-/, '')]);
      }
      setState((prev) => ({
        ...prev,
        inbox: prev.inbox.filter((i) => i.id !== itemId),
      }));
      persist(async (activeUid) => {
        await deleteSubDoc(activeUid, 'inbox', itemId);
      });
      notify('Запись убрана из «Потока»');
      return;
    }

    const externalId = item.id.startsWith('inb-yg-') ? item.id.slice('inb-yg-'.length) : undefined;
    if (externalId || item.source === 'yougile_bedrin') {
      addDismissedYouGileIds([item.id, externalId ?? '']);
    }

    const assigneeObj = state.people.find((p) => p.id === (options?.assigneeId ?? 'person-owner'));
    const plannedPeriod = action === 'do_today' ? 'today' : options?.period ?? 'this_week';
    const plannedDay = action === 'do_today' ? getTodayKey() : options?.dayKey;

    const newTask: Task = {
      id: createSafeId('task-inb'),
      externalId,
      title: clampStr(item.rawText, FIELD_LIMITS.taskTitleMax),
      nextStep: item.suggestedNextStep,
      status:
        action === 'do_today'
          ? 'today'
          : action === 'delegate'
            ? 'delegated'
            : action === 'wait'
              ? 'waiting'
              : 'in_progress',
      projectId: options?.projectId ?? item.suggestedProjectId ?? null,
      assigneeId: options?.assigneeId ?? 'person-owner',
      creatorId: 'person-owner',
      waitingOn:
        action === 'wait'
          ? options?.waitingOn ?? 'Внешний ответ'
          : action === 'delegate'
            ? assigneeObj?.name ?? 'Исполнитель'
            : undefined,
      plannedPeriod,
      plannedDay,
      subtasks: [],
      dependencies: [],
      source: item.source,
      verificationStatus: 'confirmed',
      history: [{ id: createSafeId('h'), timestamp: 'Сегодня', action: 'Разобрано из «Потока»' }],
    };

    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.filter((i) => i.id !== itemId),
      tasks: [newTask, ...prev.tasks],
    }));

    persist(async (activeUid) => {
      await Promise.all([
        deleteSubDoc(activeUid, 'inbox', itemId),
        createSubDoc(activeUid, 'tasks', newTask.id, toTaskPayload(activeUid, newTask)),
      ]);
    });
    notify('Запись переведена в работу');
  };

  // --- Meeting Handlers ---
  const handleAddMeeting = (input: {
    title: string;
    dayKey: WeekDayKey;
    startTime: string;
    durationMinutes: number;
    projectId: string | null;
    location?: string;
    agenda?: string;
    weekOffset?: number;
  }) => {
    const targetWeekDays = getCalendarWeekDaysForOffset(input.weekOffset ?? 0);
    const dayObj = targetWeekDays.find((d) => d.key === input.dayKey);
    const dt = dayObj ? parseIsoToDate(dayObj.isoDate) : new Date();
    const dateLabel = formatMeetingDateLabel(dt.getFullYear(), dt.getMonth(), dt.getDate(), dt.getDay());

    const created: Meeting = {
      id: createSafeId('meet'),
      title: clampStr(input.title.trim(), FIELD_LIMITS.meetingTitleMax),
      dateLabel,
      dayKey: input.dayKey,
      startTime: clampStr(input.startTime || '10:00', 16),
      durationMinutes: input.durationMinutes || 45,
      participants: ['Вы'],
      location: input.location ? clampStr(input.location, 200) : undefined,
      projectId: input.projectId ?? null,
      agenda: clampStr(input.agenda ?? input.title, FIELD_LIMITS.meetingAgendaMax),
      notes: '',
      decisions: [],
      commitmentsDraft: [],
      source: 'user',
    };
    setState((prev) => ({
      ...prev,
      meetings: [...prev.meetings, created],
    }));
    persist(async (activeUid) => {
      await createSubDoc(activeUid, 'meetings', created.id, toMeetingPayload(activeUid, created));
    });
    notify(`Встреча «${created.title}» добавлена`);
  };

  const handleUpdateMeetingDetails = (
    meetingId: string,
    patch: Partial<
      Pick<
        Meeting,
        | 'title'
        | 'dayKey'
        | 'dateLabel'
        | 'startTime'
        | 'durationMinutes'
        | 'projectId'
        | 'location'
        | 'meetingUrl'
        | 'participants'
        | 'agenda'
        | 'commitmentsDraft'
      >
    >
  ) => {
    const cleanPatch = { ...patch };
    if ('meetingUrl' in cleanPatch) {
      cleanPatch.meetingUrl = isSafeHttpUrl(cleanPatch.meetingUrl) ?? undefined;
    }

    setState((prev) => ({
      ...prev,
      meetings: prev.meetings.map((m) => (m.id === meetingId ? { ...m, ...cleanPatch } : m)),
    }));

    const firestorePatch: Record<string, unknown> = {};
    if (cleanPatch.title !== undefined) firestorePatch.title = clampStr(cleanPatch.title, FIELD_LIMITS.meetingTitleMax);
    if (cleanPatch.dayKey !== undefined) firestorePatch.dayKey = cleanPatch.dayKey;
    if (cleanPatch.dateLabel !== undefined) firestorePatch.dateLabel = clampStr(cleanPatch.dateLabel, FIELD_LIMITS.dateLabelMax);
    if (cleanPatch.startTime !== undefined) firestorePatch.startTime = clampStr(cleanPatch.startTime, 16);
    if (cleanPatch.durationMinutes !== undefined) firestorePatch.durationMinutes = cleanPatch.durationMinutes;
    if ('projectId' in cleanPatch) firestorePatch.projectId = cleanPatch.projectId ?? null;
    if ('location' in cleanPatch) firestorePatch.location = clampStr(cleanPatch.location ?? '', 200);
    if ('meetingUrl' in cleanPatch) firestorePatch.meetingUrl = clampStr(cleanPatch.meetingUrl ?? '', 500);
    if (cleanPatch.participants !== undefined) firestorePatch.participants = cleanPatch.participants.slice(0, FIELD_LIMITS.arraySmallMax);
    if (cleanPatch.agenda !== undefined) firestorePatch.agenda = clampStr(cleanPatch.agenda, FIELD_LIMITS.meetingAgendaMax);
    if (cleanPatch.commitmentsDraft !== undefined) {
      firestorePatch.commitmentsDraft = cleanPatch.commitmentsDraft.slice(0, FIELD_LIMITS.arraySmallMax);
    }

    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'meetings', meetingId, firestorePatch);
    });
    notify('Встреча обновлена');
  };

  const handleDeleteMeeting = (meetingId: string) => {
    setState((prev) => ({
      ...prev,
      meetings: prev.meetings.filter((m) => m.id !== meetingId),
    }));
    if (selectedMeetingId === meetingId) {
      setSelectedMeetingId(null);
    }
    persist(async (activeUid) => {
      await deleteSubDoc(activeUid, 'meetings', meetingId);
    });
    notify('Встреча удалена');
  };

  // --- Dependency Handlers ---
  const handleAddDependency = (dep: Omit<Dependency, 'id'>) => {
    const created: Dependency = { ...dep, id: createSafeId('dep') };
    setState((prev) => ({ ...prev, dependencies: [created, ...prev.dependencies] }));
    persist(async (activeUid) => {
      await createSubDoc(activeUid, 'dependencies', created.id, toDependencyPayload(activeUid, created));
    });
    notify('Внешняя зависимость добавлена');
  };

  const handleUpdateDependency = (depId: string, patch: Partial<Omit<Dependency, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      dependencies: prev.dependencies.map((d) => (d.id === depId ? { ...d, ...patch } : d)),
    }));
    const firestorePatch: Record<string, unknown> = {};
    if ('projectId' in patch) firestorePatch.projectId = patch.projectId ?? null;
    if (patch.waitingOn !== undefined) firestorePatch.waitingOn = clampStr(patch.waitingOn, FIELD_LIMITS.waitingOnMax);
    if (patch.expectedArtifact !== undefined) {
      firestorePatch.expectedArtifact = clampStr(patch.expectedArtifact, FIELD_LIMITS.taskNoteMax);
    }
    if (patch.status !== undefined) firestorePatch.status = patch.status;

    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'dependencies', depId, firestorePatch);
    });
    notify('Зависимость обновлена');
  };

  const handleDeleteDependency = (depId: string) => {
    setState((prev) => ({
      ...prev,
      dependencies: prev.dependencies.filter((d) => d.id !== depId),
    }));
    persist(async (activeUid) => {
      await deleteSubDoc(activeUid, 'dependencies', depId);
    });
    notify('Зависимость удалена');
  };

  const handleSelectBrandVariant = (variant: BrandVariant) => {
    setBrandVariant(variant);
    try {
      window.localStorage.setItem('weekflow_brand_variant', variant);
    } catch {
      // ignore
    }
    const brandName = BRAND_VARIANTS.find((b) => b.id === variant)?.name || 'Суть';
    notify(`Бренд переключён на «${brandName}»`);
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weekflow-backup-${getTodayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Резервная копия выгружена');
  };

  const handleRestoreBackup = async (parsedState: AppState) => {
    if (!parsedState || !Array.isArray(parsedState.projects) || !Array.isArray(parsedState.tasks)) {
      throw new Error('Файл резервной копии повреждён или имеет несовместимую структуру.');
    }

    setState((prev) => ({
      ...prev,
      ...parsedState,
      isAuthenticated: prev.isAuthenticated,
    }));

    if (canSync && uid) {
      await restoreWorkspaceToFirestore(uid, parsedState, {
        name: firebaseUser?.displayName || 'Владелец',
        email: firebaseUser?.email || '',
      });
    }

    handleAddSyncLog({
      provider: 'backup',
      timestamp: formatNowTimestampRu(),
      status: 'ok',
      message: `Рабочее пространство успешно восстановлено: ${parsedState.projects.length} проектов, ${parsedState.tasks.length} задач.`,
    });

    notify('Резервная копия успешно восстановлена');
  };

  const handleMigratePortfolioToDec10 = () => {
    const freshPortfolioState: AppState = {
      ...state,
      projects: INITIAL_APP_STATE.projects,
      stages: INITIAL_APP_STATE.stages,
      tasks: INITIAL_APP_STATE.tasks,
      partners: INITIAL_APP_STATE.partners,
      people: INITIAL_APP_STATE.people,
      dependencies: INITIAL_APP_STATE.dependencies,
      decisions: INITIAL_APP_STATE.decisions,
      commitments: INITIAL_APP_STATE.commitments,
      evidence: INITIAL_APP_STATE.evidence,
      inbox: INITIAL_APP_STATE.inbox,
      bedrinCandidates: INITIAL_APP_STATE.bedrinCandidates,
      weeklyReview: INITIAL_APP_STATE.weeklyReview,
    };

    setState(freshPortfolioState);
    if (subView.type === 'project_detail') {
      setSubView({ type: 'none' });
      setActiveTab('projects');
    }

    if (canSync && uid) {
      void migratePortfolioInFirestore(uid, freshPortfolioState).catch((err) => {
        notify(`Ошибка облачной миграции: ${(err as Error)?.message || 'проверьте доступ'}`);
      });
    }

    handleAddSyncLog({
      provider: 'backup',
      timestamp: formatNowTimestampRu(),
      status: 'ok',
      message: `Загружена единая карта проектов от 10.12.2026: ${INITIAL_APP_STATE.projects.length} проекта, ${INITIAL_APP_STATE.stages.length} направления, ${INITIAL_APP_STATE.tasks.length} задач.`,
    });

    notify('Портфель обновлён по единой карте от 10.12.2026');
  };

  const handlePromoteTaskToPeriod = (
    taskId: string,
    period: PlannedPeriod,
    dayKey?: WeekDayKey
  ) => {
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target || target.status === 'closed') return;
    const resolvedDay = period === 'today' ? dayKey ?? getTodayKey() : dayKey ?? target.plannedDay;
    const updated = rescheduleTaskPlan(
      target,
      period,
      resolvedDay,
      period === 'today' ? 'Выбрано в план Сегодня из Умного планировщика' : 'Запланировано на неделю из Умного планировщика'
    );
    const nextStatus =
      period === 'today' && (updated.status === 'inbox' || updated.status === 'in_progress')
        ? 'today'
        : updated.status;
    const finalTask: Task = { ...updated, status: nextStatus };

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? finalTask : t)),
    }));
    persist(async (activeUid) => {
      await updateSubDocFields(activeUid, 'tasks', taskId, {
        status: finalTask.status,
        plannedPeriod: finalTask.plannedPeriod,
        plannedDay: finalTask.plannedDay ?? null,
        history: finalTask.history,
      });
    });
    notify(period === 'today' ? 'Задача добавлена в «Сегодня»' : 'Задача поставлена в план недели');
  };

  const handleImportCalendarMeetings = (incomingMeetings: Meeting[]) => {
    setState((prev) => {
      const nonGcal = prev.meetings.filter((m) => m.source !== 'google_calendar');
      return {
        ...prev,
        meetings: [...incomingMeetings, ...nonGcal],
      };
    });

    persist(async (activeUid) => {
      await replaceGoogleCalendarMeetingsInFirestore(activeUid, incomingMeetings);
    });

    if (incomingMeetings.length > 0) {
      notify(`Встреч из Google Calendar синхронизировано: ${incomingMeetings.length}`);
    }
  };

  const handleCompleteWeeklyReview = (reviewedWeekLabel: string) => {
    const completedAtIso = getTodayIso();
    setState((prev) => ({
      ...prev,
      weeklyReview: {
        ...prev.weeklyReview,
        weekLabel: reviewedWeekLabel || prev.weeklyReview.weekLabel,
        completedAt: completedAtIso,
      },
    }));
    persist(async (activeUid) => {
      await updateWorkspaceFields(activeUid, {
        weeklyReviewWeekLabel: clampStr(reviewedWeekLabel || state.weeklyReview.weekLabel, FIELD_LIMITS.weekLabelMax),
        weeklyReviewCompletedAt: completedAtIso,
      });
    });
    notify('Итоги недели зафиксированы');
  };

  const handleAddManualResult = (title: string, projectId: string | null) => {
    const clean = clampStr(title.trim(), 300);
    if (!clean) return;
    const created: ResultRecord = {
      id: createSafeId('res'),
      title: clean,
      periodType: 'week',
      projectId,
      date: formatTodayShortRu(),
    };
    setState((prev) => ({
      ...prev,
      results: [created, ...prev.results],
    }));
    persist(async (activeUid) => {
      await createSubDoc(activeUid, 'results', created.id, toResultPayload(activeUid, created));
    });
    notify('Фактический результат недели добавлен');
  };

  const handleSaveWeekPlan = (
    targetPeriod: 'next_week' | 'this_week',
    targetWeekLabel: string,
    goals: string[]
  ) => {
    const cleanGoals = goals.map((g) => clampStr(g.trim(), 300)).filter(Boolean).slice(0, 3);
    const approvedAtIso = getTodayIso();

    if (targetPeriod === 'this_week') {
      setState((prev) => ({
        ...prev,
        weeklyReview: {
          ...prev.weeklyReview,
          weekLabel: targetWeekLabel || prev.weeklyReview.weekLabel,
          currentWeekResults: cleanGoals,
          planApprovedAt: approvedAtIso,
        },
      }));
      persist(async (activeUid) => {
        await updateWorkspaceFields(activeUid, {
          weeklyReviewWeekLabel: clampStr(targetWeekLabel || state.weeklyReview.weekLabel, FIELD_LIMITS.weekLabelMax),
          weeklyReviewCurrentWeekResults: cleanGoals,
          weeklyReviewPlanApprovedAt: approvedAtIso,
        });
      });
    } else {
      setState((prev) => ({
        ...prev,
        weeklyReview: {
          ...prev.weeklyReview,
          nextWeekLabel: targetWeekLabel,
          nextWeekResults: cleanGoals,
          planApprovedAt: approvedAtIso,
        },
      }));
      persist(async (activeUid) => {
        await updateWorkspaceFields(activeUid, {
          weeklyReviewNextWeekLabel: clampStr(targetWeekLabel, FIELD_LIMITS.weekLabelMax),
          weeklyReviewNextWeekResults: cleanGoals,
          weeklyReviewPlanApprovedAt: approvedAtIso,
        });
      });
    }
    notify('План и цели недели утверждены');
  };

  const handleApplyProposedPlan = (
    targetPeriod: 'next_week' | 'this_week',
    slots: ProposedWeekSlot[]
  ) => {
    const chosen = slots.filter((s) => s.selected);
    if (chosen.length === 0) return;

    const inboxToRemoveIds: string[] = [];
    const createdTasks: Task[] = [];
    const updatedTasks: Task[] = [];
    const dismissedYg: string[] = [];

    const existingInboxMap = new Map(state.inbox.map((i) => [i.id, i]));
    const existingTaskMap = new Map(state.tasks.map((t) => [t.id, t]));

    chosen.forEach((slot) => {
      if (slot.sourceKind === 'inbox') {
        const inb = existingInboxMap.get(slot.sourceId);
        if (!inb) return;
        const extId = inb.id.startsWith('inb-yg-') ? inb.id.slice('inb-yg-'.length) : undefined;
        if (extId || inb.source === 'yougile_bedrin') {
          dismissedYg.push(inb.id, extId ?? '');
        }
        inboxToRemoveIds.push(inb.id);
        createdTasks.push({
          id: createSafeId('task-plan'),
          externalId: extId,
          title: clampStr(inb.rawText, FIELD_LIMITS.taskTitleMax),
          nextStep: inb.suggestedNextStep,
          status: 'in_progress',
          projectId: slot.projectId,
          assigneeId: 'person-owner',
          creatorId: 'person-owner',
          plannedPeriod: targetPeriod,
          plannedDay: slot.recommendedDay,
          subtasks: [],
          dependencies: [],
          source: inb.source,
          verificationStatus: 'confirmed',
          history: [
            {
              id: createSafeId('h'),
              timestamp: 'План недели',
              action: 'Включено в расписание недели из «Потока»',
            },
          ],
        });
      } else {
        const t = existingTaskMap.get(slot.sourceId);
        if (!t || t.status === 'closed') return;
        updatedTasks.push(
          rescheduleTaskPlan(t, targetPeriod, slot.recommendedDay, 'Распределено в плане недели')
        );
      }
    });

    if (dismissedYg.length > 0) {
      addDismissedYouGileIds(dismissedYg);
    }

    const removedInboxSet = new Set(inboxToRemoveIds);
    const updatedTaskMap = new Map(updatedTasks.map((t) => [t.id, t]));

    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.filter((i) => !removedInboxSet.has(i.id)),
      tasks: [
        ...createdTasks,
        ...prev.tasks.map((t) => updatedTaskMap.get(t.id) ?? t),
      ],
    }));

    persist(async (activeUid) => {
      await Promise.all([
        ...inboxToRemoveIds.map((id) => deleteSubDoc(activeUid, 'inbox', id)),
        ...createdTasks.map((t) => createSubDoc(activeUid, 'tasks', t.id, toTaskPayload(activeUid, t))),
        ...updatedTasks.map((t) =>
          updateSubDocFields(activeUid, 'tasks', t.id, {
            plannedPeriod: t.plannedPeriod,
            plannedDay: t.plannedDay ?? null,
            history: t.history,
          })
        ),
      ]);
    });

    notify(`Разложено по дням недели: ${createdTasks.length + updatedTasks.length}`);
  };

  const navItems: { key: RootTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { key: 'today', label: 'Сегодня', icon: <Sun className="w-5 h-5" /> },
    { key: 'week', label: 'Неделя', icon: <CalendarDays className="w-5 h-5" /> },
    { key: 'projects', label: 'Проекты', icon: <FolderKanban className="w-5 h-5" /> },
    { key: 'stream', label: 'Поток', icon: <Inbox className="w-5 h-5" />, badge: inboxBadgeCount },
  ];

  const renderMainContent = () => {
    if (subView.type === 'project_detail') {
      const proj = state.projects.find((p) => p.id === subView.projectId);
      if (proj) {
        return (
          <ProjectDetailView
            project={proj}
            allProjects={state.projects}
            stages={state.stages}
            tasks={state.tasks}
            partners={state.partners}
            people={state.people}
            decisions={state.decisions}
            onBack={() => setSubView({ type: 'none' })}
            onSelectTask={(t) => setSelectedTaskId(t.id)}
            onUpdateProjectFields={(projectId, patch) => {
              const clampedPatch: typeof patch = { ...patch };
              if (clampedPatch.name !== undefined) {
                clampedPatch.name = clampStr(clampedPatch.name, FIELD_LIMITS.projectNameMax);
              }
              if (clampedPatch.purpose !== undefined) {
                clampedPatch.purpose = clampStr(clampedPatch.purpose, FIELD_LIMITS.projectTextMax);
              }
              if (clampedPatch.expectedOutcome !== undefined) {
                clampedPatch.expectedOutcome = clampStr(
                  clampedPatch.expectedOutcome,
                  FIELD_LIMITS.projectTextMax
                );
              }
              if (clampedPatch.currentState !== undefined) {
                clampedPatch.currentState = clampStr(
                  clampedPatch.currentState,
                  FIELD_LIMITS.projectTextMax
                );
              }
              if (clampedPatch.nearestResult !== undefined) {
                clampedPatch.nearestResult = clampStr(
                  clampedPatch.nearestResult,
                  FIELD_LIMITS.projectShortMax
                );
              }
              if (clampedPatch.nextStep !== undefined) {
                clampedPatch.nextStep = clampStr(
                  clampedPatch.nextStep,
                  FIELD_LIMITS.projectShortMax
                );
              }
              if (clampedPatch.criticalPath !== undefined) {
                clampedPatch.criticalPath = clampStr(
                  clampedPatch.criticalPath,
                  FIELD_LIMITS.projectShortMax
                );
              }
              if (clampedPatch.blockers) {
                clampedPatch.blockers = clampedPatch.blockers.slice(0, FIELD_LIMITS.arraySmallMax);
              }
              if (clampedPatch.risks) {
                clampedPatch.risks = clampedPatch.risks.slice(0, FIELD_LIMITS.arraySmallMax);
              }
              if (clampedPatch.economicsSummary) {
                clampedPatch.economicsSummary = clampedPatch.economicsSummary.slice(
                  0,
                  FIELD_LIMITS.arraySmallMax
                );
              }
              if (clampedPatch.modelOptions) {
                clampedPatch.modelOptions = clampedPatch.modelOptions.slice(0, 10);
              }
              if (clampedPatch.corporateEntities) {
                clampedPatch.corporateEntities = clampedPatch.corporateEntities.slice(0, 15);
              }

              setState((prev) => ({
                ...prev,
                projects: prev.projects.map((p) =>
                  p.id === projectId ? { ...p, ...clampedPatch, verificationStatus: 'confirmed' } : p
                ),
              }));
              const safePatch: Record<string, unknown> = {
                ...clampedPatch,
                verificationStatus: 'confirmed',
              };
              persist(async (activeUid) => {
                await updateSubDocFields(activeUid, 'projects', projectId, safePatch);
              });
              notify('Карточка проекта обновлена');
            }}
            onDeleteProject={handleDeleteProject}
            onAddStage={handleAddStage}
            onUpdateStage={handleUpdateStage}
            onDeleteStage={handleDeleteStage}
            onToggleProjectPartner={handleToggleProjectPartner}
            onAddPartnerToProject={(_projectId, partner) => {
              handleAddPartner(partner);
            }}
            onUpdatePartner={handleUpdatePartner}
            onAddPerson={handleAddPerson}
            onUpdatePerson={handleUpdatePerson}
            onAddDecision={(projectId, title, rationale) => {
              const dec: Decision = {
                id: createSafeId('dec'),
                projectId,
                title: clampStr(title, FIELD_LIMITS.taskTitleMax),
                rationale: clampStr(rationale, FIELD_LIMITS.decisionRationaleMax),
                decidedAt: formatTodayShortRu(),
                verificationStatus: 'confirmed',
              };
              setState((prev) => ({
                ...prev,
                decisions: [dec, ...prev.decisions],
              }));
              persist(async (activeUid) => {
                await createSubDoc(activeUid, 'decisions', dec.id, toDecisionPayload(activeUid, dec));
              });
              notify('Решение зафиксировано');
            }}
            onUpdateDecision={(decisionId, patch) => {
              setState((prev) => ({
                ...prev,
                decisions: prev.decisions.map((d) => (d.id === decisionId ? { ...d, ...patch } : d)),
              }));
              const firestorePatch: Record<string, unknown> = {};
              if (patch.title !== undefined) firestorePatch.title = clampStr(patch.title, FIELD_LIMITS.taskTitleMax);
              if (patch.rationale !== undefined) {
                firestorePatch.rationale = clampStr(patch.rationale, FIELD_LIMITS.decisionRationaleMax);
              }
              if (patch.verificationStatus !== undefined) {
                firestorePatch.verificationStatus = patch.verificationStatus;
              }
              persist(async (activeUid) => {
                await updateSubDocFields(activeUid, 'decisions', decisionId, firestorePatch);
              });
              notify('Решение обновлено');
            }}
            onDeleteDecision={(decisionId) => {
              setState((prev) => ({
                ...prev,
                decisions: prev.decisions.filter((d) => d.id !== decisionId),
              }));
              persist(async (activeUid) => {
                await deleteSubDoc(activeUid, 'decisions', decisionId);
              });
              notify('Решение удалено');
            }}
            onTogglePilotHypothesis={(projectId, hypothesisId) => {
              const target = state.projects.find((p) => p.id === projectId);
              if (!target?.pilotConfig) return;
              const nextPilot = {
                ...target.pilotConfig,
                hypotheses: target.pilotConfig.hypotheses.map((h) =>
                  h.id === hypothesisId
                    ? { ...h, status: h.status === 'confirmed' ? ('pending' as const) : ('confirmed' as const) }
                    : h
                ),
              };
              setState((prev) => ({
                ...prev,
                projects: prev.projects.map((p) =>
                  p.id === projectId ? { ...p, pilotConfig: nextPilot } : p
                ),
              }));
              persist(async (activeUid) => {
                await updateSubDocFields(activeUid, 'projects', projectId, { pilotConfig: nextPilot });
              });
            }}
            onSetPilotDecision={(projectId, decision) => {
              const target = state.projects.find((p) => p.id === projectId);
              if (!target?.pilotConfig) return;
              const nextPilot = { ...target.pilotConfig, decision };
              setState((prev) => ({
                ...prev,
                projects: prev.projects.map((p) =>
                  p.id === projectId ? { ...p, pilotConfig: nextPilot } : p
                ),
              }));
              persist(async (activeUid) => {
                await updateSubDocFields(activeUid, 'projects', projectId, { pilotConfig: nextPilot });
              });
              notify('Вердикт по пилоту зафиксирован');
            }}
            onAddProjectTask={(projectId, title) => handleAddTaskQuick(title, 'this_week', undefined, projectId)}
            onRequestConfirm={setConfirmRequest}
          />
        );
      }
    }

    if (subView.type === 'people_partners') {
      return (
        <PeoplePartnersDirectory
          standalone
          partners={state.partners}
          people={state.people}
          projects={state.projects}
          onBack={() => setSubView({ type: 'none' })}
          onAddPartner={handleAddPartner}
          onUpdatePartner={handleUpdatePartner}
          onDeletePartner={handleDeletePartner}
          onAddPerson={handleAddPerson}
          onUpdatePerson={handleUpdatePerson}
          onDeletePerson={handleDeletePerson}
          onRequestConfirm={setConfirmRequest}
        />
      );
    }

    if (subView.type === 'waiting') {
      return (
        <WaitingView
          tasks={state.tasks}
          dependencies={state.dependencies}
          projects={state.projects}
          people={state.people}
          onBack={() => setSubView({ type: 'none' })}
          onSelectTask={(t) => setSelectedTaskId(t.id)}
          onResolveWaitingTask={(taskId) => handleCompleteTask(taskId, 'Ответ получен и вопрос закрыт')}
          onTakeBackToWork={(taskId) => {
            const todayKey = getTodayKey();
            setState((prev) => ({
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === taskId
                  ? { ...t, status: 'today', plannedPeriod: 'today', plannedDay: todayKey, assigneeId: 'person-owner' }
                  : t
              ),
            }));
            persist(async (activeUid) => {
              await updateSubDocFields(activeUid, 'tasks', taskId, {
                status: 'today',
                plannedPeriod: 'today',
                plannedDay: todayKey,
                assigneeId: 'person-owner',
              });
            });
            notify('Задача возвращена вам на сегодня');
          }}
          onAddDependency={handleAddDependency}
          onUpdateDependency={handleUpdateDependency}
          onDeleteDependency={handleDeleteDependency}
          onRequestConfirm={setConfirmRequest}
        />
      );
    }

    if (subView.type === 'weekly_review') {
      return (
        <WeeklyReviewView
          initialMode={subView.initialMode ?? 'review'}
          initialWeekOffset={subView.targetOffset}
          user={state.user}
          weeklyReview={state.weeklyReview}
          tasks={state.tasks}
          inbox={state.inbox}
          projects={state.projects}
          stages={state.stages}
          dependencies={state.dependencies}
          commitments={state.commitments}
          people={state.people}
          meetings={state.meetings}
          results={state.results}
          integrations={state.integrations}
          yougileSyncing={yougileSyncing}
          onBack={() => setSubView({ type: 'none' })}
          onSelectTask={(t) => setSelectedTaskId(t.id)}
          onPromoteTaskToPeriod={handlePromoteTaskToPeriod}
          onDisposeIncompleteTask={(taskId, action: WeeklyDispositionAction, options) => {
            const target = state.tasks.find((t) => t.id === taskId);
            if (!target || target.status === 'closed') return;
            const updated = applyIncompleteDisposition(target, action, {
              targetDay: options?.targetDay,
              assigneeId: options?.assigneeId ?? state.people.find((p) => !p.isOwner)?.id,
              waitingOn: options?.waitingOn,
            });
            setState((prev) => ({
              ...prev,
              tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
            }));
            persist(async (activeUid) => {
              const fields: Record<string, unknown> = {
                status: updated.status,
                plannedPeriod: updated.plannedPeriod,
                plannedDay: updated.plannedDay ?? null,
                assigneeId: updated.assigneeId,
                isFocus: updated.isFocus ?? false,
                isMainResult: updated.isMainResult ?? false,
                history: updated.history,
              };
              if (updated.waitingOn !== undefined) {
                fields.waitingOn = clampStr(updated.waitingOn, FIELD_LIMITS.waitingOnMax);
              }
              if (updated.delayReason !== undefined) {
                fields.delayReason = clampStr(updated.delayReason, FIELD_LIMITS.taskNoteMax);
              }
              await updateSubDocFields(activeUid, 'tasks', taskId, fields);
            });
            notify('Решение по незавершённой задаче сохранено');
          }}
          onAddManualResult={handleAddManualResult}
          onCompleteWeeklyReview={handleCompleteWeeklyReview}
          onSaveWeekPlan={handleSaveWeekPlan}
          onApplyProposedPlan={handleApplyProposedPlan}
          onTakeInboxItemToPlan={(itemId, targetPeriod, dayKey) =>
            handleRouteInboxItem(itemId, 'schedule', {
              period: targetPeriod,
              dayKey,
            })
          }
          onSyncYouGile={handleSyncYouGile}
          onOpenIntegrations={() => setSubView({ type: 'integrations' })}
          onRequestConfirm={setConfirmRequest}
        />
      );
    }

    if (subView.type === 'personal') {
      return (
        <PersonalViews
          initialTab={subView.tab}
          goal={state.goal}
          records={state.financialRecords}
          currencies={state.financeCurrencies}
          incomeCategories={state.financeIncomeCategories}
          expenseCategories={state.financeExpenseCategories}
          projects={state.projects}
          hidden={state.user.privateAmountsHidden}
          onToggleHidden={() => {
            const nextHidden = !state.user.privateAmountsHidden;
            setState((prev) => ({
              ...prev,
              user: { ...prev.user, privateAmountsHidden: nextHidden },
            }));
            persist(async (activeUid) => {
              await updateWorkspaceFields(activeUid, { privateAmountsHidden: nextHidden });
            });
          }}
          onUpdateGoalTarget={(targetAmount, currency) => {
            setState((prev) => ({
              ...prev,
              goal: { ...prev.goal, targetAmount, currency },
            }));
            persist(async (activeUid) => {
              await updateSubDocFields(activeUid, 'goals', state.goal.id, {
                targetAmount,
                currency: clampStr(currency, FIELD_LIMITS.currencyMax),
              });
            });
            notify('Цель финансовой свободы обновлена');
          }}
          onUpdateGoalDetails={(patch: Partial<Pick<Goal, 'title' | 'description' | 'horizon' | 'focusAreas'>>) => {
            const nextGoal: Goal = { ...state.goal, ...patch };
            setState((prev) => ({ ...prev, goal: nextGoal }));
            const firestorePatch: Record<string, unknown> = {};
            if (patch.title !== undefined) firestorePatch.title = clampStr(patch.title, FIELD_LIMITS.goalTitleMax);
            if (patch.description !== undefined) {
              firestorePatch.description = clampStr(patch.description, FIELD_LIMITS.goalDescriptionMax);
            }
            if (patch.horizon !== undefined) firestorePatch.horizon = clampStr(patch.horizon, FIELD_LIMITS.goalHorizonMax);
            if (patch.focusAreas !== undefined) firestorePatch.focusAreas = patch.focusAreas.slice(0, 20);
            persist(async (activeUid) => {
              await updateSubDocFields(activeUid, 'goals', state.goal.id, firestorePatch);
            });
            notify('Личная цель и векторы обновлены');
          }}
          onAddFinancialRecord={(rec: Omit<FinancialRecord, 'id'>) => {
            const created: FinancialRecord = { ...rec, id: createSafeId('fin') };
            setState((prev) => ({
              ...prev,
              financialRecords: [created, ...prev.financialRecords],
            }));
            persist(async (activeUid) => {
              await createSubDoc(
                activeUid,
                'financialRecords',
                created.id,
                toFinancialRecordPayload(activeUid, created)
              );
            });
            notify('Финансовая запись сохранена в личный контур');
          }}
          onUpdateFinancialRecord={(recordId, patch) => {
            setState((prev) => ({
              ...prev,
              financialRecords: prev.financialRecords.map((r) =>
                r.id === recordId ? { ...r, ...patch } : r
              ),
            }));
            const firestorePatch: Record<string, unknown> = {};
            if (patch.amount !== undefined) firestorePatch.amount = patch.amount;
            if (patch.currency !== undefined) firestorePatch.currency = clampStr(patch.currency, FIELD_LIMITS.currencyMax);
            if (patch.date !== undefined) firestorePatch.date = clampStr(patch.date, 32);
            if (patch.category !== undefined) firestorePatch.category = clampStr(patch.category, FIELD_LIMITS.categoryMax);
            if (patch.direction !== undefined) firestorePatch.direction = patch.direction;
            if ('projectId' in patch) firestorePatch.projectId = patch.projectId ?? null;
            if (patch.stageType !== undefined) firestorePatch.stageType = patch.stageType;
            if (patch.isConfirmed !== undefined) firestorePatch.isConfirmed = patch.isConfirmed;
            if ('note' in patch) firestorePatch.note = clampStr(patch.note ?? '', FIELD_LIMITS.taskNoteMax);
            persist(async (activeUid) => {
              await updateSubDocFields(activeUid, 'financialRecords', recordId, firestorePatch);
            });
            notify('Финансовая запись обновлена');
          }}
          onDeleteFinancialRecord={(recordId) => {
            setState((prev) => ({
              ...prev,
              financialRecords: prev.financialRecords.filter((r) => r.id !== recordId),
            }));
            persist(async (activeUid) => {
              await deleteSubDoc(activeUid, 'financialRecords', recordId);
            });
            notify('Финансовая запись удалена');
          }}
          onAddCurrency={(cur) => {
            const nextCurrencies = state.financeCurrencies.includes(cur)
              ? state.financeCurrencies
              : [...state.financeCurrencies, cur];
            setState((prev) => ({
              ...prev,
              financeCurrencies: nextCurrencies,
            }));
            persist(async (activeUid) => {
              await updateWorkspaceFields(activeUid, { financeCurrencies: nextCurrencies });
            });
            notify(`Валюта ${cur} добавлена`);
          }}
          onRemoveCurrency={(cur) => {
            if (state.financeCurrencies.length <= 1) return;
            const nextCurrencies = state.financeCurrencies.filter((c) => c !== cur);
            setState((prev) => ({
              ...prev,
              financeCurrencies: nextCurrencies,
            }));
            persist(async (activeUid) => {
              await updateWorkspaceFields(activeUid, { financeCurrencies: nextCurrencies });
            });
            notify(`Валюта ${cur} удалена`);
          }}
          onAddCategory={(dir, name) => {
            const nextIncome =
              dir === 'income' && !state.financeIncomeCategories.includes(name)
                ? [...state.financeIncomeCategories, name]
                : state.financeIncomeCategories;
            const nextExpense =
              dir === 'expense' && !state.financeExpenseCategories.includes(name)
                ? [...state.financeExpenseCategories, name]
                : state.financeExpenseCategories;
            setState((prev) => ({
              ...prev,
              financeIncomeCategories: nextIncome,
              financeExpenseCategories: nextExpense,
            }));
            persist(async (activeUid) => {
              await updateWorkspaceFields(activeUid, {
                financeIncomeCategories: nextIncome,
                financeExpenseCategories: nextExpense,
              });
            });
            notify(`Категория «${name}» добавлена`);
          }}
          onRemoveCategory={(dir, name) => {
            const nextIncome =
              dir === 'income' && state.financeIncomeCategories.length > 1
                ? state.financeIncomeCategories.filter((c) => c !== name)
                : state.financeIncomeCategories;
            const nextExpense =
              dir === 'expense' && state.financeExpenseCategories.length > 1
                ? state.financeExpenseCategories.filter((c) => c !== name)
                : state.financeExpenseCategories;
            setState((prev) => ({
              ...prev,
              financeIncomeCategories: nextIncome,
              financeExpenseCategories: nextExpense,
            }));
            persist(async (activeUid) => {
              await updateWorkspaceFields(activeUid, {
                financeIncomeCategories: nextIncome,
                financeExpenseCategories: nextExpense,
              });
            });
            notify(`Категория «${name}» удалена`);
          }}
          onRequestConfirm={setConfirmRequest}
          onBack={() => setSubView({ type: 'none' })}
        />
      );
    }

    if (subView.type === 'integrations') {
      return (
        <IntegrationsView
          integrations={state.integrations}
          syncLogs={state.syncLogs}
          fullState={state}
          yougileTokenValue={integrationSecrets.yougileToken}
          calendarUrlValue={integrationSecrets.gcalUrl}
          isCloudSynced={canSync}
          onSaveSecrets={handleSaveIntegrationSecrets}
          onBack={() => setSubView({ type: 'none' })}
          onExportBackup={handleExportBackup}
          onRestoreBackup={handleRestoreBackup}
          onUpdateIntegration={handleUpdateIntegration}
          onAddSyncLog={handleAddSyncLog}
          onRequestConfirm={setConfirmRequest}
          onImportCalendarMeetings={handleImportCalendarMeetings}
          onSyncYouGile={handleSyncYouGile}
        />
      );
    }

    if (subView.type === 'settings') {
      const currentReminders = normalizeReminderPrefs(
        state.user.reminders ?? DEFAULT_REMINDER_PREFERENCES
      );
      return (
        <SettingsView
          themeMode={themeMode}
          paletteId={paletteId}
          brandVariant={brandVariant}
          mainCardBorderStyle={mainCardBorderStyle}
          privateAmountsHidden={state.user.privateAmountsHidden}
          reviewDay={state.user.reviewDay}
          workingDays={state.user.workingDays}
          reminders={currentReminders}
          onChangeThemeMode={setThemeMode}
          onSelectPalette={setPaletteId}
          onSelectBrandVariant={handleSelectBrandVariant}
          onSelectMainCardBorderStyle={(style) => {
            setMainCardBorderStyle(style);
            notify('Выделение карточки «Главное сегодня» обновлено');
          }}
          onTogglePrivateHidden={() => {
            const nextHidden = !state.user.privateAmountsHidden;
            setState((prev) => ({
              ...prev,
              user: { ...prev.user, privateAmountsHidden: nextHidden },
            }));
            persist(async (activeUid) => {
              await updateWorkspaceFields(activeUid, { privateAmountsHidden: nextHidden });
            });
          }}
          onUpdateWorkspaceRhythm={(patch) => {
            setState((prev) => ({
              ...prev,
              user: {
                ...prev.user,
                reviewDay: patch.reviewDay ?? prev.user.reviewDay,
                workingDays: patch.workingDays ?? prev.user.workingDays,
              },
            }));
            persist(async (activeUid) => {
              await updateWorkspaceFields(activeUid, {
                ...(patch.reviewDay ? { reviewDay: patch.reviewDay } : {}),
                ...(patch.workingDays ? { workingDays: patch.workingDays } : {}),
              });
            });
            notify('Рабочий ритм обновлён');
          }}
          onUpdateReminders={(patch: Partial<ReminderPreferences>) => {
            const next = normalizeReminderPrefs({ ...currentReminders, ...patch });
            setState((prev) => ({
              ...prev,
              user: { ...prev.user, reminders: next },
            }));
            persist(async (activeUid) => {
              await updateWorkspaceFields(activeUid, { reminderPrefs: next });
            });
            notify('Настройки напоминаний сохранены');
          }}
          onTestReminder={() => {
            void dispatchAppNotification(
              {
                title: 'Тест мягкого напоминания «Суть»',
                body: 'Уведомления о встречах, дедлайнах, утреннем фокусе и тихих часах настроены корректно.',
              },
              notify
            );
          }}
          onOpenPeopleDirectory={() => setSubView({ type: 'people_partners' })}
          onOpenIntegrations={() => setSubView({ type: 'integrations' })}
          projectsCount={state.projects.length}
          directionsCount={state.stages.length}
          tasksCount={state.tasks.length}
          onMigratePortfolioToDec10={handleMigratePortfolioToDec10}
          onRequestConfirm={setConfirmRequest}
          onBack={() => setSubView({ type: 'none' })}
        />
      );
    }

    switch (activeTab) {
      case 'today':
        return (
          <TodayView
            user={state.user}
            weeklyReview={state.weeklyReview}
            integrations={state.integrations}
            tasks={state.tasks}
            projects={state.projects}
            people={state.people}
            meetings={state.meetings}
            onSelectTask={(t) => setSelectedTaskId(t.id)}
            onQuickComplete={(taskId) => handleCompleteTask(taskId, 'Выполнено')}
            onAddTodayTask={(title, projectId) =>
              handleAddTaskQuick(title, 'today', getTodayKey(), projectId)
            }
            onSelectMeeting={(m) => setSelectedMeetingId(m.id)}
            onOpenWaiting={() => setSubView({ type: 'waiting' })}
            onOpenPersonal={() => setSubView({ type: 'personal', tab: 'goals' })}
            onOpenWeeklyReview={(mode = 'review', offset) =>
              setSubView({ type: 'weekly_review', initialMode: mode, targetOffset: offset })
            }
            onOpenVoiceCapture={() => setVoiceOpen(true)}
            mainCardBorderStyle={mainCardBorderStyle}
          />
        );
      case 'week':
        return (
          <WeekView
            user={state.user}
            weeklyReview={state.weeklyReview}
            tasks={state.tasks}
            meetings={state.meetings}
            projects={state.projects}
            onSelectTask={(t) => setSelectedTaskId(t.id)}
            onSelectMeeting={(m) => setSelectedMeetingId(m.id)}
            onAddDayTask={(title, dayKey, projectId, period = 'this_week') =>
              handleAddTaskQuick(title, period, dayKey, projectId)
            }
            onAddMeeting={handleAddMeeting}
            onRescheduleTask={handleRescheduleTask}
            onOpenWeeklyReview={(mode = 'review', offset) =>
              setSubView({ type: 'weekly_review', initialMode: mode, targetOffset: offset })
            }
            onMoveNonUrgentToFriday={handleMoveNonUrgentToFriday}
            onRequestConfirm={setConfirmRequest}
          />
        );
      case 'projects':
        return (
          <ProjectsView
            projects={state.projects}
            stages={state.stages}
            partners={state.partners}
            people={state.people}
            tasks={state.tasks}
            laterItems={state.inbox.filter((i) => i.isLater)}
            onSelectProject={(proj: Project) =>
              setSubView({ type: 'project_detail', projectId: proj.id })
            }
            onCreateProject={handleCreateProject}
            onOpenStreamLater={() => {
              setSubView({ type: 'none' });
              setActiveTab('stream');
            }}
            onAddPartner={handleAddPartner}
            onUpdatePartner={handleUpdatePartner}
            onDeletePartner={handleDeletePartner}
            onAddPerson={handleAddPerson}
            onUpdatePerson={handleUpdatePerson}
            onDeletePerson={handleDeletePerson}
            onOpenSmartPlanner={() =>
              setSubView({ type: 'weekly_review', initialMode: 'smart' })
            }
            onRequestConfirm={setConfirmRequest}
          />
        );
      case 'stream': {
        const yougileConnected =
          state.integrations.find((i) => i.provider === 'yougile')?.status === 'connected';
        return (
          <StreamView
            items={state.inbox}
            projects={state.projects}
            people={state.people}
            yougileConnected={yougileConnected}
            yougileSyncing={yougileSyncing}
            onSyncYouGile={() => void handleSyncYouGile().catch((e: Error) => notify(e.message))}
            onOpenIntegrations={() => setSubView({ type: 'integrations' })}
            onAddQuickText={(rawText) => {
              const item: InboxItem = {
                id: createSafeId('inb'),
                rawText,
                itemType: 'task',
                suggestedProjectId: null,
                isLater: false,
                createdAt: formatTodayShortRu(),
                source: 'user',
              };
              setState((prev) => ({
                ...prev,
                inbox: [item, ...prev.inbox],
              }));
              persist(async (activeUid) => {
                await createSubDoc(activeUid, 'inbox', item.id, toInboxItemPayload(activeUid, item));
              });
              notify('Добавлено в «Поток»');
            }}
            onUpdateItem={handleUpdateInboxItem}
            onOpenVoiceCapture={() => setVoiceOpen(true)}
            onRouteItem={handleRouteInboxItem}
            onRequestConfirm={setConfirmRequest}
          />
        );
      }
    }
  };

  return (
    <div className="min-h-screen bg-[var(--wf-bg)] text-[var(--wf-ink)] flex flex-col lg:flex-row">
      {/* Desktop Sidebar Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[var(--wf-surface)] border-r border-[var(--wf-border)] px-4 py-6 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="px-2">
            <button
              type="button"
              onClick={() => {
                setSubView({ type: 'none' });
                setActiveTab('today');
              }}
              aria-label="Перейти на экран Сегодня"
              className="inline-flex items-center cursor-pointer"
            >
              <BrandLogo size="md" variant={brandVariant} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setVoiceOpen(true)}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>Голос / запись</span>
          </button>

          <nav className="space-y-1" aria-label="Основная навигация">
            {navItems.map((item) => {
              const isActive = subView.type === 'none' && activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setSubView({ type: 'none' });
                    setActiveTab(item.key);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)]'
                      : 'text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="text-xs tabular-nums opacity-85">{item.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-[var(--wf-border)] space-y-1">
            <p className="px-3 text-xs font-semibold text-[var(--wf-muted)] mb-1">Контекст</p>
            <button
              type="button"
              onClick={() => setSubView({ type: 'waiting' })}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                subView.type === 'waiting'
                  ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] font-semibold'
                  : 'text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Жду ответа</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView({ type: 'people_partners' })}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                subView.type === 'people_partners'
                  ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] font-semibold'
                  : 'text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Люди и партнёры</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView({ type: 'personal', tab: 'goals' })}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                subView.type === 'personal' && subView.tab === 'goals'
                  ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] font-semibold'
                  : 'text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              <Lock className="w-4 h-4" />
              <span>Мои цели</span>
            </button>

            <button
              type="button"
              onClick={() => setSubView({ type: 'integrations' })}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                subView.type === 'integrations'
                  ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] font-semibold'
                  : 'text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              <Plug className="w-4 h-4" />
              <span>Подключения</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView({ type: 'settings' })}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                subView.type === 'settings'
                  ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] font-semibold'
                  : 'text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Настройки</span>
            </button>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-[var(--wf-border)]">
          <PWAInstallButton variant="compact" />
          <div className="px-2 flex items-center justify-between gap-1.5 text-xs text-[var(--wf-muted)]">
            <p className="font-medium text-[var(--wf-ink)] truncate">{state.user.email}</p>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setThemeMode((m) => (m === 'light' ? 'dark' : 'light'))}
                aria-label={themeMode === 'light' ? 'Включить тёмный режим' : 'Включить светлый режим'}
                className="min-h-[34px] min-w-[34px] rounded-lg border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] text-[var(--wf-ink)] flex items-center justify-center cursor-pointer"
              >
                {themeMode === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              {firebaseUser && !isPreviewMode && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  aria-label="Выйти из аккаунта"
                  className="min-h-[34px] min-w-[34px] rounded-lg border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] text-[var(--wf-muted)] hover:text-[var(--wf-ink)] flex items-center justify-center cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-13 bg-[var(--wf-surface)]/95 backdrop-blur-md border-b border-[var(--wf-border)] px-4 flex items-center justify-between pt-safe">
        <button
          type="button"
          onClick={() => {
            setSubView({ type: 'none' });
            setActiveTab('today');
          }}
          aria-label="Перейти на экран Сегодня"
          className="inline-flex items-center shrink-0 cursor-pointer"
        >
          <BrandLogo size="sm" variant={brandVariant} />
        </button>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setVoiceOpen(true)}
            aria-label="Голосовая и быстрая запись"
            className="min-h-[40px] px-3 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Голос</span>
          </button>

          <button
            type="button"
            onClick={() => setProfileMenuOpen((prev) => !prev)}
            aria-label="Личное и подключения"
            className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <User className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
            <span>Моё</span>
          </button>

          {profileMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-56 bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl shadow-lg py-1.5 z-50">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setSubView({ type: 'personal', tab: 'goals' });
                }}
                className="w-full min-h-[42px] px-4 text-left text-xs font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] cursor-pointer"
              >
                Мои цели (приватно)
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setSubView({ type: 'personal', tab: 'money' });
                }}
                className="w-full min-h-[42px] px-4 text-left text-xs font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] cursor-pointer"
              >
                Мои деньги (RUB / USDT)
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setSubView({ type: 'people_partners' });
                }}
                className="w-full min-h-[42px] px-4 text-left text-xs font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] cursor-pointer"
              >
                Люди и партнёры
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setSubView({ type: 'waiting' });
                }}
                className="w-full min-h-[42px] px-4 text-left text-xs font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] cursor-pointer"
              >
                Жду ответа
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setSubView({ type: 'integrations' });
                }}
                className="w-full min-h-[42px] px-4 text-left text-xs font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] cursor-pointer"
              >
                Подключения и бэкап
              </button>
              <div className="my-1 border-t border-[var(--wf-border)]" />
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setSubView({ type: 'settings' });
                }}
                className="w-full min-h-[42px] px-4 text-left text-xs font-semibold text-[var(--wf-accent-text)] hover:bg-[var(--wf-bg)] flex items-center justify-between cursor-pointer"
              >
                <span>Настройки (тема и палитры)</span>
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setThemeMode((m) => (m === 'light' ? 'dark' : 'light'));
                }}
                className="w-full min-h-[42px] px-4 text-left text-xs font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center justify-between cursor-pointer"
              >
                <span>{themeMode === 'light' ? 'Включить тёмный режим' : 'Включить светлый режим'}</span>
                {themeMode === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              </button>
              <div className="px-3 py-1.5">
                <PWAInstallButton variant="compact" />
              </div>
              {firebaseUser && !isPreviewMode && (
                <>
                  <div className="my-1 border-t border-[var(--wf-border)]" />
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      void handleSignOut();
                    }}
                    className="w-full min-h-[42px] px-4 text-left text-xs font-medium text-[var(--wf-danger-text)] hover:bg-[var(--wf-bg)] flex items-center justify-between cursor-pointer"
                  >
                    <span>Выйти из аккаунта</span>
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-10">
        <div className="max-w-6xl mx-auto">{renderMainContent()}</div>
      </main>

      {/* Mobile Bottom Navigation (Strictly 4 tabs) */}
      {subView.type === 'none' && (
        <nav
          aria-label="Нижняя навигация"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--wf-surface)]/95 backdrop-blur-md border-t border-[var(--wf-border)] grid grid-cols-4 h-16 pb-safe"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex flex-col items-center justify-center relative cursor-pointer ${
                  isActive ? 'text-[var(--wf-accent-text)]' : 'text-[var(--wf-muted)]'
                }`}
              >
                {item.icon}
                <span className="text-[11px] font-semibold mt-0.5 whitespace-nowrap">
                  {item.label}
                </span>
                {item.badge ? (
                  <span className="absolute top-1.5 right-4 text-[10px] font-bold text-[var(--wf-accent-text)] tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      )}

      {/* Modals & Sheets */}
      <VoiceCaptureSheet
        isOpen={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        projects={state.projects}
        people={state.people}
        tasks={state.tasks}
        onApplyProposals={handleApplyVoiceProposals}
      />

      <TaskDetailModal
        key={selectedTask?.id ?? 'task-none'}
        task={selectedTask}
        projects={state.projects}
        people={state.people}
        onClose={() => setSelectedTaskId(null)}
        onUpdateTask={handleUpdateTask}
        onDeleteTask={handleDeleteTask}
        onCompleteTask={handleCompleteTask}
        onRescheduleTask={handleRescheduleTask}
        onDelegateTask={handleDelegateTask}
        onWaitTask={handleWaitTask}
        onToggleSubtask={(taskId, subtaskId) => {
          const target = state.tasks.find((t) => t.id === taskId);
          if (!target || target.status === 'closed') return;
          const nextSubtasks = target.subtasks.map((s) =>
            s.id === subtaskId ? { ...s, isDone: !s.isDone } : s
          );
          setState((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId ? { ...t, subtasks: nextSubtasks } : t
            ),
          }));
          persist(async (activeUid) => {
            await updateSubDocFields(activeUid, 'tasks', taskId, { subtasks: nextSubtasks });
          });
        }}
        onAddSubtask={(taskId, title) => {
          const target = state.tasks.find((t) => t.id === taskId);
          if (!target || target.status === 'closed') return;
          const nextSubtasks = [...target.subtasks, { id: createSafeId('sub'), title, isDone: false }];
          setState((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId ? { ...t, subtasks: nextSubtasks } : t
            ),
          }));
          persist(async (activeUid) => {
            await updateSubDocFields(activeUid, 'tasks', taskId, { subtasks: nextSubtasks });
          });
        }}
        onUpdateSubtask={(taskId, subtaskId, title) => {
          const target = state.tasks.find((t) => t.id === taskId);
          if (!target || target.status === 'closed') return;
          const nextSubtasks = target.subtasks.map((s) =>
            s.id === subtaskId ? { ...s, title } : s
          );
          setState((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId ? { ...t, subtasks: nextSubtasks } : t
            ),
          }));
          persist(async (activeUid) => {
            await updateSubDocFields(activeUid, 'tasks', taskId, { subtasks: nextSubtasks });
          });
          notify('Подзадача обновлена');
        }}
        onDeleteSubtask={(taskId, subtaskId) => {
          const target = state.tasks.find((t) => t.id === taskId);
          if (!target || target.status === 'closed') return;
          const nextSubtasks = target.subtasks.filter((s) => s.id !== subtaskId);
          setState((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId ? { ...t, subtasks: nextSubtasks } : t
            ),
          }));
          persist(async (activeUid) => {
            await updateSubDocFields(activeUid, 'tasks', taskId, { subtasks: nextSubtasks });
          });
          notify('Подзадача удалена');
        }}
        onChangeProject={(taskId, projectId) => {
          const target = state.tasks.find((t) => t.id === taskId);
          if (!target || target.status === 'closed') return;
          setState((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, projectId } : t)),
          }));
          persist(async (activeUid) => {
            await updateSubDocFields(activeUid, 'tasks', taskId, { projectId });
          });
        }}
        onAddPerson={handleAddPerson}
        onRequestConfirm={setConfirmRequest}
      />

      <MeetingModal
        key={selectedMeeting?.id ?? 'meeting-none'}
        meeting={selectedMeeting}
        projects={state.projects}
        onClose={() => setSelectedMeetingId(null)}
        onUpdateMeetingNotes={(meetingId, notes, decisions) => {
          setState((prev) => ({
            ...prev,
            meetings: prev.meetings.map((m) =>
              m.id === meetingId ? { ...m, notes, decisions } : m
            ),
          }));
          persist(async (activeUid) => {
            await updateSubDocFields(activeUid, 'meetings', meetingId, {
              notes: clampStr(notes, FIELD_LIMITS.meetingNotesMax),
              decisions: decisions.slice(0, FIELD_LIMITS.arraySmallMax),
            });
          });
        }}
        onUpdateMeetingDetails={handleUpdateMeetingDetails}
        onDeleteMeeting={handleDeleteMeeting}
        onConvertCommitmentToTask={(meetingId, commitmentId, projectId) => {
          const meeting = state.meetings.find((m) => m.id === meetingId);
          const draft = meeting?.commitmentsDraft.find((c) => c.id === commitmentId);
          if (!meeting || !draft) return;

          const newTaskId = createSafeId('task-meet');
          const newTask: Task = {
            id: newTaskId,
            title: draft.text,
            status: 'today',
            projectId,
            assigneeId: 'person-owner',
            creatorId: 'person-owner',
            plannedPeriod: 'this_week',
            plannedDay: meeting.dayKey,
            subtasks: [],
            dependencies: [],
            source: 'user',
            verificationStatus: 'confirmed',
            history: [
              { id: createSafeId('h'), timestamp: 'Сегодня', action: `Создано из встречи «${meeting.title}»` },
            ],
          };
          const nextDrafts = meeting.commitmentsDraft.map((c) =>
            c.id === commitmentId ? { ...c, convertedToTaskId: newTaskId } : c
          );

          setState((prev) => ({
            ...prev,
            tasks: [newTask, ...prev.tasks],
            meetings: prev.meetings.map((m) =>
              m.id === meetingId ? { ...m, commitmentsDraft: nextDrafts } : m
            ),
          }));

          persist(async (activeUid) => {
            await Promise.all([
              createSubDoc(activeUid, 'tasks', newTask.id, toTaskPayload(activeUid, newTask)),
              updateSubDocFields(activeUid, 'meetings', meetingId, { commitmentsDraft: nextDrafts }),
            ]);
          });
          notify('Договорённость переведена в задачу');
        }}
        onRequestConfirm={setConfirmRequest}
      />

      <ConfirmActionModal
        request={confirmRequest}
        onClose={() => setConfirmRequest(null)}
      />

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed bottom-24 lg:bottom-8 left-1/2 -translate-x-1/2 z-50 bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg max-w-[90vw] text-center pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
