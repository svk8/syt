import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Lightbulb,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  buildProjectFieldDiff,
  ProjectAiClarificationAnswer,
  ProjectAiCurrentProjectSnapshot,
  ProjectAiDraftInput,
  ProjectAiMode,
  ProjectAiPortfolioContextItem,
  ProjectAiProposal,
  ProjectAiRiskLevel,
  ProjectDiffFieldKey,
} from '../lib/projectAiRules';
import { requestProjectAiProposal } from '../lib/projectAiClient';

export interface ProjectAiApplySelection {
  proposal: ProjectAiProposal;
  selectedDiffKeys: ProjectDiffFieldKey[];
  selectedStages: string[];
  selectedTasks: string[];
  selectedBlockers: string[];
  selectedRisks: { title: string; level: ProjectAiRiskLevel }[];
}

interface ProjectAiPanelProps {
  mode: ProjectAiMode;
  portfolioContext: ProjectAiPortfolioContextItem[];
  draft?: ProjectAiDraftInput;
  currentProject?: ProjectAiCurrentProjectSnapshot;
  onApplyCreateForm?: (selection: ProjectAiApplySelection) => void;
  onCreateDirectly?: (selection: ProjectAiApplySelection) => void;
  onApplyEditSelection?: (selection: ProjectAiApplySelection) => void;
  onCopyToManualEditor?: (proposal: ProjectAiProposal) => void;
  onClose?: () => void;
}

const EDIT_PRESETS: { label: string; prompt: string }[] = [
  {
    label: 'Уточнить цель и шаг',
    prompt: 'Сделай формулировки цели, ожидаемого результата и ближайшего шага максимально конкретными и измеримыми.',
  },
  {
    label: 'Разбить на этапы и задачи',
    prompt: 'Разбей проект на логичные этапы от текущего состояния к финальному результату и предложи первые конкретные задачи.',
  },
  {
    label: 'Найти риски и блокеры',
    prompt: 'Проведи жёсткий аудит: найди скрытые риски, узкие места, зависимости и блокеры, которые могут затормозить проект.',
  },
  {
    label: 'Пересобрать после паузы',
    prompt: 'Помоги переосмыслить проект с учётом текущего состояния: что нужно отсечь и какой реалистичный ближайший результат зафиксировать.',
  },
];

const RISK_LEVEL_LABELS: Record<ProjectAiRiskLevel, string> = {
  low: 'Низкий',
  medium: 'Средний',
  orange: 'Повышенный',
  high: 'Высокий',
};

