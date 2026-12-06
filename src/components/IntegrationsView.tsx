import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Plug,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmActionRequest } from './ConfirmActionModal';
import { fetchAndParseGoogleCalendar } from '../lib/calendarSync';
import { formatNowTimestampRu } from '../lib/dateUtils';
import { YouGileSyncResult } from '../lib/yougileSync';
import {
  AppState,
  IntegrationSecrets,
  IntegrationState,
  Meeting,
  SyncLog,
} from '../types/weekflow';

interface IntegrationsViewProps {
  integrations: IntegrationState[];
  syncLogs: SyncLog[];
  fullState: AppState;
  yougileTokenValue?: string;
  calendarUrlValue?: string;
  isCloudSynced?: boolean;
  onSaveSecrets?: (patch: Partial<IntegrationSecrets>) => Promise<void> | void;
  onBack: () => void;
  onExportBackup: () => void;
  onRestoreBackup: (parsedState: AppState) => Promise<void>;
  onUpdateIntegration: (provider: 'yougile' | 'google_calendar', patch: Partial<IntegrationState>) => void;
  onAddSyncLog: (log: Omit<SyncLog, 'id'>) => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
  onImportCalendarMeetings?: (meetings: Meeting[]) => void;
  onSyncYouGile?: (tokenOverride?: string, options?: { silent?: boolean }) => Promise<YouGileSyncResult>;
}

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  integrations,
  syncLogs,
  fullState,
  yougileTokenValue,
  calendarUrlValue,
  isCloudSynced = false,
  onSaveSecrets,
  onBack,
  onExportBackup,
  onRestoreBackup,
  onUpdateIntegration,
  onAddSyncLog,
  onRequestConfirm,
  onImportCalendarMeetings,
  onSyncYouGile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const yougileIntegration = integrations.find((i) => i.provider === 'yougile');
  const calendarIntegration = integrations.find((i) => i.provider === 'google_calendar');

  // YouGile connection state
  const [yougileToken, setYougileToken] = useState<string>(() => {
    if (yougileTokenValue) return yougileTokenValue;
    try {
      return window.localStorage.getItem('weekflow_yougile_token') || '';
    } catch {
      return '';
    }
  });
  const [showYougileToken, setShowYougileToken] = useState(false);
  const [yougileTesting, setYougileTesting] = useState(false);
  const [yougileError, setYougileError] = useState<string | null>(null);
  const [yougileSuccess, setYougileSuccess] = useState<string | null>(null);

  // Google Calendar state
  const [calendarUrl, setCalendarUrl] = useState<string>(() => {
    if (calendarUrlValue) return calendarUrlValue;
    try {
      return window.localStorage.getItem('weekflow_gcal_url') || '';
    } catch {
      return '';
    }
  });
  const [calendarTesting, setCalendarTesting] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [calendarSuccess, setCalendarSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (yougileTokenValue !== undefined && yougileTokenValue !== '' && !yougileToken) {
      setYougileToken(yougileTokenValue);
    }
  }, [yougileTokenValue]);

  useEffect(() => {
    if (calendarUrlValue !== undefined && calendarUrlValue !== '' && !calendarUrl) {
      setCalendarUrl(calendarUrlValue);
    }
  }, [calendarUrlValue]);

  // Backup restore state
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  // Handle YouGile test and connect
  const handleConnectYougile = async (e: React.FormEvent) => {
    e.preventDefault();
    setYougileError(null);
    setYougileSuccess(null);

    const cleanToken = yougileToken.trim();
    if (!cleanToken) {
      setYougileError('Введите API-токен YouGile для проверки подключения.');
      return;
    }

    setYougileTesting(true);
    try {
      try {
        window.localStorage.setItem('weekflow_yougile_token', cleanToken);
      } catch {
        // ignore
      }
      await onSaveSecrets?.({ yougileToken: cleanToken });

      if (onSyncYouGile) {
        const res = await onSyncYouGile(cleanToken);
        const authorLabel = res.bedrinUserName || 'А. Бедрин';
        if (res.bedrinFound) {
          setYougileSuccess(
            res.newInboxItems.length > 0
              ? `Подключено (${res.companyBoardCount} досок). Найдено задач от ${authorLabel}: ${res.matchedTasksCount}, добавлено в «Поток»: ${res.newInboxItems.length}.`
              : `Подключено (${res.companyBoardCount} досок). Задачи от ${authorLabel} (${res.matchedTasksCount}) уже синхронизированы с «Потоком».`
          );
        } else {
          setYougileSuccess(
            `Подключено к YouGile (${res.companyBoardCount} досок, задач: ${res.totalTasksScanned}). Пользователь «Бедрин» среди участников компании не найден.`
          );
        }
        return;
      }

      const response = await fetch('/api/yougile/boards', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cleanToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error('Токен YouGile недействителен или у него отозваны права.');
        }
        if (response.status === 404) {
          throw new Error('Токен не распознан либо конечная точка YouGile недоступна.');
        }
        throw new Error(`Ошибка сервиса YouGile (код ${response.status}).`);
      }

      const data = await response.json();
      const companyCount = Array.isArray(data) ? data.length : Array.isArray(data?.content) ? data.content.length : 1;
      const timeStr = formatNowTimestampRu();

      onUpdateIntegration('yougile', {
        status: 'connected',
        lastCheckedAt: timeStr,
        note: `Подключено к YouGile API v2 (досок: ${companyCount}).`,
      });

      onAddSyncLog({
        provider: 'yougile',
        timestamp: timeStr,
        status: 'ok',
        message: `Успешное подключение к YouGile API v2. Досок: ${companyCount}.`,
      });

      setYougileSuccess(`Успешно подключено к YouGile! Доступ подтверждён (досок: ${companyCount}).`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Сетевая ошибка при обращении к YouGile API.';
      setYougileError(msg);
      const timeStr = formatNowTimestampRu();

      onAddSyncLog({
        provider: 'yougile',
        timestamp: timeStr,
        status: 'warning',
        message: `Попытка подключения к YouGile отклонена: ${msg}`,
      });
    } finally {
      setYougileTesting(false);
    }
  };

  const handleDisconnectYougile = () => {
    try {
      window.localStorage.removeItem('weekflow_yougile_token');
    } catch {
      // ignore
    }
    void onSaveSecrets?.({ yougileToken: '' });
    setYougileToken('');
    setYougileSuccess(null);
    setYougileError(null);

    const now = new Date();
    const timeStr = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    onUpdateIntegration('yougile', {
      status: 'disconnected',
      lastCheckedAt: timeStr,
      note: 'Токен удалён. Интеграция отключена. Задачи Андрея Бедрина заблокированы до повторного ввода реального ключа.',
    });

    onAddSyncLog({
      provider: 'yougile',
      timestamp: timeStr,
      status: 'info',
      message: 'YouGile отключён пользователем.',
    });
  };

  // Google Calendar handler
  const handleConnectCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    setCalendarError(null);
    setCalendarSuccess(null);

    const cleanUrl = calendarUrl.trim();
    if (!cleanUrl) {
      setCalendarError('Укажите закрытый адрес в формате iCal из настроек вашего Google Календаря.');
      return;
    }

    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://') && !cleanUrl.startsWith('webcal://')) {
      setCalendarError('Ссылка должна начинаться с https:// или webcal://.');
      return;
    }

    setCalendarTesting(true);
    try {
      const { meetings: parsedMeetings, totalEventsInFeed, normalizedUrl } =
        await fetchAndParseGoogleCalendar(cleanUrl);
      const count = parsedMeetings.length;

      try {
        window.localStorage.setItem('weekflow_gcal_url', normalizedUrl);
      } catch {
        // ignore
      }
      await onSaveSecrets?.({ gcalUrl: normalizedUrl });

      const timeStr = formatNowTimestampRu();

      onUpdateIntegration('google_calendar', {
        status: 'connected',
        lastCheckedAt: timeStr,
        note: `Подключено к Google Calendar (${count} событий на ближайшие 7 дней, всего в ленте: ${totalEventsInFeed}).`,
      });

      if (onImportCalendarMeetings) {
        onImportCalendarMeetings(parsedMeetings);
      }

      onAddSyncLog({
        provider: 'google_calendar',
        timestamp: timeStr,
        status: 'ok',
        message: `Google Calendar успешно синхронизирован. Импортировано событий на ближайшие 7 дней: ${count} (всего в ленте: ${totalEventsInFeed}).`,
      });

      setCalendarSuccess(
        count > 0
          ? `Календарь успешно подключён! Импортировано событий на ближайшие 7 дней: ${count}.`
          : `Календарь подключён! На ближайшие 7 дней событий не найдено (всего в ленте: ${totalEventsInFeed}).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Не удалось получить данные календаря по ссылке.';
      setCalendarError(msg);

      const timeStr = formatNowTimestampRu();

      onAddSyncLog({
        provider: 'google_calendar',
        timestamp: timeStr,
        status: 'warning',
        message: `Ошибка проверки ссылки Google Calendar: ${msg}`,
      });
    } finally {
      setCalendarTesting(false);
    }
  };

  const handleDisconnectCalendar = () => {
    try {
      window.localStorage.removeItem('weekflow_gcal_url');
    } catch {
      // ignore
    }
    void onSaveSecrets?.({ gcalUrl: '' });
    setCalendarUrl('');
    setCalendarSuccess(null);
    setCalendarError(null);

    if (onImportCalendarMeetings) {
      onImportCalendarMeetings([]);
    }

    const now = new Date();
    const timeStr = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    onUpdateIntegration('google_calendar', {
      status: 'disconnected',
      lastCheckedAt: timeStr,
      note: 'Синхронизация отключена. Отображаются только локальные встречи.',
    });

    onAddSyncLog({
      provider: 'google_calendar',
      timestamp: timeStr,
      status: 'info',
      message: 'Google Calendar отключён пользователем.',
    });
  };

  // Handle backup file upload and restore
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setRestoreError(null);
    const reader = new FileReader();

    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text) as Partial<AppState>;

        // Schema validation
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Файл не содержит корректного JSON-объекта.');
        }

        if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.tasks)) {
          throw new Error('Файл не является резервной копией WeekFlow: отсутствуют обязательные списки проектов и задач.');
        }

        const projectCount = parsed.projects.length;
        const taskCount = parsed.tasks.length;
        const meetingCount = Array.isArray(parsed.meetings) ? parsed.meetings.length : 0;
        const financeCount = Array.isArray(parsed.financialRecords) ? parsed.financialRecords.length : 0;
        const peopleCount = Array.isArray(parsed.people) ? parsed.people.length : 0;
        const partnerCount = Array.isArray(parsed.partners) ? parsed.partners.length : 0;

        // Ask for confirmation
        onRequestConfirm({
          title: 'Восстановить рабочее пространство из файла?',
          description: `Вы собираетесь заменить текущие данные данными из файла «${file.name}». Это действие перезапишет локальное состояние и базу данных.`,
          details: [
            `Проекты: ${projectCount} шт.`,
            `Задачи: ${taskCount} шт.`,
            `Встречи недели: ${meetingCount} шт.`,
            `Люди и партнёры: ${peopleCount + partnerCount} шт.`,
            `Финансовые записи: ${financeCount} шт.`,
          ],
          confirmLabel: 'Да, восстановить данные',
          cancelLabel: 'Отмена',
          tone: 'warning',
          onConfirm: async () => {
            setRestoring(true);
            try {
              await onRestoreBackup(parsed as AppState);
              setRestoreError(null);
            } catch (err: unknown) {
              setRestoreError(err instanceof Error ? err.message : 'Ошибка при восстановлении данных');
            } finally {
              setRestoring(false);
            }
          },
        });
      } catch (err: unknown) {
        setRestoreError(err instanceof Error ? err.message : 'Не удалось прочитать файл резервной копии.');
      } finally {
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    };

    reader.onerror = () => {
      setRestoreError('Ошибка чтения файла с диска.');
    };

    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 py-2 -ml-2 rounded-xl text-sm font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-surface)] flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад</span>
        </button>
      </div>

      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--wf-ink)]">
          Подключения и резервные копии
        </h1>
        <p className="text-xs text-[var(--wf-muted)] mt-0.5">
          Реальная интеграция с YouGile API v2, календарём Google Calendar и полный экспорт / восстановление данных
        </p>
      </div>

      {/* Grid: YouGile & Google Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* YouGile Card */}
        <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[var(--wf-accent-soft)] flex items-center justify-center text-[var(--wf-accent-text)]">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                    YouGile (API v2)
                  </h2>
                  <p className="text-xs text-[var(--wf-muted)]">
                    Личный планировщик и фильтр поручений А. Бедрина
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  yougileIntegration?.status === 'connected'
                    ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                    : 'bg-[var(--wf-surface-muted)] text-[var(--wf-muted)]'
                }`}
              >
                {yougileIntegration?.status === 'connected' ? 'Подключено' : 'Отключено'}
              </span>
            </div>

            <div className="p-3 bg-[var(--wf-bg)] rounded-xl border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] space-y-1.5 leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--wf-ink)]">
                <Shield className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                <span>Правило изоляции и защиты данных:</span>
              </div>
              <p>
                Задачи от Андрея Бедрина не генерируются и не симулируются автоматически. Импорт возможен только при наличии реального активного API-токена YouGile.
              </p>
            </div>

            {/* Token Input Form */}
            <form onSubmit={handleConnectYougile} className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="yougile-token-input"
                  className="block text-xs font-semibold text-[var(--wf-ink)]"
                >
                  API-токен YouGile
                </label>
                <div className="relative">
                  <input
                    id="yougile-token-input"
                    type={showYougileToken ? 'text' : 'password'}
                    value={yougileToken}
                    onChange={(e) => setYougileToken(e.target.value)}
                    placeholder="yougile_token_..."
                    disabled={yougileTesting}
                    className="w-full h-10 px-3 pr-10 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)] placeholder-[var(--wf-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--wf-accent)] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowYougileToken(!showYougileToken)}
                    aria-label={showYougileToken ? 'Скрыть токен' : 'Показать токен'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
                  >
                    {showYougileToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--wf-muted)]">
                  Получить: YouGile → Настройки компании → API и Webhooks → Создать ключ
                </p>
                <p className="text-[11px] text-[var(--wf-accent-text)] flex items-center gap-1 pt-0.5">
                  <Cloud className="w-3 h-3 shrink-0" />
                  <span>
                    {isCloudSynced
                      ? 'Ключ синхронизируется между вашими устройствами в изолированном профиле'
                      : 'Сохраняется локально в браузере (войдите в аккаунт для синхронизации между устройствами)'}
                  </span>
                </p>
              </div>

              {yougileError && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 flex items-start gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{yougileError}</span>
                </div>
              )}

              {yougileSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 flex items-start gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{yougileSuccess}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={yougileTesting || !yougileToken.trim()}
                  className="min-h-[38px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {yougileTesting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Проверка токена…</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{yougileIntegration?.status === 'connected' ? 'Синхронизировать' : 'Подключить YouGile'}</span>
                    </>
                  )}
                </button>

                {yougileIntegration?.status === 'connected' && (
                  <button
                    type="button"
                    onClick={handleDisconnectYougile}
                    className="min-h-[38px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-red-500/10 hover:border-red-500/30 text-xs font-semibold text-red-600 transition-colors cursor-pointer"
                  >
                    Отключить
                  </button>
                )}
              </div>
            </form>
          </div>

          {yougileIntegration?.lastCheckedAt && (
            <div className="pt-3 border-t border-[var(--wf-border)] text-[11px] text-[var(--wf-muted)] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Последняя проверка: {yougileIntegration.lastCheckedAt}</span>
            </div>
          )}
        </section>

        {/* Google Calendar Card */}
        <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[var(--wf-accent-soft)] flex items-center justify-center text-[var(--wf-accent-text)]">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[var(--wf-ink)]">
                    Google Calendar
                  </h2>
                  <p className="text-xs text-[var(--wf-muted)]">
                    Импорт событий и слотов времени встреч недели
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  calendarIntegration?.status === 'connected'
                    ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                    : 'bg-[var(--wf-surface-muted)] text-[var(--wf-muted)]'
                }`}
              >
                {calendarIntegration?.status === 'connected' ? 'Подключено' : 'Отключено'}
              </span>
            </div>

            <p className="text-xs text-[var(--wf-muted)] leading-relaxed">
              Синхронизируйте встречи недели через ссылку закрытого календаря (iCal / webcal) из настроек вашего Google Календаря.
            </p>

            {/* Calendar URL Form */}
            <form onSubmit={handleConnectCalendar} className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="gcal-url-input"
                  className="block text-xs font-semibold text-[var(--wf-ink)]"
                >
                  Ссылка на календарь (iCal / webcal)
                </label>
                <input
                  id="gcal-url-input"
                  type="text"
                  value={calendarUrl}
                  onChange={(e) => setCalendarUrl(e.target.value)}
                  placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                  disabled={calendarTesting}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)] placeholder-[var(--wf-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--wf-accent)] font-mono"
                />
                <p className="text-[11px] text-[var(--wf-muted)]">
                  Google Calendar → Настройки календаря → Интеграция → Закрытый адрес в формате iCal
                </p>
                <p className="text-[11px] text-[var(--wf-accent-text)] flex items-center gap-1 pt-0.5">
                  <Cloud className="w-3 h-3 shrink-0" />
                  <span>
                    {isCloudSynced
                      ? 'Ссылка сохраняется в защищённом профиле и обновляется в фоне каждые 12 минут'
                      : 'Сохраняется локально в браузере и обновляется в фоне каждые 12 минут'}
                  </span>
                </p>
              </div>

              {calendarError && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 flex items-start gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{calendarError}</span>
                </div>
              )}

              {calendarSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 flex items-start gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{calendarSuccess}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={calendarTesting || !calendarUrl.trim()}
                  className="min-h-[38px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {calendarTesting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Проверка календаря…</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{calendarIntegration?.status === 'connected' ? 'Обновить встречи' : 'Подключить календарь'}</span>
                    </>
                  )}
                </button>

                {calendarIntegration?.status === 'connected' && (
                  <button
                    type="button"
                    onClick={handleDisconnectCalendar}
                    className="min-h-[38px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-red-500/10 hover:border-red-500/30 text-xs font-semibold text-red-600 transition-colors cursor-pointer"
                  >
                    Отключить
                  </button>
                )}
              </div>
            </form>
          </div>

          {calendarIntegration?.lastCheckedAt && (
            <div className="pt-3 border-t border-[var(--wf-border)] text-[11px] text-[var(--wf-muted)] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Последняя проверка: {calendarIntegration.lastCheckedAt}</span>
            </div>
          )}
        </section>
      </div>

      {/* Backup and Restore Section */}
      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[var(--wf-accent-text)]" />
              <span>Полное резервное копирование и восстановление</span>
            </h2>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Выгрузка полного состояния рабочего пространства в JSON и безопасное восстановление с подтверждением
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="min-h-[42px] px-4 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[var(--wf-accent-text)]" />
              <span>Скачать резервную копию (JSON)</span>
            </button>

            <button
              type="button"
              disabled={restoring}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              {restoring ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Восстановление…</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>Восстановить из файла</span>
                </>
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {restoreError && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Ошибка восстановления резервной копии:</p>
              <p>{restoreError}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
          <div className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)]">
            <p className="text-[11px] text-[var(--wf-muted)]">Проектов в базе</p>
            <p className="text-base font-bold text-[var(--wf-ink)] mt-0.5 tabular-nums">
              {fullState.projects.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)]">
            <p className="text-[11px] text-[var(--wf-muted)]">Задач всего</p>
            <p className="text-base font-bold text-[var(--wf-ink)] mt-0.5 tabular-nums">
              {fullState.tasks.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)]">
            <p className="text-[11px] text-[var(--wf-muted)]">Встреч недели</p>
            <p className="text-base font-bold text-[var(--wf-ink)] mt-0.5 tabular-nums">
              {fullState.meetings.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)]">
            <p className="text-[11px] text-[var(--wf-muted)]">Людей и партнёров</p>
            <p className="text-base font-bold text-[var(--wf-ink)] mt-0.5 tabular-nums">
              {fullState.people.length + fullState.partners.length}
            </p>
          </div>
        </div>
      </section>

      {/* Sync Log Section */}
      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-[var(--wf-ink)]">Журнал синхронизации и безопасности</h2>
        <div className="divide-y divide-[var(--wf-surface-muted)] max-h-72 overflow-y-auto pr-1">
          {syncLogs.length === 0 ? (
            <p className="py-4 text-xs text-[var(--wf-muted)] text-center">
              Журнал пуст
            </p>
          ) : (
            syncLogs.map((log) => {
              const isWarning = log.status === 'warning' || log.status === 'error';
              const isOk = log.status === 'ok';

              return (
                <div key={log.id} className="py-2.5 text-xs flex items-start gap-2.5">
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      isWarning
                        ? 'bg-amber-500'
                        : isOk
                        ? 'bg-emerald-500'
                        : 'bg-[var(--wf-muted)]'
                    }`}
                  />
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[var(--wf-ink)] leading-relaxed">{log.message}</p>
                    <p className="text-[11px] text-[var(--wf-muted)] tabular-nums">
                      {log.timestamp} · {log.provider}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
