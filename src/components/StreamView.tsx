import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowUpDown,
  Check,
  Clock,
  Edit3,
  ExternalLink,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  getCalendarWeekDaysForOffset,
  sortInboxItemsByDate,
} from '../lib/dateUtils';
import {
  extractYouGileExternalIdFromInboxId,
  getYouGileTaskUrl,
} from '../lib/yougileSync';
import {
  InboxItem,
  InboxItemType,
  Person,
  PlannedPeriod,
  Project,
  WeekDayKey,
} from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';

interface StreamViewProps {
  items: InboxItem[];
  projects: Project[];
  people: Person[];
  yougileConnected?: boolean;
  yougileSyncing?: boolean;
  onSyncYouGile?: () => void;
  onOpenIntegrations?: () => void;
  onAddQuickText: (text: string) => void;
  onUpdateItem: (
    itemId: string,
    patch: Partial<Pick<InboxItem, 'rawText' | 'itemType' | 'suggestedProjectId' | 'suggestedNextStep'>>
  ) => void;
  onOpenVoiceCapture: () => void;
  onRouteItem: (
    itemId: string,
    action: 'do_today' | 'schedule' | 'delegate' | 'wait' | 'later' | 'unarchive' | 'close',
    options?: {
      projectId?: string | null;
      period?: PlannedPeriod;
      dayKey?: WeekDayKey;
      assigneeId?: string;
      waitingOn?: string;
    }
  ) => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}

const ITEM_TYPE_LABELS: Record<InboxItemType, string> = {
  task: 'Задача',
  idea: 'Идея',
  assignment: 'Поручение',
  question: 'Вопрос',
  promise: 'Обещание',
  meeting: 'Встреча',
  commitment: 'Обязательство',
};

