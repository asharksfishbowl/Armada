import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MODEL_NAME,
  previewJsonl,
  scorePairs,
  stalenessLabel,
  trainingStages,
} from '../lib/trainingView';

test('a smoke run locks Promote from the first frame and skips the split', () => {
  const stages = trainingStages({
    runStatus: 'queued',
    runKind: 'smoke',
    hasSplit: false,
    adapterStatus: null,
    evalCompleted: null,
    evalPassed: null,
    evalError: null,
    judgeErrors: 0,
  });
  assert.equal(stages.find((stage) => stage.id === 'Split')?.note, 'not required · smoke');
  assert.equal(stages.find((stage) => stage.id === 'Promote')?.state, 'locked');
  assert.equal(stages.find((stage) => stage.id === 'Promote')?.note, 'not promotable · smoke');
  assert.equal(stages.find((stage) => stage.id === 'Train')?.state, 'active');
});

test('a succeeded quality run moves the active mark to Evaluate', () => {
  const stages = trainingStages({
    runStatus: 'succeeded',
    runKind: 'quality',
    hasSplit: true,
    adapterStatus: 'pending_eval',
    evalCompleted: false,
    evalPassed: null,
    evalError: null,
    judgeErrors: 0,
  });
  assert.equal(stages.find((stage) => stage.id === 'Train')?.state, 'done');
  assert.equal(stages.find((stage) => stage.id === 'Evaluate')?.state, 'active');
  assert.equal(stages.find((stage) => stage.id === 'Promote')?.state, 'pending');
});

test('JSONL preview counts records and names a bad line', () => {
  const preview = previewJsonl('{"instruction":"a","response":"b"}\n{"instruction":"a"}\n');
  assert.equal(preview.lineCount, 2);
  assert.equal(preview.problems[0]?.line, 2);
  assert.match(preview.problems[0]?.message ?? '', /response/);
});

test('a model name matches the stored training name', () => {
  assert.equal(MODEL_NAME.test('kitchen-notes'), true);
  assert.equal(MODEL_NAME.test('Kitchen Notes'), false);
});

test('fact-change scores are compared, higher is better, and absent when not run', () => {
  const pairs = scorePairs(
    { fact_change_rate: 0.75, fact_hold_rate: 0.5, fact_pairs: 48 },
    { fact_change_rate: 0.5, fact_hold_rate: 0.75, fact_pairs: 48 },
  );
  assert.deepEqual(pairs.map((pair) => [pair.metric, pair.delta]), [
    ['fact_change_rate', 0.25],
    ['fact_hold_rate', -0.25],
  ]);
  assert.deepEqual(scorePairs({ task_success_rate: null }, { task_success_rate: null }), []);
});

test('score pairs call out a perplexity drop as a positive delta', () => {
  const pairs = scorePairs(
    { held_out_perplexity: 8, tool_call_validity: 0.9 },
    { held_out_perplexity: 10, tool_call_validity: 0.8 },
  );
  const perplexity = pairs.find((pair) => pair.metric === 'held_out_perplexity');
  assert.equal(perplexity?.delta, 2);
  assert.equal(stalenessLabel(20_000, 2_000).text, 'no progress reported in 20s');
});
