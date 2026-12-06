import { FinancialRecord, FinanceStageType } from '../types/weekflow';

export interface StageTotals {
  forecast: number;
  agreement: number;
  accrual: number;
  actual: number;
}

export interface CurrencySummary {
  currency: string;
  income: StageTotals;
  expense: StageTotals;
  netActual: number;
}

function emptyStages(): StageTotals {
  return { forecast: 0, agreement: 0, accrual: 0, actual: 0 };
}

export function summarizePersonalFinances(
  records: FinancialRecord[],
  currencies: string[]
): CurrencySummary[] {
  // Strictly isolate personal contour from company economics
  const personalRecords = records.filter((r) => r.contour === 'personal');

  return currencies.map((currency) => {
    const income = emptyStages();
    const expense = emptyStages();

    for (const rec of personalRecords) {
      if (rec.currency !== currency) continue;
      if (rec.direction === 'income' || rec.direction === 'savings' || rec.direction === 'capital') {
        income[rec.stageType] += rec.amount;
      } else {
        expense[rec.stageType] += rec.amount;
      }
    }

    return {
      currency,
      income,
      expense,
      netActual: income.actual - expense.actual,
    };
  });
}

export const STAGE_LABELS: Record<FinanceStageType, string> = {
  actual: 'Факт',
  accrual: 'Начисление',
  agreement: 'Договорённость',
  forecast: 'Прогноз',
};

export function formatMoney(amount: number, currency: string, hidden: boolean): string {
  if (hidden) return `•••• ${currency}`;
  const formatted = new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: 2,
  }).format(amount);
  return `${formatted} ${currency === 'RUB' ? '₽' : currency}`;
}
