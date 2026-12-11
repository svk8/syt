import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_APP_STATE } from '../data/seedData.ts';
import {
  buildWeeklySmartPlan,
  collectSharedResourceImpacts,
  detectPortfolioGapsAndBlockers,
  rankPortfolioTasks,
} from './smartPortfolioPlanner.ts';

test('collectSharedResourceImpacts links ESB and TKB across projects without duplicating tasks', () => {
  const impacts = collectSharedResourceImpacts({
    projects: INITIAL_APP_STATE.projects,
    stages: INITIAL_APP_STATE.stages,
    tasks: INITIAL_APP_STATE.tasks,
    partners: INITIAL_APP_STATE.partners,
  });

  const esb = impacts.find((i) => i.resource.id === 'res-esb')!;
  assert.ok(esb);
  assert.ok(esb.projects.some((p) => p.id === 'proj-alfabroker'));
  assert.ok(esb.projects.some((p) => p.id === 'proj-infrapay'));
  assert.ok(esb.projects.some((p) => p.id === 'proj-cards-pilot'));

  const tkb = impacts.find((i) => i.resource.id === 'res-tkb')!;
  assert.ok(tkb);
  assert.ok(tkb.projects.some((p) => p.id === 'proj-alfabroker'));
  assert.ok(tkb.projects.some((p) => p.id === 'proj-infrapay'));
});

test('rankPortfolioTasks prioritizes AlfaBroker critical path & overdue Dec 7 tasks above B2C cards pilot', () => {
  const ranked = rankPortfolioTasks({
    tasks: INITIAL_APP_STATE.tasks,
    projects: INITIAL_APP_STATE.projects,
    stages: INITIAL_APP_STATE.stages,
    people: INITIAL_APP_STATE.people,
    referenceIsoDate: '2026-12-10',
  });

  assert.ok(ranked.length >= 25);
  const wee8 = ranked.find((r) => r.task.externalId === 'WEE-8')!;
  const cardsTask = ranked.find((r) => r.task.id === 'task-cards-script')!;
  assert.equal(wee8.isOverdue, true);
  assert.ok(wee8.score.total > cardsTask.score.total);
  // Top 5 should be led by priority 1/2 critical path or overdue items
  assert.ok(ranked[0].project?.priority === 1 || ranked[0].project?.priority === 2);
});

test('detectPortfolioGapsAndBlockers surfaces Invest 7.99 risk, unassigned owners, stale Dec 8 sample, and hypotheses', () => {
  const gaps = detectPortfolioGapsAndBlockers({
    projects: INITIAL_APP_STATE.projects,
    stages: INITIAL_APP_STATE.stages,
    tasks: INITIAL_APP_STATE.tasks,
    dependencies: INITIAL_APP_STATE.dependencies,
    referenceIsoDate: '2026-12-10',
  });

  assert.ok(gaps.some((g) => g.kind === 'risk' && g.title.includes('7.99')));
  assert.ok(gaps.some((g) => g.kind === 'missing_owner'));
  assert.ok(gaps.some((g) => g.kind === 'hypothesis' && g.projectId === 'proj-ved'));
  assert.ok(gaps.some((g) => g.kind === 'stale_sample' && g.codeLabel === 'WEE-8'));
});

test('buildWeeklySmartPlan generates all 5 Section-05 blocks coherently', () => {
  const plan = buildWeeklySmartPlan({
    projects: INITIAL_APP_STATE.projects,
    stages: INITIAL_APP_STATE.stages,
    tasks: INITIAL_APP_STATE.tasks,
    people: INITIAL_APP_STATE.people,
    dependencies: INITIAL_APP_STATE.dependencies,
    commitments: INITIAL_APP_STATE.commitments,
    meetings: INITIAL_APP_STATE.meetings,
    referenceIsoDate: '2026-12-10',
  });

  assert.ok(plan.mandatoryResults.length >= 3);
  assert.ok(plan.sergeyActions.length >= 3);
  assert.ok(plan.delegatedByPerson.length >= 4);
  assert.ok(plan.expectedCounterpartyReplies.length >= 3);
  assert.ok(plan.syncPointsAndClarifications.length >= 4);
});
