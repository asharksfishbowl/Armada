import test from 'node:test';
import assert from 'node:assert/strict';

import { downloadLabel, pairVerdict } from '../lib/reasoner';

test('download progress is shown in megabytes', () => {
  assert.equal(
    downloadLabel({ received_bytes: 100_400_000, total_bytes: 653_536_432 }),
    'Downloading · 100 of 654 MB',
  );
});

test('the verdict reports movement without judging it', () => {
  assert.match(pairVerdict('True', 'False'), /changed/);
  assert.match(pairVerdict('True', 'True'), /stayed the same/);
});
