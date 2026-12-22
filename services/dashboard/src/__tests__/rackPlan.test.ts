import test from 'node:test';
import assert from 'node:assert/strict';

import { planRack } from '../lib/rackPlan';

test('a rack plan counts cards, servers, and racks from the sessions one card holds', () => {
  const plan = planRack({
    concurrentSessions: 32,
    sessionsPerCard: 4,
    cardMemoryGb: 24,
    modelMemoryGb: 6,
    slotsPerServer: 8,
    serversPerRack: 10,
  });
  assert.equal(plan.modelFits, true);
  assert.equal(plan.cards, 8);
  assert.equal(plan.servers, 1);
  assert.equal(plan.racks, 1);
});

test('a card smaller than the model memory fits no conversations', () => {
  const plan = planRack({
    concurrentSessions: 32,
    sessionsPerCard: 4,
    cardMemoryGb: 4,
    modelMemoryGb: 6,
    slotsPerServer: 8,
    serversPerRack: 10,
  });
  assert.equal(plan.modelFits, false);
  assert.equal(plan.cards, 0);
  assert.equal(plan.racks, 0);
});
