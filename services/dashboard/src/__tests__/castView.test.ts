import test from 'node:test';
import assert from 'node:assert/strict';

import { castPackagePath, castSceneColors, weightTone } from '../lib/castView';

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
