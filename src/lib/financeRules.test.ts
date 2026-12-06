import test from 'node:test';
import assert from 'node:assert/strict';
import { FinancialRecord } from '../types/weekflow';
import { formatMoney, summarizePersonalFinances } from './financeRules';

test('summarizePersonalFinances isolates personal contour and keeps forecast separate from actual', () => {
  const records: FinancialRecord[] = [
    {
      id: '1',
      amount: 150000,
      currency: 'RUB',
      date: '2026-12-05',
      category: 'ЗП в проекте',
      direction: 'income',
      projectId: null,
      contour: 'personal',
      stageType: 'actual',
      source: 'user',
      isConfirmed: true,
    },
    {
      id: '2',
      amount: 50000,
      currency: 'RUB',
      date: '2026-12-10',
      category: 'Продажа карт',
      direction: 'income',
      projectId: 'proj-cards-pilot',
      contour: 'personal',
      stageType: 'forecast',
      source: 'user',
      isConfirmed: false,
    },
    {
      id: '3',
      amount: 999999,
      currency: 'RUB',
      date: '2026-12-05',
      category: 'Оборот компании',
      direction: 'income',
      projectId: 'proj-ved',
      contour: 'business',
      stageType: 'actual',
      source: 'user',
      isConfirmed: true,
    },
  ];

  const summary = summarizePersonalFinances(records, ['RUB', 'USDT']);
  const rub = summary.find((s) => s.currency === 'RUB')!;
  assert.equal(rub.income.actual, 150000);
  assert.equal(rub.income.forecast, 50000);
  assert.equal(rub.netActual, 150000);
});

test('formatMoney masks values when privacy toggle is active', () => {
  assert.equal(formatMoney(12500, 'RUB', true), '•••• RUB');
  assert.ok(formatMoney(250, 'USDT', false).includes('USDT'));
});
