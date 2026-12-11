import React, { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  Clock,
  Eye,
  EyeOff,
  Layers,
  Moon,
  Palette,
  Plug,
  Plus,
  RefreshCw,
  Smartphone,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { BRAND_VARIANTS, BrandLogo, BrandVariant } from './BrandLogo';
import { ConfirmActionRequest } from './ConfirmActionModal';
import { MainCardFrame } from './MainCardFrame';
import { PWAInstallButton } from './PWAInstallButton';
import { WEEK_DAYS } from '../data/seedData';
import {
  MAIN_CARD_BORDER_PRESETS,
  MainCardBorderStyle,
  PALETTE_PRESETS,
  PaletteId,
  ThemeMode,
} from '../lib/palettes';
import { formatLeadMinutesLabel, REMINDER_LEAD_PRESETS } from '../lib/reminderRules';
import { ReminderPreferences, WeekDayKey } from '../types/weekflow';

interface SettingsViewProps {
  themeMode: ThemeMode;
  paletteId: PaletteId;
  brandVariant: BrandVariant;
  mainCardBorderStyle: MainCardBorderStyle;
  privateAmountsHidden: boolean;
  reviewDay: WeekDayKey;
  workingDays: WeekDayKey[];
  reminders: ReminderPreferences;
  projectsCount?: number;
  directionsCount?: number;
  tasksCount?: number;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onSelectPalette: (id: PaletteId) => void;
  onSelectBrandVariant: (variant: BrandVariant) => void;
  onSelectMainCardBorderStyle: (style: MainCardBorderStyle) => void;
  onTogglePrivateHidden: () => void;
  onUpdateWorkspaceRhythm: (patch: { reviewDay?: WeekDayKey; workingDays?: WeekDayKey[] }) => void;
  onUpdateReminders: (patch: Partial<ReminderPreferences>) => void;
  onTestReminder?: () => void;
  onOpenPeopleDirectory: () => void;
  onOpenIntegrations: () => void;
  onMigratePortfolioToDec10?: () => void;
  onRequestConfirm?: (req: ConfirmActionRequest) => void;
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  themeMode,
  paletteId,
  brandVariant,
  mainCardBorderStyle,
  privateAmountsHidden,
  reviewDay,
  workingDays,
  reminders,
  projectsCount,
  directionsCount,
  tasksCount,
  onChangeThemeMode,
  onSelectPalette,
  onSelectBrandVariant,
  onSelectMainCardBorderStyle,
  onTogglePrivateHidden,
  onUpdateWorkspaceRhythm,
  onUpdateReminders,
  onTestReminder,
  onOpenPeopleDirectory,
  onOpenIntegrations,
  onMigratePortfolioToDec10,
  onRequestConfirm,
  onBack,
}) => {
  const [customMinutes, setCustomMinutes] = useState('');
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const toggleWorkingDay = (day: WeekDayKey) => {
    const exists = workingDays.includes(day);
    if (exists && workingDays.length <= 1) return;
    const next = exists ? workingDays.filter((d) => d !== day) : [...workingDays, day];
    onUpdateWorkspaceRhythm({ workingDays: next });
  };

  const toggleLeadMinutes = (minutes: number) => {
    const exists = reminders.meetingLeadMinutes.includes(minutes);
    const next = exists
      ? reminders.meetingLeadMinutes.filter((m) => m !== minutes)
      : [...reminders.meetingLeadMinutes, minutes].sort((a, b) => a - b);
    onUpdateReminders({ meetingLeadMinutes: next });
  };

  const handleAddCustomLead = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.round(Number(customMinutes));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 10080) return;
    if (!reminders.meetingLeadMinutes.includes(parsed)) {
      onUpdateReminders({
        meetingLeadMinutes: [...reminders.meetingLeadMinutes, parsed].sort((a, b) => a - b),
      });
    }
    setCustomMinutes('');
  };

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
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
          Настройки
        </h1>
        <p className="text-xs text-[var(--wf-muted)] mt-0.5">
          Светлый и тёмный режим, палитры, выбор логотипа и названия, приватность и ритм недели
        </p>
      </div>

      {/* Light / Dark Mode Switch */}
      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">Режим экрана</h2>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Переключение между светлой и тёмной темой для любого времени суток
            </p>
          </div>

          <div
            role="group"
            aria-label="Переключатель светлого и тёмного режима"
            className="grid grid-cols-2 gap-1.5 p-1 bg-[var(--wf-surface-muted)] rounded-xl self-start sm:self-auto"
          >
            <button
              type="button"
              aria-pressed={themeMode === 'light'}
              onClick={() => onChangeThemeMode('light')}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                themeMode === 'light'
                  ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                  : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>Светлый</span>
            </button>
            <button
              type="button"
              aria-pressed={themeMode === 'dark'}
              onClick={() => onChangeThemeMode('dark')}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                themeMode === 'dark'
                  ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs'
                  : 'text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              <Moon className="w-4 h-4" />
              <span>Тёмный</span>
            </button>
          </div>
        </div>
      </section>

      {/* All 4 Palettes */}
      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-[var(--wf-accent-text)]" />
              <span>Цветовая палитра</span>
            </h2>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Акцентный цвет автоматически адаптирует интерфейс и логотип
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PALETTE_PRESETS.map((preset) => {
            const isSelected = preset.id === paletteId;
            const swatch = themeMode === 'dark' ? preset.darkSwatch : preset.lightSwatch;

            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectPalette(preset.id)}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer space-y-2 ${
                  isSelected
                    ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)]'
                    : 'border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex items-center shrink-0">
                      <span
                        className={`w-4 h-4 rounded-l-sm border border-black/15 ${swatch.bgClass}`}
                      />
                      <span
                        className={`w-4 h-4 border-y border-black/15 ${swatch.inkClass}`}
                      />
                      <span
                        className={`w-4 h-4 rounded-r-sm border border-black/15 ${swatch.accentClass}`}
                      />
                    </span>
                    <span className="text-sm font-bold text-[var(--wf-ink)] truncate">
                      {preset.name}
                    </span>
                  </div>
                  {isSelected && (
                    <Check className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0" />
                  )}
                </div>
                <p className="text-xs text-[var(--wf-muted)] leading-relaxed">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Card Border Shimmer Selection */}
      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[var(--wf-accent-text)]" />
              <span>Выделение карточки «Главное сегодня»</span>
            </h2>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Живой перелив контура автоматически подстраивается под выбранную палитру и тему
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {MAIN_CARD_BORDER_PRESETS.map((preset) => {
            const isSelected = preset.id === mainCardBorderStyle;

            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectMainCardBorderStyle(preset.id)}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer space-y-2.5 ${
                  isSelected
                    ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)]'
                    : 'border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)]'
                }`}
              >
                <div className="bg-[var(--wf-bg)] rounded-xl p-2 pointer-events-none">
                  <MainCardFrame borderStyle={preset.id} innerClassName="px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[var(--wf-accent-text)]">
                        Главное сегодня
                      </span>
                      <span className="text-[10px] text-[var(--wf-muted)]">{preset.cycleLabel}</span>
                    </div>
                  </MainCardFrame>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--wf-ink)] leading-snug">
                    {preset.name}
                  </span>
                  {isSelected && (
                    <Check className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                  )}
                </div>
                <p className="text-xs text-[var(--wf-muted)] leading-relaxed">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Brand & Logo Selection */}
      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[var(--wf-accent-text)]" />
              <span>Название и логотип приложения</span>
            </h2>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Выберите стиль бренда — векторный знак и акцент обновятся на всех экранах приложения
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {BRAND_VARIANTS.map((brand) => {
            const isSelected = brand.id === brandVariant;

            return (
              <button
                key={brand.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectBrandVariant(brand.id)}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer space-y-3 ${
                  isSelected
                    ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] ring-1 ring-[var(--wf-accent)]'
                    : 'border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="h-8 flex items-center">
                    <BrandLogo variant={brand.id} size="md" />
                  </div>
                  {isSelected && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--wf-accent-text)] bg-[var(--wf-surface)] px-2 py-0.5 rounded-md border border-[var(--wf-border)]">
                      <Check className="w-3.5 h-3.5" />
                      <span>Выбран</span>
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--wf-ink)]">{brand.tagline}</p>
                  <p className="text-xs text-[var(--wf-muted)] mt-1 leading-relaxed">
                    {brand.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Privacy, Rhythm & Directory */}
      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-bold text-[var(--wf-ink)]">Приватность и ритм недели</h2>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--wf-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--wf-ink)]">
              Маскировка сумм в «Моих деньгах»
            </p>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Скрывает личные суммы на экране при работе рядом с другими людьми
            </p>
          </div>
          <button
            type="button"
            onClick={onTogglePrivateHidden}
            className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            {privateAmountsHidden ? (
              <Eye className="w-4 h-4 text-[var(--wf-accent-text)]" />
            ) : (
              <EyeOff className="w-4 h-4 text-[var(--wf-muted)]" />
            )}
            <span>{privateAmountsHidden ? 'Суммы скрыты' : 'Суммы видны'}</span>
          </button>
        </div>

        <div className="pb-3 border-b border-[var(--wf-border)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-[var(--wf-ink)]">День итогов недели</p>
              <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                В этот день система предлагает провести разбор недели и запланировать следующую
              </p>
            </div>
            <select
              aria-label="День итогов недели"
              value={reviewDay}
              onChange={(e) => onUpdateWorkspaceRhythm({ reviewDay: e.target.value as WeekDayKey })}
              className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-semibold self-start sm:self-auto"
            >
              {WEEK_DAYS.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--wf-muted)]">Рабочие дни недели</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_DAYS.map((d) => {
                const active = workingDays.includes(d.key);
                return (
                  <button
                    key={d.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleWorkingDay(d.key)}
                    className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                      active
                        ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]'
                        : 'border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-muted)]'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--wf-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--wf-ink)]">Люди и партнёры</p>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Справочник команды, исполнителей, банков и контрагентов
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPeopleDirectory}
            className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <Users className="w-4 h-4 text-[var(--wf-accent-text)]" />
            <span>Открыть справочник</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--wf-ink)]">
              Интеграции и резервные копии
            </p>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Подключения (YouGile, Google Calendar) и выгрузка / восстановление резервной копии JSON
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenIntegrations}
            className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <Plug className="w-4 h-4 text-[var(--wf-accent-text)]" />
            <span>Подключения и бэкап</span>
          </button>
        </div>
      </section>

      {/* Gentle Reminders */}
      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--wf-border)]">
          <div>
            <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-[var(--wf-accent-text)]" />
              <span>Мягкие напоминания</span>
            </h2>
            <p className="text-xs text-[var(--wf-muted)] mt-0.5">
              Уведомления перед встречами, при новых поручениях от А. Бедрина и в день итогов недели
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={reminders.enabled}
            onClick={() => onUpdateReminders({ enabled: !reminders.enabled })}
            className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold self-start sm:self-auto cursor-pointer ${
              reminders.enabled
                ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]'
                : 'border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-muted)]'
            }`}
          >
            {reminders.enabled ? 'Включены' : 'Выключены'}
          </button>
        </div>

        <div className={`space-y-3.5 ${!reminders.enabled ? 'opacity-60' : ''}`}>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--wf-ink)]">За сколько напоминать о встрече</p>
            <div className="flex flex-wrap gap-1.5">
              {REMINDER_LEAD_PRESETS.map((preset) => {
                const active = reminders.meetingLeadMinutes.includes(preset.minutes);
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleLeadMinutes(preset.minutes)}
                    className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                      active
                        ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]'
                        : 'border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}

              {reminders.meetingLeadMinutes
                .filter((m) => !REMINDER_LEAD_PRESETS.some((p) => p.minutes === m))
                .map((customMin) => (
                  <span
                    key={customMin}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl border border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] text-xs font-semibold"
                  >
                    <span>{formatLeadMinutesLabel(customMin)}</span>
                    <button
                      type="button"
                      aria-label={`Убрать интервал ${formatLeadMinutesLabel(customMin)}`}
                      onClick={() => toggleLeadMinutes(customMin)}
                      className="hover:opacity-75 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
            </div>

            <form onSubmit={handleAddCustomLead} className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="number"
                min={1}
                max={10080}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                placeholder="Свой интервал в минутах (напр. 30 или 120)"
                aria-label="Свой интервал напоминания в минутах"
                className="flex-1 min-w-[200px] h-9 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)] tabular-nums"
              />
              <button
                type="submit"
                className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить</span>
              </button>
            </form>
          </div>

          <div className="space-y-3 pt-2 border-t border-[var(--wf-border)]">
            <p className="text-xs font-semibold text-[var(--wf-ink)]">Сценарии напоминаний</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)] cursor-pointer hover:bg-[var(--wf-surface-muted)] transition-colors">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={reminders.notifyTaskDeadlines ?? true}
                  onChange={(e) => onUpdateReminders({ notifyTaskDeadlines: e.target.checked })}
                />
                <div>
                  <span className="font-semibold block">Дедлайны задач и просрочки</span>
                  <span className="text-[11px] text-[var(--wf-muted)] block mt-0.5">
                    Предупреждение о дедлайне сегодня и напоминание по просроченным делам
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)] cursor-pointer hover:bg-[var(--wf-surface-muted)] transition-colors">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={reminders.notifyNextWeekPlan ?? true}
                  onChange={(e) => onUpdateReminders({ notifyNextWeekPlan: e.target.checked })}
                />
                <div>
                  <span className="font-semibold block">План следующей недели</span>
                  <span className="text-[11px] text-[var(--wf-muted)] block mt-0.5">
                    Напоминание наметить 3 главных результата, если план ещё не готов
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)] cursor-pointer hover:bg-[var(--wf-surface-muted)] transition-colors">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={reminders.notifyStaleWaiting ?? true}
                  onChange={(e) => onUpdateReminders({ notifyStaleWaiting: e.target.checked })}
                />
                <div>
                  <span className="font-semibold block">Зависшие ожидания и поручения</span>
                  <span className="text-[11px] text-[var(--wf-muted)] block mt-0.5">
                    Напоминание по делам в блоке «Жду ответа» и переданным исполнителям
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)] cursor-pointer hover:bg-[var(--wf-surface-muted)] transition-colors">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={reminders.notifyNewBedrinTasks}
                  onChange={(e) => onUpdateReminders({ notifyNewBedrinTasks: e.target.checked })}
                />
                <div>
                  <span className="font-semibold block">Поручения от А. Бедрина</span>
                  <span className="text-[11px] text-[var(--wf-muted)] block mt-0.5">
                    Уведомление при получении новых открытых задач из YouGile
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-xs text-[var(--wf-ink)] cursor-pointer hover:bg-[var(--wf-surface-muted)] transition-colors">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={reminders.notifyWeeklyReviewDay}
                  onChange={(e) => onUpdateReminders({ notifyWeeklyReviewDay: e.target.checked })}
                />
                <div>
                  <span className="font-semibold block">День итогов недели</span>
                  <span className="text-[11px] text-[var(--wf-muted)] block mt-0.5">
                    Сигнал подвести итоги недели в выбранный день разбора
                  </span>
                </div>
              </label>

              <div className="p-2.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] space-y-2">
                <label className="flex items-start gap-2.5 text-xs text-[var(--wf-ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={reminders.notifyMorningBriefing ?? true}
                    onChange={(e) => onUpdateReminders({ notifyMorningBriefing: e.target.checked })}
                  />
                  <div>
                    <span className="font-semibold block">Утренний фокус-брифинг</span>
                    <span className="text-[11px] text-[var(--wf-muted)] block mt-0.5">
                      Краткая сводка: главное дело дня, фокус и встречи
                    </span>
                  </div>
                </label>
                {(reminders.notifyMorningBriefing ?? true) && (
                  <div className="flex items-center gap-2 pl-6">
                    <span className="text-[11px] text-[var(--wf-muted)]">Время показа:</span>
                    <input
                      type="time"
                      aria-label="Время утреннего фокус-брифинга"
                      value={reminders.morningBriefingTime || '09:00'}
                      onChange={(e) => onUpdateReminders({ morningBriefingTime: e.target.value })}
                      className="h-8 px-2 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-ink)] tabular-nums"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Configurable Quiet Hours Window */}
          <div className="p-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--wf-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminders.quietHoursEnabled ?? true}
                  onChange={(e) => onUpdateReminders({ quietHoursEnabled: e.target.checked })}
                />
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                  <span>Тихие часы (окно тишины)</span>
                </span>
              </label>

              {(reminders.quietHoursEnabled ?? true) && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[11px] text-[var(--wf-muted)]">С</span>
                  <input
                    type="time"
                    aria-label="Начало тихих часов"
                    value={reminders.quietHoursStart || '22:00'}
                    onChange={(e) => onUpdateReminders({ quietHoursStart: e.target.value })}
                    className="h-8 px-2 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-ink)] tabular-nums"
                  />
                  <span className="text-[11px] text-[var(--wf-muted)]">до</span>
                  <input
                    type="time"
                    aria-label="Окончание тихих часов"
                    value={reminders.quietHoursEnd || '08:30'}
                    onChange={(e) => onUpdateReminders({ quietHoursEnd: e.target.value })}
                    className="h-8 px-2 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-ink)] tabular-nums"
                  />
                </div>
              )}
            </div>
            <p className="text-[11px] text-[var(--wf-muted)] leading-relaxed">
              В период тишины фоновые брифинги, напоминания о задачах и итоговые оповещения не отвлекают; срочные встречи напоминают только перед началом.
            </p>
          </div>

          <div className="pt-2 border-t border-[var(--wf-border)] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--wf-muted)]">
              Системные уведомления браузера:{' '}
              <strong className="text-[var(--wf-ink)]">
                {notifPermission === 'granted'
                  ? 'разрешены'
                  : notifPermission === 'denied'
                    ? 'заблокированы в браузере'
                    : notifPermission === 'unsupported'
                      ? 'не поддерживаются'
                      : 'не запрошены'}
              </strong>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {notifPermission !== 'granted' && notifPermission !== 'unsupported' && notifPermission !== 'denied' && (
                <button
                  type="button"
                  onClick={() => void handleRequestNotificationPermission()}
                  className="min-h-[34px] px-3 rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] text-xs font-semibold cursor-pointer"
                >
                  Включить системные уведомления
                </button>
              )}
              {onTestReminder && (
                <button
                  type="button"
                  onClick={onTestReminder}
                  className="min-h-[34px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                  <span>Тест уведомления</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Portfolio Map Migration Section */}
      {onMigratePortfolioToDec10 && (
        <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[var(--wf-accent-text)]" />
                <span>Чистая стратегическая карта (без YouGile)</span>
              </h2>
              <p className="text-xs text-[var(--wf-muted)] mt-0.5">
                Полностью очищает проекты и планирование от задач YouGile и переводит на чистые стратегические вехи
              </p>
            </div>
            {projectsCount !== undefined && (
              <span className="text-[11px] font-semibold text-[var(--wf-muted)] tabular-nums shrink-0">
                Сейчас: {projectsCount} проектов · {directionsCount ?? 0} направл. · {tasksCount ?? 0} задач
              </span>
            )}
          </div>

          <div className="p-3 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-border)] text-xs space-y-1.5">
            <p className="text-[var(--wf-ink)] font-medium">
              Будут загружены: 4 чистых проекта (AlfaBroker, InfraPay, ВЭД, Карты B2C) с вехами и внутренними deliverables без внешних задач YouGile.
            </p>
            <p className="text-[var(--wf-muted)]">
              Финансовые записи, календарь встреч, личные цели, палитра и рамка карточки сохраняются без изменений.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onRequestConfirm) {
                onRequestConfirm({
                  title: 'Перейти на чистую карту без YouGile?',
                  description:
                    'Все старые проекты и задачи YouGile будут заменены на чистые стратегические вехи и внутренние задачи (AlfaBroker, InfraPay, ВЭД, Карты). Финансы, встречи и личные цели останутся нетронутыми.',
                  confirmLabel: 'Загрузить чистый лист',
                  tone: 'warning',
                  onConfirm: onMigratePortfolioToDec10,
                });
              } else {
                onMigratePortfolioToDec10();
              }
            }}
            className="min-h-[42px] px-4 rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] hover:opacity-90 text-xs font-semibold text-[var(--wf-accent-text)] inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Загрузить чистый лист без YouGile</span>
          </button>
        </section>
      )}

      {/* PWA Install Section */}
      <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-[var(--wf-ink)] flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-[var(--wf-accent-text)]" />
            <span>Приложение на телефон и компьютер</span>
          </h2>
          <p className="text-xs text-[var(--wf-muted)] mt-0.5">
            Установите «Суть» как отдельное PWA-приложение для быстрого запуска и устойчивой работы при нестабильной сети
          </p>
        </div>
        <PWAInstallButton variant="card" />
      </section>
    </div>
  );
};
