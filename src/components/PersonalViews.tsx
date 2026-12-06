import React, { useState } from 'react';
import { ArrowLeft, Check, Edit3, Eye, EyeOff, Lock, Plus, Target, Trash2, Wallet, X } from 'lucide-react';
import { formatMoney, STAGE_LABELS, summarizePersonalFinances } from '../lib/financeRules';
import {
  FinanceDirection,
  FinanceStageType,
  FinancialRecord,
  Goal,
  Project,
} from '../types/weekflow';
import { ConfirmActionRequest } from './ConfirmActionModal';

interface PersonalViewsProps {
  initialTab?: 'goals' | 'money';
  goal: Goal;
  records: FinancialRecord[];
  currencies: string[];
  incomeCategories: string[];
  expenseCategories: string[];
  projects: Project[];
  hidden: boolean;
  onToggleHidden: () => void;
  onUpdateGoalTarget: (amount: number | null, currency: string) => void;
  onUpdateGoalDetails: (
    patch: Partial<Pick<Goal, 'title' | 'description' | 'horizon' | 'focusAreas'>>
  ) => void;
  onAddFinancialRecord: (record: Omit<FinancialRecord, 'id'>) => void;
  onUpdateFinancialRecord: (
    recordId: string,
    patch: Partial<Omit<FinancialRecord, 'id' | 'contour' | 'source'>>
  ) => void;
  onDeleteFinancialRecord: (recordId: string) => void;
  onAddCurrency: (currency: string) => void;
  onRemoveCurrency: (currency: string) => void;
  onAddCategory: (direction: 'income' | 'expense', name: string) => void;
  onRemoveCategory: (direction: 'income' | 'expense', name: string) => void;
  onRequestConfirm: (req: ConfirmActionRequest) => void;
  onBack: () => void;
}

const DIRECTION_LABELS: Record<FinanceDirection, string> = {
  income: 'Поступление',
  expense: 'Расход',
  savings: 'Накопление',
  capital: 'Капитал',
  obligation: 'Обязательство',
};

