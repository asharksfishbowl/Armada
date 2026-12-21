import test from 'node:test';
import assert from 'node:assert/strict';

import { castPackagePath, weightTone } from '../lib/castView';

test('the PCBWay download stays on the same-origin forge prefix', () => {
  assert.equal(castPackagePath('abc/def'), '/forge/casts/abc%2Fdef/package');
});

test('int4 weight tones stay inside the oak ramp', () => {
  assert.equal(weightTone(-7), 'rgb(40, 33, 25)');
  assert.equal(weightTone(7), 'rgb(220, 180, 136)');
  assert.equal(weightTone(99), weightTone(7));
});
