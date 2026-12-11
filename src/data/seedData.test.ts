import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_APP_STATE } from './seedData.ts';

test('Initial app state has zero projects for clean editable slate', () => {
  assert.equal(INITIAL_APP_STATE.projects.length, 0);
  assert.equal(INITIAL_APP_STATE.stages.length, 0);
  assert.equal(INITIAL_APP_STATE.tasks.length, 0);
});