export const ProjectAiPanel: React.FC<ProjectAiPanelProps> = ({
  mode,
  portfolioContext,
  draft,
  currentProject,
  onApplyCreateForm,
  onCreateDirectly,
  onApplyEditSelection,
  onCopyToManualEditor,
  onClose,
}) => {
  const [brief, setBrief] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<ProjectAiProposal | null>(null);
  const [questionAnswers, setQuestionAnswers] = useState<Record<number, string>>({});

  // Selection toggles
  const [selectedDiffKeys, setSelectedDiffKeys] = useState<Set<ProjectDiffFieldKey>>(new Set());
  const [selectedStages, setSelectedStages] = useState<Set<number>>(new Set());
  const [selectedTasks, setSelectedTasks] = useState<Set<number>>(new Set());
  const [selectedBlockers, setSelectedBlockers] = useState<Set<number>>(new Set());
  const [selectedRisks, setSelectedRisks] = useState<Set<number>>(new Set());

  const existingStageTitles = useMemo(
    () => new Set((currentProject?.stages ?? []).map((s) => s.title.trim().toLowerCase())),
    [currentProject]
  );
  const existingTaskTitles = useMemo(
    () => new Set((currentProject?.openTasks ?? []).map((t) => t.title.trim().toLowerCase())),
    [currentProject]
  );
  const existingBlockers = useMemo(
    () => new Set((currentProject?.blockers ?? []).map((b) => b.trim().toLowerCase())),
    [currentProject]
  );
  const existingRiskTitles = useMemo(
    () => new Set((currentProject?.risks ?? []).map((r) => r.title.trim().toLowerCase())),
    [currentProject]
  );

  const candidateStages = useMemo(() => {
    if (!proposal) return [];
    if (mode === 'create') return proposal.stages;
    return proposal.stages.filter((st) => !existingStageTitles.has(st.trim().toLowerCase()));
  }, [proposal, mode, existingStageTitles]);

  const candidateTasks = useMemo(() => {
    if (!proposal) return [];
    if (mode === 'create') return proposal.firstTasks;
    return proposal.firstTasks.filter((t) => !existingTaskTitles.has(t.trim().toLowerCase()));
  }, [proposal, mode, existingTaskTitles]);

  const candidateBlockers = useMemo(() => {
    if (!proposal) return [];
    if (mode === 'create') return proposal.blockers;
    return proposal.blockers.filter((b) => !existingBlockers.has(b.trim().toLowerCase()));
  }, [proposal, mode, existingBlockers]);

  const candidateRisks = useMemo(() => {
    if (!proposal) return [];
    if (mode === 'create') return proposal.risks;
    return proposal.risks.filter((r) => !existingRiskTitles.has(r.title.trim().toLowerCase()));
  }, [proposal, mode, existingRiskTitles]);

  const fieldDiffs = useMemo(() => {
    if (!proposal || mode !== 'edit' || !currentProject) return [];
    return buildProjectFieldDiff(currentProject, proposal);
  }, [proposal, mode, currentProject]);

  const initializeSelections = (nextProposal: ProjectAiProposal) => {
    if (mode === 'edit' && currentProject) {
      const diffs = buildProjectFieldDiff(currentProject, nextProposal);
      setSelectedDiffKeys(new Set(diffs.map((d) => d.key)));
      const newStages = nextProposal.stages.filter(
        (st) => !existingStageTitles.has(st.trim().toLowerCase())
      );
      const newTasks = nextProposal.firstTasks.filter(
        (t) => !existingTaskTitles.has(t.trim().toLowerCase())
      );
      const newBlockers = nextProposal.blockers.filter(
        (b) => !existingBlockers.has(b.trim().toLowerCase())
      );
      const newRisks = nextProposal.risks.filter(
        (r) => !existingRiskTitles.has(r.title.trim().toLowerCase())
      );
      setSelectedStages(new Set(newStages.map((_, i) => i)));
      setSelectedTasks(new Set(newTasks.map((_, i) => i)));
      setSelectedBlockers(new Set(newBlockers.map((_, i) => i)));
      setSelectedRisks(new Set(newRisks.map((_, i) => i)));
    } else {
      setSelectedDiffKeys(new Set());
      setSelectedStages(new Set(nextProposal.stages.map((_, i) => i)));
      setSelectedTasks(new Set(nextProposal.firstTasks.map((_, i) => i)));
      setSelectedBlockers(new Set(nextProposal.blockers.map((_, i) => i)));
      setSelectedRisks(new Set(nextProposal.risks.map((_, i) => i)));
    }
    setQuestionAnswers({});
  };

  const runAnalysis = async (customBrief?: string, withClarifications = false) => {
    const activeBrief = (customBrief ?? brief).trim();
    if (mode === 'create' && !activeBrief && !draft?.name?.trim()) {
      setError('Опишите идею проекта в поле выше или укажите название черновика.');
      return;
    }
    if (mode === 'edit' && !activeBrief) {
      setError('Напишите, что нужно продумать или доработать в проекте, либо выберите готовый сценарий.');
      return;
    }

    const clarifications: ProjectAiClarificationAnswer[] =
      withClarifications && proposal
        ? proposal.clarifyingQuestions
            .map((q, idx) => ({
              question: q,
              answer: (questionAnswers[idx] || '').trim(),
            }))
            .filter((item) => item.answer.length > 0)
        : [];

    setLoading(true);
    setError(null);
    try {
      const nextProposal = await requestProjectAiProposal({
        mode,
        brief: activeBrief,
        draft: mode === 'create' ? draft : undefined,
        project: mode === 'edit' ? currentProject : undefined,
        portfolioContext,
        clarifications,
      });
      setProposal(nextProposal);
      initializeSelections(nextProposal);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Не удалось выполнить анализ проекта через Gemini.'
      );
    } finally {
      setLoading(false);
    }
  };

  const buildSelection = (): ProjectAiApplySelection | null => {
    if (!proposal) return null;
    return {
      proposal,
      selectedDiffKeys: Array.from(selectedDiffKeys),
      selectedStages: candidateStages.filter((_, idx) => selectedStages.has(idx)),
      selectedTasks: candidateTasks.filter((_, idx) => selectedTasks.has(idx)),
      selectedBlockers: candidateBlockers.filter((_, idx) => selectedBlockers.has(idx)),
      selectedRisks: candidateRisks.filter((_, idx) => selectedRisks.has(idx)),
    };
  };

  const toggleIndex = (
    setter: React.Dispatch<React.SetStateAction<Set<number>>>,
    idx: number
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleDiffKey = (key: ProjectDiffFieldKey) => {
    setSelectedDiffKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="rounded-2xl border border-[var(--wf-accent)]/40 bg-[var(--wf-bg)] p-3.5 sm:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[var(--wf-accent-soft)] text-[var(--wf-accent-text)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[var(--wf-ink)]">
              {mode === 'create' ? 'Продумать проект с Gemini' : 'Обдуманная доработка проекта с Gemini'}
            </h3>
            <p className="text-[11px] text-[var(--wf-muted)]">
              {mode === 'create'
                ? 'Сформирует цель, измеримый результат, этапы, риски, первые задачи и проверит слепые пятна.'
                : 'Проанализирует текущую карточку, этапы и задачи и предложит точечные улучшения на выбор.'}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[var(--wf-muted)] hover:text-[var(--wf-ink)] cursor-pointer"
          >
            Скрыть
          </button>
        )}
      </div>

      {mode === 'edit' && (
        <div className="flex flex-wrap gap-1.5">
          {EDIT_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={loading}
              onClick={() => {
                setBrief(preset.prompt);
                void runAnalysis(preset.prompt, false);
              }}
              className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:border-[var(--wf-accent)] text-[11px] font-medium text-[var(--wf-ink)] cursor-pointer disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <label className="block text-xs font-semibold text-[var(--wf-muted)]">
          {mode === 'create' ? 'Опишите замысел своими словами' : 'Что продумать или изменить'}
        </label>
        <textarea
          rows={3}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          placeholder={
            mode === 'create'
              ? 'Например: Запустить B2B-подписку для бухгалтерий за 3 недели с бюджетом до 20 тыс. ₽ и проверить спрос на 5 клиентах…'
              : 'Например: Переформулируй цель под реальный пилот, выдели узкие места и предложи 3 шага на ближайшую неделю…'
          }
          className="w-full rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--wf-ink)]"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void runAnalysis(undefined, false)}
            className="min-h-[38px] px-3.5 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] hover:opacity-90 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Gemini продумывает…</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{proposal ? 'Переосмыслить заново' : 'Продумать с Gemini'}</span>
              </>
            )}
          </button>
          {proposal && (
            <span className="text-[11px] text-[var(--wf-muted)]">
              Ничего не применяется автоматически — отметьте нужные пункты ниже.
            </span>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--wf-danger-border)] bg-[var(--wf-danger-bg)] px-3 py-2.5 text-xs text-[var(--wf-danger-text)] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {proposal && (
        <div className="space-y-3 pt-1 border-t border-[var(--wf-border)]">
          {/* Strategic analysis summary */}
          <div className="rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-border)] p-3 space-y-1">
            <p className="text-[11px] font-semibold text-[var(--wf-accent-text)]">Разбор Gemini</p>
            <p className="text-xs sm:text-sm text-[var(--wf-ink)] leading-relaxed">
              {proposal.analysisSummary}
            </p>
          </div>

          {/* Create mode structured summary vs Edit mode diffs */}
          {mode === 'create' ? (
            <div className="rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-border)] p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-sm text-[var(--wf-ink)]">{proposal.name}</span>
                <span className="text-[var(--wf-accent-text)] font-semibold">
                  Приоритет №{proposal.priority}
                </span>
              </div>
              <p className="text-[var(--wf-ink)]">
                <strong className="text-[var(--wf-muted)]">Суть и цель:</strong> {proposal.purpose}
              </p>
              <p className="text-[var(--wf-ink)]">
                <strong className="text-[var(--wf-muted)]">Ожидаемый результат:</strong>{' '}
                {proposal.expectedOutcome}
              </p>
              {proposal.nearestResult && (
                <p className="text-[var(--wf-ink)]">
                  <strong className="text-[var(--wf-muted)]">Ближайший чекпоинт:</strong>{' '}
                  {proposal.nearestResult}
                </p>
              )}
              <p className="text-[var(--wf-ink)]">
                <strong className="text-[var(--wf-muted)]">Первый шаг:</strong> {proposal.nextStep}
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-border)] p-3 space-y-2">
              <p className="text-xs font-bold text-[var(--wf-ink)]">
                Предлагаемые изменения полей ({fieldDiffs.length})
              </p>
              {fieldDiffs.length === 0 ? (
                <p className="text-xs text-[var(--wf-muted)]">
                  Базовые текстовые поля уже в сильной форме — ключевые рекомендации ниже в этапах, рисках и задачах.
                </p>
              ) : (
                <div className="space-y-2">
                  {fieldDiffs.map((diff) => {
                    const checked = selectedDiffKeys.has(diff.key);
                    return (
                      <button
                        key={diff.key}
                        type="button"
                        onClick={() => toggleDiffKey(diff.key)}
                        className="w-full text-left rounded-xl border border-[var(--wf-border)] hover:border-[var(--wf-accent)] p-2.5 flex items-start gap-2 cursor-pointer"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 space-y-1 text-xs">
                          <span className="font-semibold text-[var(--wf-ink)] block">{diff.label}</span>
                          <p className="text-[var(--wf-muted)] line-through">{diff.before}</p>
                          <p className="text-[var(--wf-ink)] font-medium">{diff.after}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Stages, tasks, risks, blockers checklists */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {candidateStages.length > 0 && (
              <div className="rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-border)] p-3 space-y-2">
                <p className="text-xs font-bold text-[var(--wf-ink)]">
                  {mode === 'create' ? 'Этапы проекта' : 'Добавить этапы'} ({candidateStages.length})
                </p>
                <div className="space-y-1.5">
                  {candidateStages.map((stage, idx) => {
                    const checked = selectedStages.has(idx);
                    return (
                      <button
                        key={`${stage}-${idx}`}
                        type="button"
                        onClick={() => toggleIndex(setSelectedStages, idx)}
                        className="w-full text-left flex items-start gap-2 text-xs text-[var(--wf-ink)] cursor-pointer py-0.5"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <span>{stage}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {candidateTasks.length > 0 && (
              <div className="rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-border)] p-3 space-y-2">
                <p className="text-xs font-bold text-[var(--wf-ink)]">
                  {mode === 'create' ? 'Первые задачи' : 'Добавить задачи в работу'} ({candidateTasks.length})
                </p>
                <div className="space-y-1.5">
                  {candidateTasks.map((taskTitle, idx) => {
                    const checked = selectedTasks.has(idx);
                    return (
                      <button
                        key={`${taskTitle}-${idx}`}
                        type="button"
                        onClick={() => toggleIndex(setSelectedTasks, idx)}
                        className="w-full text-left flex items-start gap-2 text-xs text-[var(--wf-ink)] cursor-pointer py-0.5"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <span>{taskTitle}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {candidateRisks.length > 0 && (
              <div className="rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-border)] p-3 space-y-2">
                <p className="text-xs font-bold text-[var(--wf-ink)]">
                  Риски ({candidateRisks.length})
                </p>
                <div className="space-y-1.5">
                  {candidateRisks.map((risk, idx) => {
                    const checked = selectedRisks.has(idx);
                    return (
                      <button
                        key={`${risk.title}-${idx}`}
                        type="button"
                        onClick={() => toggleIndex(setSelectedRisks, idx)}
                        className="w-full text-left flex items-start gap-2 text-xs text-[var(--wf-ink)] cursor-pointer py-0.5"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <span>
                          {risk.title}{' '}
                          <span className="text-[11px] text-[var(--wf-muted)]">
                            ({RISK_LEVEL_LABELS[risk.level]})
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {candidateBlockers.length > 0 && (
              <div className="rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-border)] p-3 space-y-2">
                <p className="text-xs font-bold text-[var(--wf-ink)]">
                  Блокеры и ограничения ({candidateBlockers.length})
                </p>
                <div className="space-y-1.5">
                  {candidateBlockers.map((blocker, idx) => {
                    const checked = selectedBlockers.has(idx);
                    return (
                      <button
                        key={`${blocker}-${idx}`}
                        type="button"
                        onClick={() => toggleIndex(setSelectedBlockers, idx)}
                        className="w-full text-left flex items-start gap-2 text-xs text-[var(--wf-ink)] cursor-pointer py-0.5"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--wf-accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--wf-muted)] shrink-0 mt-0.5" />
                        )}
                        <span>{blocker}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Blind spots */}
          {proposal.blindSpots.length > 0 && (
            <div className="rounded-xl bg-[var(--wf-warn-bg)] border border-[var(--wf-warn-border)] p-3 space-y-1.5">
              <p className="text-xs font-semibold text-[var(--wf-warn-text)] flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Что проверить (слепые пятна)</span>
              </p>
              <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--wf-warn-text)]">
                {proposal.blindSpots.map((spot, i) => (
                  <li key={i}>{spot}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Clarifying questions loop */}
          {proposal.clarifyingQuestions.length > 0 && (
            <div className="rounded-xl bg-[var(--wf-surface)] border border-[var(--wf-border)] p-3 space-y-2.5">
              <p className="text-xs font-bold text-[var(--wf-ink)]">
                Уточняющие вопросы от Gemini (по желанию)
              </p>
              <div className="space-y-2">
                {proposal.clarifyingQuestions.map((question, idx) => (
                  <div key={idx} className="space-y-1">
                    <label className="block text-xs text-[var(--wf-ink)] font-medium">
                      {idx + 1}. {question}
                    </label>
                    <input
                      type="text"
                      value={questionAnswers[idx] ?? ''}
                      onChange={(e) =>
                        setQuestionAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                      }
                      placeholder="Ваш короткий ответ для уточнения…"
                      className="w-full h-9 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-bg)] px-2.5 text-xs text-[var(--wf-ink)]"
                    />
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={
                  loading ||
                  !proposal.clarifyingQuestions.some((_, idx) => (questionAnswers[idx] || '').trim())
                }
                onClick={() => void runAnalysis(undefined, true)}
                className="min-h-[34px] px-3 rounded-xl border border-[var(--wf-border)] hover:border-[var(--wf-accent)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Уточнить и пересчитать</span>
              </button>
            </div>
          )}

          {/* Apply buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {mode === 'create' ? (
              <>
                {onCreateDirectly && (
                  <button
                    type="button"
                    onClick={() => {
                      const sel = buildSelection();
                      if (sel) onCreateDirectly(sel);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Создать проект с выбранным</span>
                  </button>
                )}
                {onApplyCreateForm && (
                  <button
                    type="button"
                    onClick={() => {
                      const sel = buildSelection();
                      if (sel) onApplyCreateForm(sel);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
                  >
                    Перенести в форму для правки
                  </button>
                )}
              </>
            ) : (
              <>
                {onApplyEditSelection && (
                  <button
                    type="button"
                    onClick={() => {
                      const sel = buildSelection();
                      if (sel) onApplyEditSelection(sel);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Применить выбранное</span>
                  </button>
                )}
                {onCopyToManualEditor && (
                  <button
                    type="button"
                    onClick={() => onCopyToManualEditor(proposal)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] hover:bg-[var(--wf-surface-muted)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
                  >
                    Открыть в ручном редакторе
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