export const PersonalViews: React.FC<PersonalViewsProps> = ({
  initialTab = 'goals',
  goal,
  records,
  currencies,
  incomeCategories,
  expenseCategories,
  projects,
  hidden,
  onToggleHidden,
  onUpdateGoalTarget,
  onUpdateGoalDetails,
  onAddFinancialRecord,
  onUpdateFinancialRecord,
  onDeleteFinancialRecord,
  onAddCurrency,
  onRemoveCurrency,
  onAddCategory,
  onRemoveCategory,
  onRequestConfirm,
  onBack,
}) => {
  const [tab, setTab] = useState<'goals' | 'money'>(initialTab);

  // Goal target editor
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState(goal.targetAmount ? String(goal.targetAmount) : '');
  const [targetCurrency, setTargetCurrency] = useState(goal.currency || 'USDT');

  // Goal details & focusAreas editor
  const [editingGoalDetails, setEditingGoalDetails] = useState(false);
  const [goalTitle, setGoalTitle] = useState(goal.title);
  const [goalDesc, setGoalDesc] = useState(goal.description);
  const [goalHorizon, setGoalHorizon] = useState(goal.horizon);
  const [newFocusArea, setNewFocusArea] = useState('');
  const [editingFocusIdx, setEditingFocusIdx] = useState<number | null>(null);
  const [editingFocusText, setEditingFocusText] = useState('');

  // New currency & category
  const [newCurrency, setNewCurrency] = useState('');
  const [newCategory, setNewCategory] = useState('');

  // New financial record form
  const [direction, setDirection] = useState<FinanceDirection>('income');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(currencies[0] ?? 'RUB');
  const [category, setCategory] = useState(incomeCategories[0] ?? 'ЗП в проекте');
  const [stageType, setStageType] = useState<FinanceStageType>('actual');
  const [projectId, setProjectId] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');

  // Edit existing financial record
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [editDirection, setEditDirection] = useState<FinanceDirection>('income');
  const [editAmount, setEditAmount] = useState('');
  const [editCurrency, setEditCurrency] = useState('RUB');
  const [editCategory, setEditCategory] = useState('');
  const [editStageType, setEditStageType] = useState<FinanceStageType>('actual');
  const [editProjectId, setEditProjectId] = useState('');
  const [editDate, setEditDate] = useState('05.12.2026');
  const [editNote, setEditNote] = useState('');

  const summaries = summarizePersonalFinances(records, currencies);
  const personalRecords = records.filter((r) => r.contour === 'personal');

  const currentCategoryOptions =
    direction === 'income' || direction === 'savings' || direction === 'capital'
      ? incomeCategories
      : expenseCategories;

  const currentDirectionGroup: 'income' | 'expense' =
    direction === 'income' || direction === 'savings' || direction === 'capital'
      ? 'income'
      : 'expense';

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetInput.replace(/\s+/g, ''));
    if (!targetInput.trim() || Number.isNaN(num) || num <= 0) {
      onUpdateGoalTarget(null, targetCurrency);
    } else {
      onUpdateGoalTarget(num, targetCurrency);
    }
    setEditingTarget(false);
  };

  const handleSaveGoalDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    onUpdateGoalDetails({
      title: goalTitle.trim(),
      description: goalDesc.trim(),
      horizon: goalHorizon.trim(),
    });
    setEditingGoalDetails(false);
  };

  const handleAddFocusArea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFocusArea.trim()) return;
    onUpdateGoalDetails({
      focusAreas: [...goal.focusAreas, newFocusArea.trim()],
    });
    setNewFocusArea('');
  };

  const handleSaveFocusAreaEdit = (idx: number) => {
    if (!editingFocusText.trim()) return;
    onUpdateGoalDetails({
      focusAreas: goal.focusAreas.map((area, i) => (i === idx ? editingFocusText.trim() : area)),
    });
    setEditingFocusIdx(null);
    setEditingFocusText('');
  };

  const handleAddRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount.replace(/\s+/g, '').replace(',', '.'));
    if (!amount.trim() || Number.isNaN(numeric) || numeric <= 0) {
      setFormError('Укажите корректную положительную сумму.');
      return;
    }
    setFormError('');
    onAddFinancialRecord({
      amount: numeric,
      currency,
      date: '05.12.2026',
      category,
      direction,
      projectId: projectId || null,
      contour: 'personal',
      stageType,
      source: 'user',
      isConfirmed: stageType === 'actual',
      note: note.trim() || undefined,
    });
    setAmount('');
    setNote('');
  };

  const startEditRecord = (rec: FinancialRecord) => {
    setEditingRecordId(rec.id);
    setEditDirection(rec.direction);
    setEditAmount(String(rec.amount));
    setEditCurrency(rec.currency);
    setEditCategory(rec.category);
    setEditStageType(rec.stageType);
    setEditProjectId(rec.projectId ?? '');
    setEditDate(rec.date);
    setEditNote(rec.note ?? '');
  };

  const handleSaveEditRecord = (e: React.FormEvent, recordId: string) => {
    e.preventDefault();
    const numeric = Number(editAmount.replace(/\s+/g, '').replace(',', '.'));
    if (!editAmount.trim() || Number.isNaN(numeric) || numeric <= 0) return;
    onUpdateFinancialRecord(recordId, {
      amount: numeric,
      currency: editCurrency,
      direction: editDirection,
      category: editCategory.trim() || 'Прочее',
      stageType: editStageType,
      isConfirmed: editStageType === 'actual',
      projectId: editProjectId || null,
      date: editDate.trim() || '05.12.2026',
      note: editNote.trim() || undefined,
    });
    setEditingRecordId(null);
  };

  const handleAddCustomCurrency = () => {
    const clean = newCurrency.trim().toUpperCase();
    if (!clean) return;
    onAddCurrency(clean);
    setCurrency(clean);
    setNewCurrency('');
  };

  const handleAddCustomCategory = () => {
    const clean = newCategory.trim();
    if (!clean) return;
    onAddCategory(currentDirectionGroup, clean);
    setCategory(clean);
    setNewCategory('');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 py-2 -ml-2 rounded-xl text-sm font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-surface)] flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад</span>
        </button>

        <button
          type="button"
          onClick={onToggleHidden}
          className="min-h-[40px] px-3.5 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs font-semibold text-[var(--wf-ink)] flex items-center gap-1.5 cursor-pointer"
        >
          {hidden ? <Eye className="w-4 h-4 text-[var(--wf-accent-text)]" /> : <EyeOff className="w-4 h-4" />}
          <span>{hidden ? 'Показать суммы' : 'Скрыть суммы'}</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[var(--wf-muted)] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>Приватный контур · Видно только вам, отделено от экономики компаний</span>
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--wf-ink)] mt-0.5">
            {tab === 'goals' ? 'Мои цели' : 'Мои деньги'}
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[var(--wf-surface-muted)] rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('goals')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              tab === 'goals' ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs' : 'text-[var(--wf-muted)]'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>Мои цели</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('money')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              tab === 'money' ? 'bg-[var(--wf-surface)] text-[var(--wf-ink)] shadow-xs' : 'text-[var(--wf-muted)]'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Мои деньги</span>
          </button>
        </div>
      </div>

      {tab === 'goals' ? (
        <div className="space-y-4">
          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-xs font-semibold text-[var(--wf-accent-text)]">Личная финансовая цель</h2>
            {goal.targetAmount ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-2xl font-bold text-[var(--wf-ink)] tabular-nums">
                    {formatMoney(goal.targetAmount, goal.currency, hidden)}
                  </p>
                  <p className="text-xs text-[var(--wf-muted)] mt-0.5">Целевой ориентир финансовой свободы</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTargetInput(goal.targetAmount ? String(goal.targetAmount) : '');
                    setTargetCurrency(goal.currency || 'USDT');
                    setEditingTarget((prev) => !prev);
                  }}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] cursor-pointer"
                >
                  Изменить
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-sm text-[var(--wf-muted)]">
                  Числовая цель финансовой свободы пока не определена (искусственные суммы не подставляются).
                </p>
                <button
                  type="button"
                  onClick={() => setEditingTarget(true)}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--wf-nav-active-bg)] text-[var(--wf-nav-active-text)] text-xs font-semibold cursor-pointer"
                >
                  Задать личную финансовую цель
                </button>
              </div>
            )}

            {editingTarget && (
              <form onSubmit={handleSaveTarget} className="pt-3 border-t border-[var(--wf-surface-muted)] flex flex-wrap gap-2">
                <input
                  type="number"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder="Сумма цели"
                  className="flex-1 min-w-[140px] h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm tabular-nums"
                />
                <select
                  value={targetCurrency}
                  onChange={(e) => setTargetCurrency(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs font-semibold"
                >
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                >
                  Сохранить
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTarget(false)}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer"
                >
                  Отмена
                </button>
              </form>
            )}
          </section>

          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--wf-ink)]">{goal.title}</h2>
                {goal.horizon && (
                  <p className="text-xs text-[var(--wf-accent-text)] font-medium mt-0.5">
                    Горизонт: {goal.horizon}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setGoalTitle(goal.title);
                  setGoalDesc(goal.description);
                  setGoalHorizon(goal.horizon);
                  setEditingGoalDetails((prev) => !prev);
                }}
                className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Редактировать цель</span>
              </button>
            </div>

            {editingGoalDetails ? (
              <form onSubmit={handleSaveGoalDetails} className="space-y-2.5 bg-[var(--wf-bg)] rounded-xl p-3.5">
                <input
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Формулировка главной цели"
                  required
                  className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-sm font-medium"
                />
                <input
                  type="text"
                  value={goalHorizon}
                  onChange={(e) => setGoalHorizon(e.target.value)}
                  placeholder="Горизонт (например, Долгосрочно / 2027)"
                  className="w-full h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                />
                <textarea
                  rows={2}
                  value={goalDesc}
                  onChange={(e) => setGoalDesc(e.target.value)}
                  placeholder="Описание и смысл цели…"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs sm:text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 rounded-xl bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                  >
                    Сохранить
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingGoalDetails(false)}
                    className="min-h-[38px] px-3 rounded-xl border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer"
                  >
                    Отмена
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-sm text-[var(--wf-muted)]">{goal.description}</p>
            )}

            <div className="pt-2 space-y-2">
              <p className="text-xs font-semibold text-[var(--wf-muted)]">
                Векторы личной работы ({goal.focusAreas.length})
              </p>
              <ol className="space-y-1.5 text-sm text-[var(--wf-ink)]">
                {goal.focusAreas.map((area, i) => (
                  <li key={i} className="rounded-xl bg-[var(--wf-bg)] px-3 py-2 flex items-center justify-between gap-2">
                    {editingFocusIdx === i ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingFocusText}
                          onChange={(e) => setEditingFocusText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveFocusAreaEdit(i);
                            }
                          }}
                          className="flex-1 h-8 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-xs text-[var(--wf-ink)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveFocusAreaEdit(i)}
                          aria-label="Сохранить вектор"
                          className="w-8 h-8 rounded-lg bg-[var(--wf-accent)] text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFocusIdx(null)}
                          aria-label="Отменить"
                          className="w-8 h-8 rounded-lg border border-[var(--wf-border)] text-[var(--wf-muted)] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="flex-1">
                          <span className="text-xs font-bold text-[var(--wf-muted)] mr-2 tabular-nums">
                            {i + 1}.
                          </span>
                          {area}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFocusIdx(i);
                              setEditingFocusText(area);
                            }}
                            aria-label={`Редактировать вектор ${i + 1}`}
                            className="w-7 h-7 rounded-lg text-[var(--wf-muted)] hover:text-[var(--wf-ink)] flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestConfirm({
                                title: 'Удалить вектор личной работы?',
                                description: `Пункт «${area}» будет убран из списка векторов.`,
                                confirmLabel: 'Удалить',
                                tone: 'danger',
                                onConfirm: () =>
                                  onUpdateGoalDetails({
                                    focusAreas: goal.focusAreas.filter((_, idx) => idx !== i),
                                  }),
                              })
                            }
                            aria-label={`Удалить вектор ${i + 1}`}
                            className="w-7 h-7 rounded-lg text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ol>

              <form onSubmit={handleAddFocusArea} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newFocusArea}
                  onChange={(e) => setNewFocusArea(e.target.value)}
                  placeholder="Добавить вектор личной работы…"
                  className="flex-1 h-9 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Вектор</span>
                </button>
              </form>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Currency Summaries separated strictly by stage */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {summaries.map((sum) => (
              <section key={sum.currency} className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[var(--wf-ink)]">{sum.currency}</h2>
                  <span className="text-xs text-[var(--wf-muted)]">Фактический баланс</span>
                </div>
                <p className="text-2xl font-bold text-[var(--wf-ink)] tabular-nums">
                  {formatMoney(sum.netActual, sum.currency, hidden)}
                </p>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--wf-surface-muted)] text-xs">
                  <div>
                    <span className="text-[var(--wf-muted)] block">Факт поступлений</span>
                    <strong className="text-[var(--wf-accent-text)] tabular-nums">
                      {formatMoney(sum.income.actual, sum.currency, hidden)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--wf-muted)] block">Начисление</span>
                    <strong className="text-[var(--wf-ink)] tabular-nums">
                      {formatMoney(sum.income.accrual, sum.currency, hidden)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--wf-muted)] block">Договорённость</span>
                    <strong className="text-[var(--wf-ink)] tabular-nums">
                      {formatMoney(sum.income.agreement, sum.currency, hidden)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--wf-muted)] block">Прогноз</span>
                    <strong className="text-[var(--wf-muted)] tabular-nums">
                      {formatMoney(sum.income.forecast, sum.currency, hidden)}
                    </strong>
                  </div>
                </div>
              </section>
            ))}
          </div>

          {/* Add Real Record Form */}
          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">Добавить финансовую запись</h2>

            <form onSubmit={handleAddRecord} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  aria-label="Тип операции"
                  value={direction}
                  onChange={(e) => {
                    const nextDir = e.target.value as FinanceDirection;
                    setDirection(nextDir);
                    const nextCats =
                      nextDir === 'income' || nextDir === 'savings' || nextDir === 'capital'
                        ? incomeCategories
                        : expenseCategories;
                    setCategory(nextCats[0] ?? 'Другое');
                  }}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium"
                >
                  {Object.entries(DIRECTION_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Сумма"
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-sm tabular-nums"
                />

                <select
                  aria-label="Валюта"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-semibold"
                >
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  aria-label="Категория"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
                >
                  {currentCategoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Статус денег"
                  value={stageType}
                  onChange={(e) => setStageType(e.target.value as FinanceStageType)}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs font-medium"
                >
                  <option value="actual">Факт (деньги получены/списаны)</option>
                  <option value="accrual">Начисление</option>
                  <option value="agreement">Договорённость</option>
                  <option value="forecast">Прогноз</option>
                </select>

                <select
                  aria-label="Источник / проект"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
                >
                  <option value="">Без привязки к проекту</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Комментарий (опционально)"
                  className="flex-1 h-10 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] text-white text-xs font-semibold cursor-pointer"
                >
                  Записать
                </button>
              </div>

              {formError && <p className="text-xs text-[var(--wf-danger-text)]">{formError}</p>}
            </form>

            {/* Flexible custom Currency & Category controls + removal */}
            <div className="pt-3 border-t border-[var(--wf-surface-muted)] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="Своя категория (например, Дивиденды)…"
                    className="flex-1 h-9 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomCategory}
                    className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Категория</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {currentCategoryOptions.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--wf-bg)] border border-[var(--wf-border)] text-[11px] text-[var(--wf-ink)]"
                    >
                      <span>{cat}</span>
                      {currentCategoryOptions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onRequestConfirm({
                              title: `Удалить категорию «${cat}»?`,
                              description: 'Категория исчезнет из списка выбора. Существующие записи сохранятся.',
                              confirmLabel: 'Удалить',
                              tone: 'warning',
                              onConfirm: () => onRemoveCategory(currentDirectionGroup, cat),
                            })
                          }
                          aria-label={`Удалить категорию «${cat}»`}
                          className="text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value)}
                    placeholder="Добавить валюту (KGS, USD)…"
                    className="flex-1 h-9 px-3 rounded-xl border border-[var(--wf-border)] bg-[var(--wf-bg)] text-[var(--wf-ink)] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomCurrency}
                    className="min-h-[36px] px-3 rounded-xl border border-[var(--wf-border)] text-xs font-semibold text-[var(--wf-ink)] hover:bg-[var(--wf-bg)] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Валюта</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {currencies.map((cur) => (
                    <span
                      key={cur}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--wf-bg)] border border-[var(--wf-border)] text-[11px] font-semibold text-[var(--wf-ink)]"
                    >
                      <span>{cur}</span>
                      {currencies.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onRequestConfirm({
                              title: `Удалить валюту «${cur}»?`,
                              description: 'Валюта скроется из сводок и новых операций, старые записи сохранятся.',
                              confirmLabel: 'Удалить',
                              tone: 'warning',
                              onConfirm: () => onRemoveCurrency(cur),
                            })
                          }
                          aria-label={`Удалить валюту «${cur}»`}
                          className="text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Records Ledger with Edit & Confirmed Delete */}
          <section className="bg-[var(--wf-surface)] border border-[var(--wf-border)] rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--wf-ink)]">История записей ({personalRecords.length})</h2>
            {personalRecords.length > 0 ? (
              <div className="divide-y divide-[var(--wf-surface-muted)]">
                {personalRecords.map((rec) => {
                  const isEditing = editingRecordId === rec.id;
                  const editCats =
                    editDirection === 'income' || editDirection === 'savings' || editDirection === 'capital'
                      ? incomeCategories
                      : expenseCategories;
                  return (
                    <div key={rec.id} className="py-3">
                      {isEditing ? (
                        <form onSubmit={(e) => handleSaveEditRecord(e, rec.id)} className="space-y-2.5 bg-[var(--wf-bg)] rounded-xl p-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              aria-label="Тип операции"
                              value={editDirection}
                              onChange={(e) => setEditDirection(e.target.value as FinanceDirection)}
                              className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                            >
                              {Object.entries(DIRECTION_LABELS).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              placeholder="Сумма"
                              className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs tabular-nums"
                            />
                            <select
                              aria-label="Валюта записи"
                              value={editCurrency}
                              onChange={(e) => setEditCurrency(e.target.value)}
                              className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs font-semibold"
                            >
                              {currencies.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              aria-label="Категория записи"
                              value={editCats.includes(editCategory) ? editCategory : editCats[0] ?? editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                            >
                              {editCats.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Статус записи"
                              value={editStageType}
                              onChange={(e) => setEditStageType(e.target.value as FinanceStageType)}
                              className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                            >
                              <option value="actual">Факт</option>
                              <option value="accrual">Начисление</option>
                              <option value="agreement">Договорённость</option>
                              <option value="forecast">Прогноз</option>
                            </select>
                            <select
                              aria-label="Проект записи"
                              value={editProjectId}
                              onChange={(e) => setEditProjectId(e.target.value)}
                              className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                            >
                              <option value="">Без проекта</option>
                              {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              placeholder="Дата (05.12.2026)"
                              className="h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs tabular-nums"
                            />
                            <input
                              type="text"
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              placeholder="Комментарий"
                              className="sm:col-span-2 h-9 px-2.5 rounded-lg border border-[var(--wf-border)] bg-[var(--wf-surface)] text-[var(--wf-ink)] text-xs"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              className="min-h-[36px] px-3.5 rounded-lg bg-[var(--wf-accent)] text-white text-xs font-semibold cursor-pointer"
                            >
                              Сохранить
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRecordId(null)}
                              className="min-h-[36px] px-3 rounded-lg border border-[var(--wf-border)] text-xs text-[var(--wf-muted)] cursor-pointer"
                            >
                              Отмена
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[var(--wf-ink)]">
                              {rec.category} · {DIRECTION_LABELS[rec.direction]}
                            </p>
                            <p className="text-xs text-[var(--wf-muted)] tabular-nums">
                              {STAGE_LABELS[rec.stageType]} · {rec.date}
                              {rec.note ? ` · ${rec.note}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <p
                              className={`text-sm font-bold tabular-nums ${
                                rec.direction === 'expense' || rec.direction === 'obligation'
                                  ? 'text-[var(--wf-muted)]'
                                  : 'text-[var(--wf-accent-text)]'
                              }`}
                            >
                              {rec.direction === 'expense' || rec.direction === 'obligation' ? '−' : '+'}
                              {formatMoney(rec.amount, rec.currency, hidden)}
                            </p>
                            <button
                              type="button"
                              onClick={() => startEditRecord(rec)}
                              aria-label="Редактировать финансовую запись"
                              className="w-8 h-8 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-ink)] flex items-center justify-center cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestConfirm({
                                  title: 'Удалить финансовую запись?',
                                  description: `${rec.category}: ${formatMoney(rec.amount, rec.currency, hidden)} (${rec.date}) будет удалена из личного контура.`,
                                  confirmLabel: 'Удалить запись',
                                  tone: 'danger',
                                  onConfirm: () => onDeleteFinancialRecord(rec.id),
                                })
                              }
                              aria-label="Удалить финансовую запись"
                              className="w-8 h-8 rounded-lg border border-[var(--wf-border)] hover:bg-[var(--wf-danger-bg)] text-[var(--wf-muted)] hover:text-[var(--wf-danger-text)] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[var(--wf-muted)]">
                Личных финансовых записей пока нет — вымышленные суммы не подставляются. Добавьте первую запись выше.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
