import test from 'node:test';
import assert from 'node:assert/strict';

import { cosineLabel, mapExtent, mapPath, placeCoord, varianceLabel } from '../lib/corpusMap';

test('the map path stays on the forge prefix and encodes the query', () => {
  assert.equal(mapPath('abc/def'), '/forge/corpora/abc%2Fdef/map');
  assert.equal(mapPath('c1', 'beef broth'), '/forge/corpora/c1/map?q=beef%20broth');
});

test('placing points keeps their order and brings them into the view', () => {
  const extent = mapExtent([
    { x: -2, y: 0, z: 0 },
    { x: 2, y: 1, z: -1 },
  ]);
  const left = placeCoord({ x: -2, y: 0, z: 0 }, extent);
  const right = placeCoord({ x: 2, y: 0, z: 0 }, extent);
  assert.ok(left.x < right.x);
  assert.ok(Math.abs(left.x) <= 0.81);
  assert.ok(Math.abs(right.x) <= 0.81);
});

test('a neighbor rank is labelled as cosine similarity', () => {
  assert.equal(cosineLabel(0.81234), 'cosine 0.812');
  assert.equal(varianceLabel([0.412, 0.2, 0.05]), 'PC1 41% · PC2 20% · PC3 5%');
});
