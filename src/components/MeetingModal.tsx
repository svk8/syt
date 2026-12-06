import React, { useState } from 'react';
import { Check, CheckCircle2, Clock, Edit3, ExternalLink, Plus, Trash2, Video, X } from 'lucide-react';
import { formatMeetingDateLabel, getCalendarWeekDaysForOffset, parseIsoToDate } from '../lib/dateUtils';
import { createSafeId } from '../lib/firestoreValidation';
import { isSafeHttpUrl } from '../lib/icalParser';
import { Meeting, Project, WeekDayKey } from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';

interface MeetingModalProps {
  meeting: Meeting | null;
  projects: Project[];
  onClose: () => void;
  onUpdateMeetingNotes: (meetingId: string, notes: string, decisions: string[]) => void;
  onUpdateMeetingDetails: (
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
  ) => void;
  onDeleteMeeting: (meetingId: string) => void;
  onConvertCommitmentToTask: (meetingId: string, commitmentId: string, projectId: string | null) => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
}

export const MeetingModal: React.FC<MeetingModalProps> = ({
  meeting,
  projects,
  onClose,
  onUpdateMeetingNotes,
  onUpdateMeetingDetails,
  onDeleteMeeting,
  onConvertCommitmentToTask,
  onRequestConfirm,
}) => {
  const [notes, setNotes] = useState(meeting?.notes ?? '');
  const [newDecision, setNewDecision] = useState('');

  // Meeting details editor
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaTitle, setMetaTitle] = useState(meeting?.title ?? '');
  const [metaDayKey, setMetaDayKey] = useState<WeekDayKey>(meeting?.dayKey ?? 'mon');
  const [metaStartTime, setMetaStartTime] = useState(meeting?.startTime ?? '10:00');
  const [metaDuration, setMetaDuration] = useState(String(meeting?.durationMinutes ?? 45));
  const [metaProjectId, setMetaProjectId] = useState(meeting?.projectId ?? '');
  const [metaLocation, setMetaLocation] = useState(meeting?.location ?? '');
  const [metaMeetingUrl, setMetaMeetingUrl] = useState(meeting?.meetingUrl ?? '');
  const [metaParticipants, setMetaParticipants] = useState((meeting?.participants ?? []).join(', '));
  const [metaAgenda, setMetaAgenda] = useState(meeting?.agenda ?? '');

  // Decision inline edit
  const [editingDecisionIdx, setEditingDecisionIdx] = useState<number | null>(null);
  const [editingDecisionText, setEditingDecisionText] = useState('');

  // Commitment draft composer
  const [showAddCommitment, setShowAddCommitment] = useState(false);
  const [newCommitmentText, setNewCommitmentText] = useState('');
  const [newCommitmentAssignee, setNewCommitmentAssignee] = useState('Вы');

  if (!meeting) return null;

  const weekDays = getCalendarWeekDaysForOffset(0);
  const projectName = projects.find((p) => p.id === meeting.projectId)?.name ?? 'Без проекта';
  const safeCallUrl = isSafeHttpUrl(meeting.meetingUrl);

  const handleSaveMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!metaTitle.trim()) return;
    const dayObj = weekDays.find((d) => d.key === metaDayKey);
    const dt = dayObj ? parseIsoToDate(dayObj.isoDate) : new Date();
    const parsedDuration = Math.max(10, Math.min(480, Number(metaDuration) || 45));
    const parsedParticipants = metaParticipants
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const cleanCallUrl = isSafeHttpUrl(metaMeetingUrl);

    onUpdateMeetingDetails(meeting.id, {
      title: metaTitle.trim(),
      dayKey: metaDayKey,
      dateLabel: dayObj
        ? formatMeetingDateLabel(dt.getFullYear(), dt.getMonth(), dt.getDate(), dt.getDay())
        : meeting.dateLabel,
      startTime: metaStartTime.trim() || '10:00',
      durationMinutes: parsedDuration,
      projectId: metaProjectId || null,
      location: metaLocation.trim() || undefined,
      meetingUrl: cleanCallUrl ?? undefined,
      participants: parsedParticipants.length > 0 ? parsedParticipants : ['Вы'],
      agenda: metaAgenda.trim(),
    });
    setEditingMeta(false);
  };

  const handleAddDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDecision.trim()) return;
    onUpdateMeetingNotes(meeting.id, notes, [...meeting.decisions, newDecision.trim()]);
    setNewDecision('');
  };

  const handleSaveDecisionEdit = (idx: number) => {
    const clean = editingDecisionText.trim();
    if (!clean) return;
    const nextDecisions = meeting.decisions.map((d, i) => (i === idx ? clean : d));
    onUpdateMeetingNotes(meeting.id, notes, nextDecisions);
    setEditingDecisionIdx(null);
    setEditingDecisionText('');
  };

  const handleAddCommitmentDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommitmentText.trim()) return;
    const draft: Meeting['commitmentsDraft'][number] = {
      id: createSafeId('cmd'),
      text: newCommitmentText.trim(),
      assigneeName: newCommitmentAssignee.trim() || 'Вы',
    };
    onUpdateMeetingDetails(meeting.id, {
      commitmentsDraft: [...meeting.commitmentsDraft, draft],
    });
    setNewCommitmentText('');
    setShowAddCommitment(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Встреча: ${meeting.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl bg-[var(--wf-surface)] rounded-t-3xl sm:rounded-2xl border border-[var(--wf-border)] max-h-[90vh] flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-[var(--wf-border)] rounded-full mx-auto mt-3 mb-1 shrink-0" />

        <div className="flex items-start justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-[var(--wf-surface-muted)]">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--wf-accent-text)] tabular-nums flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {meeting.dateLabel} · {meeting.startTime} ({meeting.durationMinutes} мин) · {projectName}
              </span>
            </p>
            <h2 className="text-base sm:text-lg font-bold text-[var(--wf-ink)] mt-1">{meeting.title}</h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMetaTitle(meeting.title);
                setMetaDayKey(meeting.dayKey);
                setMetaStartTime(meeting.startTime);
                setMetaDuration(String(meeting.durationMinutes));
                setMetaProjectId(meeting.projectId ?? '');
                setMetaLocation(meeting.location ?? '');
                setMetaMeetingUrl(meeting.meetingUrl ?? '');
                setMetaParticipants(meeting.participants.join(', '));
                setMetaAgenda(meeting.agenda);
                setEditingMeta((prev) => !prev);
              }}
              aria-label="Редактировать параметры встречи"
              className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                editingMeta
                  ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)]'
                  : 'border-[var(--wf-border)] text-[var(--wf-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Изменить</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onRequestConfirm({
                  title: `Удалить встречу «${meeting.title}»?`,
                  description:
                    'Встреча, её повестка, заметки и неподтверждённые черновики обязательств будут удалены. Уже созданные из неё задачи останутся в работе.',
                  confirmLabel: 'Удалить встречу',
                  tone: 'danger',
                  onConfirm: () => {
                    onDeleteMeeting(meeting.id);
                    onClose();
                  },
                })
              }
              aria-label="Удалить встречу"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[var(--wf-border)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] hover:bg-[var(--wf-danger-bg)] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть встречу"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {editingMeta ? (
            <form
              onSubmit={handleSaveMeta}
              className="bg-[var(--wf-bg)] border border-[var(--wf-border)] rounded-2xl p-4 space-y-3"
            >
              <p className="text-xs font-bold text-[var(--wf-ink)]">Параметры встречи</p>
              <input
                type="text"
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
                placeholder="Название встречи"
                required
                className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-sm font-medium"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  aria-label="День встречи"
                  value={metaDayKey}
                  onChange={(e) => setMetaDayKey(e.target.value as WeekDayKey)}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs font-medium"
                >
                  {weekDays.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.label} ({d.dateLabel})
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  aria-label="Время начала"
                  value={metaStartTime}
                  onChange={(e) => setMetaStartTime(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs tabular-nums"
                />
                <input
                  type="number"
                  min={10}
                  max={480}
                  aria-label="Длительность в минутах"
                  value={metaDuration}
                  onChange={(e) => setMetaDuration(e.target.value)}
                  placeholder="Мин"
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs tabular-nums"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label="Проект встречи"
                  value={metaProjectId}
                  onChange={(e) => setMetaProjectId(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                >
                  <option value="">Без проекта</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={metaLocation}
                  onChange={(e) => setMetaLocation(e.target.value)}
                  placeholder="Место или формат (Zoom, переговорка…)"
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                />
              </div>
              <input
                type="url"
                value={metaMeetingUrl}
                onChange={(e) => setMetaMeetingUrl(e.target.value)}
                placeholder="Ссылка на созвон (https://meet.google.com/...)"
                className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
              />
              <input
                type="text"
                value={metaParticipants}
                onChange={(e) => setMetaParticipants(e.target.value)}
                placeholder="Участники через запятую"
                className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
              />
              <textarea
                rows={2}
                value={metaAgenda}
                onChange={(e) => setMetaAgenda(e.target.value)}
                placeholder="Повестка встречи…"
                className="w-full px-3 py-2 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs sm:text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="min-h-[38px] px-4 rounded-xl bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                >
                  Сохранить параметры
                </button>
                <button
                  type="button"
                  onClick={() => setEditingMeta(false)}
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </form>
          ) : (
            <>
              {safeCallUrl && (
                <div className="flex items-center">
                  <a
                    href={safeCallUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold transition-colors"
                  >
                    <Video className="w-4 h-4" />
                    <span>Войти в созвон</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-85" />
                  </a>
                </div>
              )}

              <div className="text-xs text-[var(--wf-muted)] space-y-1">
                <p>
                  <strong className="text-[var(--wf-ink)]">Участники:</strong>{' '}
                  {meeting.participants.join(', ') || 'Вы'}
                </p>
                {meeting.location && (
                  <p>
                    <strong className="text-[var(--wf-ink)]">Место / формат:</strong> {meeting.location}
                  </p>
                )}
              </div>

              <div className="bg-[var(--wf-bg)] rounded-xl p-3.5 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--wf-ink)]">Повестка</p>
                <p className="text-xs sm:text-sm text-[var(--wf-ink)] opacity-90 whitespace-pre-line">
                  {meeting.agenda || 'Повестка не задана — нажмите «Изменить», чтобы заполнить.'}
                </p>
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label htmlFor="meeting-notes" className="block text-xs font-semibold text-[var(--wf-ink)]">
              Заметки по встрече
            </label>
            <textarea
              id="meeting-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => onUpdateMeetingNotes(meeting.id, notes, meeting.decisions)}
              placeholder="Ключевые факты и договорённости…"
              className="w-full rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--wf-ink)]">Принятые решения ({meeting.decisions.length})</p>
            {meeting.decisions.length > 0 && (
              <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--wf-ink)]">
                {meeting.decisions.map((d, idx) => (
                  <li key={idx} className="rounded-xl bg-[var(--wf-bg)] px-3 py-2 flex items-center justify-between gap-2">
                    {editingDecisionIdx === idx ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingDecisionText}
                          onChange={(e) => setEditingDecisionText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveDecisionEdit(idx);
                            }
                          }}
                          className="flex-1 h-8 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveDecisionEdit(idx)}
                          aria-label="Сохранить решение"
                          className="w-8 h-8 rounded-lg bg-[var(--wf-accent)] text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDecisionIdx(null)}
                          aria-label="Отменить редактирование решения"
                          className="w-8 h-8 rounded-lg border border-[var(--wf-border)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="flex-1">{d}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDecisionIdx(idx);
                              setEditingDecisionText(d);
                            }}
                            aria-label="Редактировать решение"
                            className="w-7 h-7 rounded-lg text-[var(--wf-muted)] hover:text-[var(--wf-ink)] flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm({
                                title: 'Удалить решение из встречи?',
                                description: `Решение «${d}» будет удалено из протокола встречи.`,
                                confirmLabel: 'Удалить',
                                tone: 'danger',
                                onConfirm: () =>
                                  onUpdateMeetingNotes(
                                    meeting.id,
                                    notes,
                                    meeting.decisions.filter((_, i) => i !== idx)
                                  ),
                              })
                            }
                            aria-label="Удалить решение"
                            className="w-7 h-7 rounded-lg text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={handleAddDecision} className="flex gap-2">
              <input
                type="text"
                value={newDecision}
                onChange={(e) => setNewDecision(e.target.value)}
                placeholder="Зафиксировать решение…"
                className="flex-1 h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
              />
              <button
                type="submit"
                className="min-h-[40px] px-3 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить</span>
              </button>
            </form>
          </div>

          {/* Explicit manual conversion of commitments */}
          <div className="space-y-2 pt-2 border-t border-[var(--wf-surface-muted)]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--wf-ink)]">
                Обязательства участников ({meeting.commitmentsDraft.length})
              </p>
              <button
                type="button"
                onClick={() => setShowAddCommitment((prev) => !prev)}
                className="min-h-[32px] px-2.5 rounded-lg border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Обязательство</span>
              </button>
            </div>
            <p className="text-[11px] text-[var(--wf-muted)]">
              В рабочие задачи обязательства переводятся только по вашему подтверждению.
            </p>

            {showAddCommitment && (
              <form onSubmit={handleAddCommitmentDraft} className="rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] p-3 space-y-2">
                <input
                  type="text"
                  value={newCommitmentText}
                  onChange={(e) => setNewCommitmentText(e.target.value)}
                  placeholder="Обязательство / договорённость…"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCommitmentAssignee}
                    onChange={(e) => setNewCommitmentAssignee(e.target.value)}
                    placeholder="Ответственный"
                    className="flex-1 h-9 px-3 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                  />
                  <button
                    type="submit"
                    className="min-h-[36px] px-3 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                  >
                    Добавить
                  </button>
                </div>
              </form>
            )}

            {meeting.commitmentsDraft.length > 0 && (
              <div className="space-y-2">
                {meeting.commitmentsDraft.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--wf-border)] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-medium text-[var(--wf-ink)]">{item.text}</p>
                      <p className="text-xs text-[var(--wf-muted)]">Ответственный: {item.assigneeName}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.convertedToTaskId ? (
                        <span className="text-xs font-semibold text-[var(--wf-accent-text)] flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" />
                          Переведено в задачу
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onConvertCommitmentToTask(meeting.id, item.id, meeting.projectId)
                            }
                            className="min-h-[38px] px-3 rounded-xl bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                          >
                            Создать задачу
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm({
                                title: 'Удалить черновик обязательства?',
                                description: `Обязательство «${item.text}» будет удалено из этой встречи.`,
                                confirmLabel: 'Удалить',
                                tone: 'danger',
                                onConfirm: () =>
                                  onUpdateMeetingDetails(meeting.id, {
                                    commitmentsDraft: meeting.commitmentsDraft.filter((c) => c.id !== item.id),
                                  }),
                              })
                            }
                            aria-label="Удалить обязательство"
                            className="w-9 h-9 rounded-xl border border-[var(--wf-border)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3 border-t border-[var(--wf-surface-muted)] bg-[var(--wf-surface)] pb-safe flex justify-end">
          <button
            type="button"
            onClick={() => {
              onUpdateMeetingNotes(meeting.id, notes, meeting.decisions);
              onClose();
            }}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold cursor-pointer"
          >
            Сохранить и закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
