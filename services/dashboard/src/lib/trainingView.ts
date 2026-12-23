/**
 * Training page logic that the dashboard suite can test without a DOM.
 *
 * The stage rail, the JSONL preview, and the score comparison are decisions, not layout.
 * Keeping them here means a wrong promotion path or a JSONL line accepted by the preview
 * and rejected by forge fails in `npm test`.
 */

export const MODEL_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

export type StageId = 'Dataset' | 'Split' | 'Train' | 'Evaluate' | 'Promote';
export type StageState = 'done' | 'active' | 'pending' | 'failed' | 'locked' | 'skipped' | 'rejected';

export interface Stage {
  id: StageId;
  state: StageState;
  note: string | null;
}

export interface StageInput {
  runStatus: string;
  runKind: string;
  hasSplit: boolean;
  adapterStatus: string | null;
  evalCompleted: boolean | null;
  evalPassed: boolean | null;
  evalError: string | null;
  judgeErrors: number;
}

export function trainingStages(input: StageInput): Stage[] {
  const smoke = input.runKind === 'smoke';
  const trainDone = input.runStatus === 'succeeded';
  const trainFailed = input.runStatus === 'failed';
  const trainActive = input.runStatus === 'queued' || input.runStatus === 'running';

  const split: Stage = input.hasSplit
    ? { id: 'Split', state: 'done', note: null }
    : smoke
      ? { id: 'Split', state: 'skipped', note: 'not required · smoke' }
      : { id: 'Split', state: 'pending', note: null };

  let train: Stage;
  if (trainFailed) train = { id: 'Train', state: 'failed', note: null };
  else if (trainDone) train = { id: 'Train', state: 'done', note: null };
  else if (input.runStatus === 'cancelled') train = { id: 'Train', state: 'skipped', note: 'cancelled' };
  else if (trainActive) train = { id: 'Train', state: 'active', note: null };
  else train = { id: 'Train', state: 'pending', note: null };

  let evaluate: Stage;
  if (smoke && trainDone) {
    evaluate = { id: 'Evaluate', state: 'skipped', note: 'not evaluated · smoke' };
  } else if (!trainDone) {
    evaluate = { id: 'Evaluate', state: 'pending', note: null };
  } else if (input.evalCompleted === true && input.evalPassed === true) {
    evaluate = { id: 'Evaluate', state: 'done', note: null };
  } else if (input.evalCompleted === true && input.evalPassed === false) {
    evaluate = { id: 'Evaluate', state: 'rejected', note: null };
  } else if (input.adapterStatus === 'rejected') {
    evaluate = { id: 'Evaluate', state: 'rejected', note: null };
  } else {
    const reason = input.evalError
      ? input.evalError
      : input.evalCompleted === false
        ? `gate did not complete · ${input.judgeErrors} judge errors`
        : null;
    evaluate = { id: 'Evaluate', state: 'active', note: reason };
  }

  let promote: Stage;
  if (smoke) {
    promote = { id: 'Promote', state: 'locked', note: 'not promotable · smoke' };
  } else if (input.adapterStatus === 'promoted') {
    promote = { id: 'Promote', state: 'done', note: null };
  } else if (input.evalPassed === true && input.adapterStatus === 'pending_eval') {
    promote = { id: 'Promote', state: 'failed', note: 'registration failed' };
  } else if (input.adapterStatus === 'rejected') {
    promote = { id: 'Promote', state: 'skipped', note: 'not promoted' };
  } else {
    promote = { id: 'Promote', state: 'pending', note: null };
  }

  return [
    { id: 'Dataset', state: 'done', note: null },
    split,
    train,
    evaluate,
    promote,
  ];
}

export interface JsonlPreview {
  lineCount: number;
  firstRecord: string | null;
  problems: { line: number; message: string }[];
}

export function previewJsonl(text: string): JsonlPreview {
  const problems: { line: number; message: string }[] = [];
  let lineCount = 0;
  let firstRecord: string | null = null;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (line === '') return;
    lineCount += 1;
    const number = index + 1;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      problems.push({ line: number, message: 'not valid JSON' });
      return;
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      problems.push({ line: number, message: 'expected a JSON object' });
      return;
    }
    const record = parsed as { instruction?: unknown; response?: unknown };
    if (typeof record.instruction !== 'string' || record.instruction.trim() === '') {
      problems.push({ line: number, message: 'instruction must be a non-empty string' });
    }
    if (typeof record.response !== 'string' || record.response.trim() === '') {
      problems.push({ line: number, message: 'response must be a non-empty string' });
    }
    if (firstRecord === null && problems.every((problem) => problem.line !== number)) {
      firstRecord = line;
    }
  });

  if (lineCount === 0) problems.push({ line: 0, message: 'the file has no JSONL records' });
  return { lineCount, firstRecord, problems };
}

export interface ScorePair {
  metric: string;
  candidate: number;
  baseline: number;
  /** Positive means the candidate is better for this metric. */
  delta: number;
  lowerIsBetter: boolean;
}

const LOWER_IS_BETTER = new Set(['held_out_perplexity']);

export function scorePairs(
  candidate: Record<string, number | null> | null | undefined,
  baseline: Record<string, number | null> | null | undefined,
): ScorePair[] {
  if (!candidate || !baseline) return [];
  const metrics = [
    'tool_call_validity',
    'held_out_perplexity',
    'task_success_rate',
    'fact_change_rate',
    'fact_hold_rate',
  ];
  return metrics.flatMap((metric) => {
    const left = candidate[metric];
    const right = baseline[metric];
    if (typeof left !== 'number' || typeof right !== 'number') return [];
    const lowerIsBetter = LOWER_IS_BETTER.has(metric);
    return [{
      metric,
      candidate: left,
      baseline: right,
      delta: lowerIsBetter ? right - left : left - right,
      lowerIsBetter,
    }];
  });
}

export function stalenessLabel(ageMs: number, medianMs: number | null): { tone: 'dim' | 'fg' | 'warn'; text: string } {
  const duration = formatAge(ageMs);
  if (medianMs !== null && medianMs > 0 && ageMs > medianMs * 5) {
    return { tone: 'warn', text: `no progress reported in ${duration}` };
  }
  if (medianMs !== null && medianMs > 0 && ageMs > medianMs * 2) {
    return { tone: 'fg', text: `last update ${duration} ago` };
  }
  return { tone: 'dim', text: `last update ${duration} ago` };
}

function formatAge(ageMs: number): string {
  const seconds = Math.max(0, Math.round(ageMs / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${seconds % 60}s`;
}

/** Requirement 91 — a range from the last ten updates, suppressed until five exist. */
export function estimateRange(remainingSteps: number, intervalsMs: number[], stepsPerUpdate: number): string | null {
  if (intervalsMs.length < 5 || stepsPerUpdate <= 0 || remainingSteps <= 0) return null;
  const recent = intervalsMs.slice(-10);
  const sorted = [...recent].sort((a, b) => a - b);
  const low = sorted[0] ?? 0;
  const high = sorted[sorted.length - 1] ?? 0;
  const updates = remainingSteps / stepsPerUpdate;
  return `est. ${formatAge(updates * low)}–${formatAge(updates * high)}`;
}
