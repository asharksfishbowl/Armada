import test from 'node:test';
import assert from 'node:assert/strict';

import { castPackagePath, castSceneColors, estimateCastCost, weightTone } from '../lib/castView';

test('the PCBWay download stays on the same-origin forge prefix', () => {
  assert.equal(castPackagePath('abc/def'), '/forge/casts/abc%2Fdef/package');
});

test('int4 weight tones stay inside the blue ramp', () => {
  assert.equal(weightTone(-7), 'rgb(20, 50, 70)');
  assert.equal(weightTone(7), 'rgb(60, 173, 240)');
  assert.equal(weightTone(99), weightTone(7));
  assert.equal(weightTone(-7, 'light'), 'rgb(70, 150, 190)');
  assert.equal(weightTone(7, 'light'), 'rgb(160, 220, 255)');
});

test('the light cast scene uses a deep plate and a bright chip', () => {
  const light = castSceneColors('light');
  const dark = castSceneColors('dark');
  assert.equal(light.board, '#0C4EAE');
  assert.equal(light.chip, '#7AF0FF');
  assert.notEqual(light.board, light.ground);
  assert.notEqual(light.chip, light.board);
  assert.equal(dark.chip, '#00B4FD');
});

test('the cost estimate scales parts and fabrication with board count', () => {
  const one = estimateCastCost({
    boards: 1,
    assembly: false,
    lines: [{ id: 'U1', label: 'U1', quantity: 1, unitUsd: 8.5 }],
    fabSetupUsd: 5,
    fabPerBoardUsd: 2.4,
    assemblyPerBoardUsd: 8,
  });
  assert.equal(one.partsUsd, 8.5);
  assert.equal(one.fabUsd, 7.4);
  assert.equal(one.assemblyUsd, 0);
  assert.equal(one.totalUsd, 15.9);

  const five = estimateCastCost({
    boards: 5,
    assembly: true,
    lines: [{ id: 'U1', label: 'U1', quantity: 1, unitUsd: 8.5 }],
    fabSetupUsd: 5,
    fabPerBoardUsd: 2.4,
    assemblyPerBoardUsd: 8,
  });
  assert.equal(five.partsUsd, 42.5);
  assert.equal(five.fabUsd, 17);
  assert.equal(five.assemblyUsd, 40);
  assert.equal(five.totalUsd, 99.5);
  assert.equal(five.perBoardUsd, 19.9);
});