export const StreamView: React.FC<StreamViewProps> = ({
  items,
  projects,
  people,
  yougileConnected,
  yougileSyncing,
  onSyncYouGile,
  onOpenIntegrations,
  onAddQuickText,
  onUpdateItem,
  onOpenVoiceCapture,
  onRouteItem,
  onRequestConfirm,
}) => {
  const [mode, setMode] = useState<'inbox' | 'later'>('inbox');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [quickText, setQuickText] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(items[0]?.id ?? null);
  const [selectedProjects, setSelectedProjects] = useState<Record<string, string>>({});
  const [selectedAssignees, setSelectedAssignees] = useState<Record<string, string>>({});
  const [selectedPeriods, setSelectedPeriods] = useState<Record<string, 'this_week' | 'next_week'>>({});
  const [selectedDays, setSelectedDays] = useState<Record<string, string>>({});

  // Inline editor state for any express task / later item
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftNextStep, setDraftNextStep] = useState('');
  const [draftType, setDraftType] = useState<InboxItemType>('task');
  const [draftProjectId, setDraftProjectId] = useState<string>('');

  const filteredItems = items.filter((item) => (mode === 'later' ? item.isLater : !item.isLater));
  const visibleItems = sortInboxItemsByDate(filteredItems, sortOrder);
  const defaultDelegateId = people.find((p) => !p.isOwner)?.id ?? people[0]?.id ?? 'person-owner';
  const thisWeekDays = getCalendarWeekDaysForOffset(0);
  const nextWeekDays = getCalendarWeekDaysForOffset(1);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim()) return;
    onAddQuickText(quickText.trim());
    setQuickText('');
  };

  const startEditing = (item: InboxItem) => {
    setEditingId(item.id);
    setExpandedId(item.id);
    setDraftText(item.rawText);
    setDraftNextStep(item.suggestedNextStep ?? '');
    setDraftType(item.itemType);
    setDraftProjectId(item.suggestedProjectId ?? '');
  };

  const handleSaveEdit = (e: React.FormEvent, itemId: string) => {
    e.preventDefault();
    if (!draftText.trim()) return;
    onUpdateItem(itemId, {
      rawText: draftText.trim(),
      suggestedNextStep: draftNextStep.trim() || undefined,
      itemType: draftType,
      suggestedProjectId: draftProjectId || null,
    });
    setSelectedProjects((prev) => ({ ...prev, [itemId]: draftProjectId }));
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--wf-ink)]">Поток</h1>
          <p className="text-xs text-[var(--wf-muted)] mt-0.5">
            Входящие мысли, поручения от А. Бедрина (YouGile) и идеи до распределения по неделям
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {yougileConnected && onSyncYouGile ? (
            <button
              type="button"
              disabled={yougileSyncing}
              onClick={onSyncYouGile}
              className="min-h-[38px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {yougileSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--wf-accent-text)]" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
              )}
              <span>Проверить YouGile</span>
            </button>
          ) : onOpenIntegrations ? (
            <button
              type="button"
              onClick={onOpenIntegrations}
              className="min-h-[38px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)] text-xs font-medium text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
            >
              Подключить YouGile
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
            aria-label="Переключить сортировку по дате"
            className="min-h-[38px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-bg)] text-xs font-medium text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
            <span>{sortOrder === 'desc' ? 'Сначала новые' : 'Сначала старые'}</span>
          </button>

          <div className="flex items-center gap-1 p-1 bg-[var(--wf-surface-muted)] rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setMode('inbox')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'inbox' ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs' : 'text-[var(--wf-muted)]'
              }`}
            >
              На разбор ({items.filter((i) => !i.isLater).length})
            </button>
            <button
              type="button"
              onClick={() => setMode('later')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'later' ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs' : 'text-[var(--wf-muted)]'
              }`}
            >
              Потом ({items.filter((i) => i.isLater).length})
            </button>
          </div>
        </div>
      </div>

      {/* 1-Line Capture + Voice Trigger */}
      <form onSubmit={handleSubmit} className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-3 flex items-center gap-2">
        <input
          type="text"
          value={quickText}
          onChange={(e) => setQuickText(e.target.value)}
          placeholder="Записать экспресс-задачу, идею или поручение в одно поле…"
          className="flex-1 h-11 px-3 rounded-xl bg-[var(--wf-bg)] text-sm text-[var(--wf-ink)] focus:outline-none focus:bg-[var(--wf-surface)] focus:ring-2 focus:ring-[var(--wf-accent)]/20"
        />
        <button
          type="button"
          onClick={onOpenVoiceCapture}
          aria-label="Записать голосом"
          className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0"
        >
          <Mic className="w-4 h-4" />
          <span className="hidden sm:inline">Голос</span>
        </button>
        <button
          type="submit"
          aria-label="Добавить в поток"
          className="min-h-[44px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] hover:opacity-90 text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Записать</span>
        </button>
      </form>

      {/* Items List */}
      {visibleItems.length > 0 ? (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const isExpanded = expandedId === item.id;
            const isEditing = editingId === item.id;
            const chosenProjectId = selectedProjects[item.id] ?? item.suggestedProjectId ?? '';
            const chosenAssigneeId = selectedAssignees[item.id] ?? defaultDelegateId;
            const chosenPeriod = selectedPeriods[item.id] ?? 'this_week';
            const chosenDay = selectedDays[item.id] ?? '';
            const activeWeekDays = chosenPeriod === 'next_week' ? nextWeekDays : thisWeekDays;
            const chosenDayObj = activeWeekDays.find((d) => d.key === chosenDay);
            const suggestedProjName = projects.find((p) => p.id === item.suggestedProjectId)?.name;
            const ygExternalId =
              item.source === 'yougile_bedrin'
                ? extractYouGileExternalIdFromInboxId(item.id)
                : null;
            const ygUrl = getYouGileTaskUrl(ygExternalId);

            return (
              <div
                key={item.id}
                className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    className="flex-1 text-left space-y-1 cursor-pointer min-w-0"
                  >
                    <div className="text-xs text-[var(--wf-muted)] flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[var(--wf-accent-text)]">
                        {ITEM_TYPE_LABELS[item.itemType]}
                      </span>
                      {item.source === 'yougile_bedrin' && (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] font-semibold text-[11px]">
                          YouGile · Бедрин
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>
                        {suggestedProjName ? `Проект: ${suggestedProjName}` : 'Без проекта'} · {item.createdAt}
                      </span>
                    </div>
                    <p className="text-sm sm:text-base font-medium text-[var(--wf-ink)] break-words">
                      {item.rawText}
                    </p>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {ygUrl && (
                      <a
                        href={ygUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wf-accent)]/35 bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] text-xs font-semibold flex items-center gap-1 hover:opacity-90"
                        title="Открыть задачу в YouGile"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">В YouGile</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEditing(item))}
                      aria-label={`Редактировать запись «${item.rawText}»`}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-xs font-medium text-[var(--wf-ink)] flex items-center gap-1 cursor-pointer"
                    >
                      {isEditing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">{isEditing ? 'Отмена' : 'Изменить'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className="min-h-[34px] px-2 text-xs font-semibold text-[var(--wf-accent-text)] cursor-pointer"
                    >
                      {isExpanded ? 'Свернуть' : 'Разобрать'}
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <form
                    onSubmit={(e) => handleSaveEdit(e, item.id)}
                    className="p-3.5 rounded-xl bg-[var(--wf-bg)] border border-[var(--wf-accent)]/40 space-y-3"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">
                        Текст экспресс-задачи
                      </label>
                      <textarea
                        rows={2}
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        required
                        className="w-full rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Тип</label>
                        <select
                          aria-label="Тип записи"
                          value={draftType}
                          onChange={(e) => setDraftType(e.target.value as InboxItemType)}
                          className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                        >
                          {Object.entries(ITEM_TYPE_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">Проект</label>
                        <select
                          aria-label="Проект записи"
                          value={draftProjectId}
                          onChange={(e) => setDraftProjectId(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                        >
                          <option value="">Без проекта</option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--wf-muted)] mb-1">
                        Следующий шаг / уточнение (опционально)
                      </label>
                      <input
                        type="text"
                        value={draftNextStep}
                        onChange={(e) => setDraftNextStep(e.target.value)}
                        placeholder="Например: согласовать условия и перенести в неделю"
                        className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="min-h-[38px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold cursor-pointer"
                      >
                        Сохранить запись
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[38px] px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-muted)] cursor-pointer"
                      >
                        Отмена
                      </button>
                    </div>
                  </form>
                )}

                {isExpanded && !isEditing && (
                  <div className="pt-3 border-t border-[var(--wf-surface-muted)] space-y-3">
                    {item.suggestedNextStep && (
                      <p className="text-xs text-[var(--wf-muted)] bg-[var(--wf-bg)] rounded-xl px-3 py-2">
                        <strong className="text-[var(--wf-ink)]">Детали / шаг:</strong> {item.suggestedNextStep}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <label className="text-xs text-[var(--wf-muted)] shrink-0">Проект:</label>
                        <select
                          aria-label="Выбор проекта для записи"
                          value={chosenProjectId}
                          onChange={(e) =>
                            setSelectedProjects((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="flex-1 min-w-0 w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] truncate"
                        >
                          <option value="">Без проекта</option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <label className="text-xs text-[var(--wf-muted)] shrink-0">Кому:</label>
                        <select
                          aria-label="Выбор исполнителя для записи"
                          value={chosenAssigneeId}
                          onChange={(e) =>
                            setSelectedAssignees((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="flex-1 min-w-0 w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)] truncate"
                        >
                          {people.map((person) => (
                            <option key={person.id} value={person.id}>
                              {person.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <label className="text-xs text-[var(--wf-muted)] shrink-0">Неделя:</label>
                        <select
                          aria-label="Выбор недели для записи"
                          value={chosenPeriod}
                          onChange={(e) =>
                            setSelectedPeriods((prev) => ({
                              ...prev,
                              [item.id]: e.target.value as 'this_week' | 'next_week',
                            }))
                          }
                          className="flex-1 min-w-0 w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                        >
                          <option value="this_week">Текущая</option>
                          <option value="next_week">Следующая</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <label className="text-xs text-[var(--wf-muted)] shrink-0">День:</label>
                        <select
                          aria-label="Выбор дня недели для записи"
                          value={chosenDay}
                          onChange={(e) =>
                            setSelectedDays((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="flex-1 min-w-0 w-full h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                        >
                          <option value="">Без дня</option>
                          {activeWeekDays.map((d) => (
                            <option key={d.key} value={d.key}>
                              {d.short} ({d.dateLabel})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onRouteItem(item.id, 'do_today', {
                            projectId: chosenProjectId || null,
                            period: 'today',
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>В работу (Сегодня)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRouteItem(item.id, 'schedule', {
                            projectId: chosenProjectId || null,
                            period: chosenPeriod,
                            dayKey: chosenDay ? (chosenDay as WeekDayKey) : undefined,
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          {chosenPeriod === 'next_week' ? 'На след. неделю' : 'На неделю'}
                          {chosenDayObj ? ` (${chosenDayObj.short}, ${chosenDayObj.dateLabel})` : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRouteItem(item.id, 'delegate', {
                            projectId: chosenProjectId || null,
                            assigneeId: chosenAssigneeId,
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Поручить</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRouteItem(item.id, 'wait', {
                            projectId: chosenProjectId || null,
                            waitingOn: 'Внешний ответ',
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium cursor-pointer"
                      >
                        Жду ответа
                      </button>
                      {!item.isLater ? (
                        <button
                          type="button"
                          onClick={() => onRouteItem(item.id, 'later')}
                          className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>В «Потом»</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRouteItem(item.id, 'unarchive')}
                          className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" />
                          <span>На разбор</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onRequestConfirm({
                            title: 'Убрать запись из «Потока»?',
                            description: `Запись «${item.rawText}» будет удалена без переноса в задачи.`,
                            confirmLabel: 'Удалить запись',
                            tone: 'danger',
                            onConfirm: () => onRouteItem(item.id, 'close'),
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] hover:bg-[var(--wf-danger-bg)] hover:text-[var(--wf-danger-text)] text-[var(--wf-muted)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Убрать</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-6 text-center space-y-1.5">
          <p className="text-sm font-semibold text-[var(--wf-ink)]">
            {mode === 'inbox' ? 'В «Потоке» всё разобрано' : 'Раздел «Потом» пока пуст'}
          </p>
          <p className="text-xs text-[var(--wf-muted)]">
            Надиктуйте голосом, запишите одной строкой выше или синхронизируйте YouGile для получения задач от А. Бедрина.
          </p>
        </div>
      )}
    </div>
  );
};
