import React, { useEffect, useRef, useState } from 'react';
import { Check, Mic, MicOff, X } from 'lucide-react';
import { getCalendarWeekDaysForOffset } from '../lib/dateUtils';
import { parseVoiceCommand } from '../lib/voiceParser';
import { Person, Project, Task, VoiceProposalItem, WeekDayKey } from '../types/weekflow';

interface VoiceCaptureSheetProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  people: Person[];
  tasks: Task[];
  onApplyProposals: (items: VoiceProposalItem[]) => void;
}

const QUICK_SAMPLE_PHRASES = [
  'В среду в 15:00 созвон по ТКБ и QR-пополнению, ещё задача в Разрыв уточнить план, и идея в потом изучить новый шлюз',
  'Перенеси несрочное с четверга на пятницу',
  'Поручи Питеру проверить комиссии по L-card до пятницы',
];

const KIND_LABELS: Record<VoiceProposalItem['kind'], string> = {
  task: 'Задача',
  meeting: 'Встреча в расписание',
  project_note: 'Заметка к проекту',
  idea_later: 'На потом',
  delegation: 'Поручить',
  reschedule: 'Перенос расписания',
};

export const VoiceCaptureSheet: React.FC<VoiceCaptureSheetProps> = ({
  isOpen,
  onClose,
  projects,
  people,
  tasks,
  onApplyProposals,
}) => {
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const [proposals, setProposals] = useState<VoiceProposalItem[]>([]);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      setIsListening(false);
      setSpeechError('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!transcript.trim()) {
      setProposals([]);
      return;
    }
    const parsed = parseVoiceCommand(transcript, tasks, projects, people);
    setProposals(parsed);
  }, [transcript, tasks, projects, people]);

  if (!isOpen) return null;

  const toggleListening = () => {
    setSpeechError('');
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechError(
        'Голосовое распознавание браузера недоступно в этой среде — можно надиктовать через клавиатуру телефона или ввести текст ниже.'
      );
      return;
    }

    try {
      const rec = new Recognition();
      rec.lang = 'ru-RU';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          combined += `${event.results[i][0].transcript} `;
        }
        setTranscript(combined.trim());
      };
      rec.onerror = () => {
        setSpeechError('Не удалось получить доступ к микрофону. Проверьте разрешения или введите текст.');
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      rec.start();
      recognitionRef.current = rec;
      setIsListening(true);
    } catch {
      setSpeechError('Не удалось запустить микрофон. Используйте текстовый ввод ниже.');
      setIsListening(false);
    }
  };

  const toggleProposalSelected = (id: string) => {
    setProposals((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item))
    );
  };

  const updateProposalProject = (id: string, projectId: string | null) => {
    setProposals((prev) =>
      prev.map((item) => (item.id === id ? { ...item, projectId } : item))
    );
  };

  const updateProposalDay = (id: string, dayKey: WeekDayKey | undefined) => {
    setProposals((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              dayKey,
              plannedPeriod: dayKey ? 'this_week' : 'unscheduled',
            }
          : item
      )
    );
  };

  const selectedCount = proposals.filter((p) => p.selected).length;

  const handleApply = () => {
    const chosen = proposals.filter((p) => p.selected);
    if (chosen.length === 0) return;
    onApplyProposals(chosen);
    setTranscript('');
    setProposals([]);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Голосовая и быстрая запись"
    >
      <div className="w-full sm:max-w-xl bg-[var(--wf-surface)] rounded-t-3xl sm:rounded-2xl border border-[var(--wf-border)] max-h-[90vh] flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-[var(--wf-border)] rounded-full mx-auto mt-3 mb-1 shrink-0" />

        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-[var(--wf-surface-muted)]">
          <div>
            <h2 className="text-base font-bold text-[var(--wf-ink)]">Голосовая и быстрая запись</h2>
            <p className="text-xs text-[var(--wf-muted)]">
              Задачи, заметки, проекты, слоты недели или перенос расписания одной фразой
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно записи"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--wf-muted)] hover:bg-[var(--wf-surface-muted)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleListening}
              className={`min-h-[48px] px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
                isListening
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-[var(--wf-accent)] text-white hover:bg-[var(--wf-accent-hover)]'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{isListening ? 'Остановить запись' : 'Надиктовать'}</span>
            </button>
            <span className="text-xs text-[var(--wf-muted)]">
              {isListening ? 'Слушаю речь на русском…' : 'Или напишите / вставьте текст ниже'}
            </span>
          </div>

          {speechError && (
            <div className="text-xs text-[var(--wf-warn-text)] bg-[var(--wf-warn-bg)] border border-[var(--wf-warn-border)] rounded-xl px-3.5 py-2.5">
              {speechError}
            </div>
          )}

          <div>
            <label htmlFor="voice-transcript" className="sr-only">
              Текст для разбора
            </label>
            <textarea
              id="voice-transcript"
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Например: В среду в 15:00 созвон по ТКБ, ещё задача в Разрыв уточнить план, и идея в потом…"
              className="w-full rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] px-3.5 py-3 text-sm text-[var(--wf-ink)] focus:outline-none focus:bg-[var(--wf-surface)] focus:border-[var(--wf-accent)] focus:ring-2 focus:ring-[var(--wf-accent)]/15"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--wf-muted)]">Примеры голосовых команд (нажмите для проверки):</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SAMPLE_PHRASES.map((phrase, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setTranscript(phrase)}
                  className="text-left text-xs px-2.5 py-1.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:border-[var(--wf-accent)] hover:text-[var(--wf-accent-text)] text-[var(--wf-ink)] transition-colors cursor-pointer"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>

          {proposals.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[var(--wf-surface-muted)]">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[var(--wf-accent-text)]" />
                  <span>Распознано действий: {proposals.length} (подтвердите перед сохранением)</span>
                </p>
              </div>

              <div className="space-y-2.5">
                {proposals.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      item.selected
                        ? 'border-[var(--wf-accent)]/45 bg-[var(--wf-accent-soft)]'
                        : 'border-[var(--wf-border)] bg-[var(--wf-bg)] opacity-70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleProposalSelected(item.id)}
                        aria-label={`Выбрать: ${item.title}`}
                        className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                          item.selected
                            ? 'bg-[var(--wf-accent)] border-[var(--wf-accent)] text-white'
                            : 'bg-[var(--wf-surface)] border-[var(--wf-border)] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="text-xs text-[var(--wf-accent-text)] font-medium">
                          {KIND_LABELS[item.kind]}
                          {item.startTime ? ` · ${item.startTime}` : ''}
                          {item.assigneeName ? ` · ${item.assigneeName}` : ''}
                        </div>
                        <p className="text-sm font-medium text-[var(--wf-ink)] break-words">{item.title}</p>
                        <p className="text-xs text-[var(--wf-muted)]">{item.rationale}</p>

                        {item.kind !== 'reschedule' && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <select
                              aria-label="Проект"
                              value={item.projectId ?? ''}
                              onChange={(e) =>
                                updateProposalProject(item.id, e.target.value || null)
                              }
                              className="text-xs rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] px-2.5 py-1.5 text-[var(--wf-ink)]"
                            >
                              <option value="">Без проекта (в Поток)</option>
                              {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>

                            {(item.kind === 'task' || item.kind === 'meeting' || item.kind === 'delegation') && (
                              <select
                                aria-label="День недели"
                                value={item.dayKey ?? ''}
                                onChange={(e) =>
                                  updateProposalDay(
                                    item.id,
                                    (e.target.value as WeekDayKey) || undefined
                                  )
                                }
                                className="text-xs rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] px-2.5 py-1.5 text-[var(--wf-ink)]"
                              >
                                <option value="">Без привязки ко дню</option>
                                {getCalendarWeekDaysForOffset(0).map((d) => (
                                  <option key={d.key} value={d.key}>
                                    {d.label} ({d.dateLabel})
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-6 py-3.5 border-t border-[var(--wf-surface-muted)] bg-[var(--wf-surface)] flex items-center justify-between gap-3 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--wf-border)] text-sm font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={handleApply}
            className={`flex-1 min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold ${
              selectedCount > 0
                ? 'bg-[var(--wf-nav-active-bg)] hover:opacity-90 text-[var(--wf-nav-active-text)] cursor-pointer'
                : 'bg-[var(--wf-surface-muted)] text-[var(--wf-muted)] cursor-not-allowed'
            }`}
          >
            {selectedCount > 0 ? `Сохранить выбранное (${selectedCount})` : 'Введите или надиктуйте'}
          </button>
        </div>
      </div>
    </div>
  );
};
