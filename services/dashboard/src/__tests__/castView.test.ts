import test from 'node:test';
import assert from 'node:assert/strict';

import { castPackagePath, weightTone } from '../lib/castView';

test('the PCBWay download stays on the same-origin forge prefix', () => {
  assert.equal(castPackagePath('abc/def'), '/forge/casts/abc%2Fdef/package');
});

test('int4 weight tones stay inside the blue ramp', () => {
  assert.equal(weightTone(-7), 'rgb(20, 50, 70)');
  assert.equal(weightTone(7), 'rgb(60, 173, 240)');
  assert.equal(weightTone(99), weightTone(7));
});
