/**
 * An optional third-party demo: Sophontic's 124M Geometric Reasoner.
 *
 * It answers True/False puzzles and nothing else, so it is kept apart from the BaseModel
 * shortlist and cannot be bound to an Agent. Nothing downloads until the operator accepts
 * the licence terms here.
 */

import { useEffect, useState } from 'react';

import { LoadError } from './EmptyState';
import { Icon } from './Icon';
import {
  askReasoner,
  downloadReasoner,
  fetchReasoner,
  removeReasoner,
  type ApiError,
} from '../lib/api';
import { downloadLabel, pairVerdict } from '../lib/reasoner';
import { useAction, useResource } from '../lib/useResource';

const ORIGINAL =
  'Every harbor seal is a swimmer. Every swimmer is quiet. Every harbor seal is gray. Milo is a harbor seal. True or false: Milo is quiet.';
const CHANGED = ORIGINAL.replace('Every swimmer is quiet.', 'Every swimmer is not quiet.');

export function ReasonerPanel() {
  const status = useResource(fetchReasoner, []);
  const [accepted, setAccepted] = useState(false);
  const [original, setOriginal] = useState(ORIGINAL);
  const [changed, setChanged] = useState(CHANGED);
  const [answers, setAnswers] = useState<[string, string] | null>(null);

  const state = status.data?.state;
  const reload = status.reload;
  useEffect(() => {
    if (state !== 'downloading') return undefined;
    const timer = window.setInterval(reload, 1000);
    return () => window.clearInterval(timer);
  }, [state, reload]);

  const download = useAction(async () => {
    await downloadReasoner();
    reload();
  });
  const remove = useAction(async () => {
    await removeReasoner();
    setAnswers(null);
    setAccepted(false);
    reload();
  });
  const ask = useAction(async () => {
    setAnswers(null);
    const first = await askReasoner(original);
    const second = await askReasoner(changed);
    setAnswers([first.answer, second.answer]);
  });

  const edit = (apply: (value: string) => void) => (value: string) => {
    setAnswers(null);
    apply(value);
  };
  const actionError = download.error ?? remove.error ?? ask.error;

  return (
    <section style={{ marginTop: 'var(--space-8)' }}>
      <h2 className="text-section" style={{ margin: '0 0 var(--space-3)' }}>
        Try the Geometric Reasoner
      </h2>
      <p className="text-body-sm" style={{ color: 'var(--fg-muted)', margin: '0 0 var(--space-3)', maxWidth: '80ch' }}>
        A 124M-parameter research model from Sophontic that answers True/False puzzles. Change
        one fact and see whether its answer follows. It is a separate demo: it cannot chat, use
        tools, or run an Agent.
      </p>

      {status.error ? (
        <LoadError what="the reasoner demo" error={status.error} onRetry={reload} />
      ) : !status.data ? (
        <p className="text-body-sm">Loading…</p>
      ) : state === 'downloading' ? (
        <div style={{ maxWidth: '360px' }}>
          <p className="text-body-sm counter" role="status" style={{ margin: '0 0 var(--space-1)' }}>
            {downloadLabel(status.data)}
          </p>
          <span
            className="progress-line"
            style={{
              ['--progress' as string]: `${Math.round((status.data.received_bytes / status.data.total_bytes) * 100)}%`,
            }}
          />
        </div>
      ) : state === 'ready' ? (
        <>
          <div className="reasoner-pair">
            <Puzzle label="Original puzzle" value={original} onChange={edit(setOriginal)} answer={answers?.[0]} />
            <Puzzle label="With one fact changed" value={changed} onChange={edit(setChanged)} answer={answers?.[1]} />
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" disabled={ask.pending} onClick={() => void ask.run()}>
              {ask.pending ? 'Answering…' : 'Answer both'}
            </button>
            <button type="button" className="btn" disabled={ask.pending || remove.pending} onClick={() => void remove.run()}>
              <Icon name="trash" />
              Remove download
            </button>
            {answers ? (
              <span className="text-body-sm" role="status">{pairVerdict(answers[0], answers[1])}</span>
            ) : null}
          </div>
          <p className="text-micro" style={{ color: 'var(--fg-dim)', marginTop: 'var(--space-2)' }}>
            End each puzzle with “True or false:” and a statement. It is most reliable with short
            “Every X is a Y” sentences, and it can be wrong when the wording changes.
          </p>
        </>
      ) : (
        <>
          {state === 'failed' ? (
            <p className="text-body-sm" style={{ color: 'var(--status-warn)' }}>
              The download failed. {status.data.error}
            </p>
          ) : null}
          <label className="text-body-sm" style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'baseline', maxWidth: '80ch' }}>
            <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
            <span>
              I accept{' '}
              <a href="https://github.com/SophonticAI/Geometric-Reasoner-124M/blob/main/LICENSE" target="_blank" rel="noreferrer">
                Sophontic’s licence
              </a>
              . It grants no patent rights, so get their permission before using the model
              commercially.
            </span>
          </label>
          <button
            type="button"
            className="btn"
            style={{ marginTop: 'var(--space-3)' }}
            disabled={!accepted || download.pending}
            onClick={() => void download.run()}
          >
            <Icon name="download" />
            {state === 'failed' ? 'Try again' : 'Download'} · {Math.round(status.data.total_bytes / 1e6)} MB
          </button>
        </>
      )}

      {actionError ? (
        <p className="text-body-sm" role="alert" style={{ color: 'var(--status-fault)' }}>
          {(actionError as ApiError).message}
        </p>
      ) : null}
    </section>
  );
}

function Puzzle({
  label,
  value,
  onChange,
  answer,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  answer: string | undefined;
}) {
  return (
    <div>
      <label className="text-body-sm">
        {label}
        <textarea className="input" rows={5} value={value} onChange={(event) => onChange(event.target.value)} />
      </label>
      <p className="text-body" style={{ margin: 'var(--space-1) 0 0' }}>
        Answer: <strong>{answer ?? '—'}</strong>
      </p>
    </div>
  );
}
