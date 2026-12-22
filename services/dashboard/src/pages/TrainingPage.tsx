/**
 * TrainingPage — design-dashboard.md Requirements 83-94, 97, 128, 137-137c.
 *
 * The list is the pipeline status board: each run carries the stage rail. A named run is
 * how the operator labels the model this training produces. The name is stored on the run
 * and shown on the Adapter. Agents still bind by `base_model_id` and adapter status, not
 * by that label.
 *
 * On the default CPU path the only local run is a smoke run of `qwen3-0.6b`. That run is
 * never promotable, and the rail says so from the first frame.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { PageHeader } from '../components/AppShell';
import { CopyToken } from '../components/CopyToken';
import { DetailDrawer, DrawerSection, Field } from '../components/DetailDrawer';
import { EmptyState, HintBar, LoadError, PrimaryAction } from '../components/EmptyState';
import { StageRail } from '../components/StageRail';
import {
  ApiError,
  createDataset,
  fetchAdapters,
  fetchBaseModels,
  fetchCapabilities,
  fetchCorpora,
  fetchDatasets,
  fetchTrainingRun,
  fetchTrainingRuns,
  splitDataset,
  startTrainingRun,
  uploadSuppliedJsonl,
  type BaseModelRow,
  type DatasetRow,
  type TrainingRunRow,
} from '../lib/api';
import {
  MODEL_NAME,
  previewJsonl,
  stalenessLabel,
  trainingStages,
} from '../lib/trainingView';
import { progressFraction, useForgeProgress } from '../lib/useForgeProgress';
import { useAction, useResource } from '../lib/useResource';
import { relativeTime } from '../lib/format';

export function TrainingPage() {
  const runs = useResource(fetchTrainingRuns, []);
  const adapters = useResource(fetchAdapters, []);
  const datasets = useResource(fetchDatasets, []);
  const models = useResource(fetchBaseModels, []);
  const corpora = useResource(fetchCorpora, []);
  const capabilities = useResource(fetchCapabilities, []);
  const progress = useForgeProgress();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [building, setBuilding] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const live = (runs.data ?? []).some((run) => run.status === 'queued' || run.status === 'running');

  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
      runs.reload();
      adapters.reload();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [live, runs.reload, adapters.reload]);

  const split = useAction(async (datasetId: string) => {
    await splitDataset(datasetId);
    datasets.reload();
  });

  if (runs.error) return <LoadError what="training runs" error={runs.error} onRetry={runs.reload} />;
  if (datasets.error) return <LoadError what="datasets" error={datasets.error} onRetry={datasets.reload} />;
  if (adapters.error) return <LoadError what="adapters" error={adapters.error} onRetry={adapters.reload} />;

  const runRows = runs.data ?? [];
  const datasetRows = datasets.data ?? [];
  const datasetById = new Map(datasetRows.map((row) => [row.dataset_id, row]));
  const adapterByRun = new Map((adapters.data ?? []).map((row) => [row.training_run_id, row]));

  return (
    <>
      <PageHeader
        title="Training"
        count={runRows.length}
        action={
          <span style={{ display: 'inline-flex', gap: 'var(--space-2)' }}>
            <PrimaryAction label="Build dataset" onClick={() => setBuilding(true)} />
            {datasetRows.length === 0 ? (
              <PrimaryAction
                label="Launch run"
                disabledReason="Build a dataset before launching a run."
              />
            ) : (
              <PrimaryAction label="Launch run" onClick={() => setLaunching(true)} />
            )}
          </span>
        }
      />

      <HintBar>
        A named run trains a LoRA Adapter on a shortlist BaseModel. On this CPU install the
        run is a smoke test of qwen3-0.6b and cannot be promoted. Ingest a Corpus first when
        you want the vector database; corpus distillation stays off until teacher is enabled.
      </HintBar>

      {runs.loading ? (
        <p className="text-body">Loading…</p>
      ) : runRows.length === 0 ? (
        <EmptyState
          headline="No training runs."
          why="Build a dataset from an uploaded JSONL file, then launch a named run. A Corpus becomes training data only when distillation is enabled in config/teacher.yaml."
          action={<PrimaryAction label="Build dataset" onClick={() => setBuilding(true)} />}
        />
      ) : (
        <table className="data-table pipeline-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Base model</th>
              <th>Pipeline</th>
              <th style={{ width: '140px' }}>Started</th>
            </tr>
          </thead>
          <tbody>
            {runRows.map((run) => {
              const dataset = datasetById.get(run.dataset_id);
              const adapter = adapterByRun.get(run.training_run_id);
              const job = progress.training[run.training_run_id];
              const stages = trainingStages({
                runStatus: run.status,
                runKind: run.run_kind,
                hasSplit: Boolean(dataset?.eval_split_path),
                adapterStatus: adapter?.status ?? null,
                evalCompleted: adapter?.eval_completed ?? null,
                evalPassed: adapter?.eval_passed ?? null,
                evalError: run.error,
                judgeErrors: 0,
              });
              return (
                <tr
                  key={run.training_run_id}
                  className={`row${selectedId === run.training_run_id ? ' row-selected' : ''}${run.status === 'running' ? ' is-live' : ''}`}
                  onClick={() => setSelectedId(run.training_run_id)}
                >
                  <td>
                    {run.name ? <CopyToken value={run.name} /> : <span style={{ color: 'var(--fg-dim)' }}>unnamed</span>}
                  </td>
                  <td>
                    <CopyToken value={run.base_model_id} />
                  </td>
                  <td>
                    <StageRail stages={stages} />
                    <RunProgress run={run} job={job} now={now} compact />
                  </td>
                  <td style={{ color: 'var(--fg-dim)' }}>{relativeTime(Date.parse(run.started_at))} ago</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h2 className="text-section" style={{ margin: 'var(--space-8) 0 var(--space-3)' }}>Datasets</h2>
      {datasetRows.length === 0 ? (
        <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
          No datasets yet. Upload a JSONL file of instruction and response pairs.
        </p>
      ) : (
        <table className="data-table dataset-table">
          <thead>
            <tr>
              <th>Dataset</th>
              <th>Samples</th>
              <th>Split</th>
              <th>Sources</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {datasetRows.map((dataset) => (
              <tr key={dataset.dataset_id} className="row">
                <td><CopyToken value={dataset.dataset_id} /></td>
                <td className="counter">{dataset.sample_count}</td>
                <td>{dataset.eval_split_path ? 'held out' : 'none'}</td>
                <td style={{ color: 'var(--fg-muted)' }}>{breakdownLabel(dataset)}</td>
                <td>
                  {dataset.eval_split_path ? null : (
                    <button type="button" className="btn btn-quiet" disabled={split.pending} onClick={() => void split.run(dataset.dataset_id)}>
                      Split
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {split.error ? (
        <p className="text-body-sm" style={{ color: 'var(--status-fault)' }}>{errorText(split.error)}</p>
      ) : null}

      {selectedId ? (
        <TrainingDrawer
          trainingRunId={selectedId}
          dataset={datasetById.get((runRows.find((run) => run.training_run_id === selectedId) ?? { dataset_id: '' }).dataset_id)}
          job={progress.training[selectedId]}
          now={now}
          onClose={() => setSelectedId(null)}
        />
      ) : null}

      {building ? (
        <BuildDatasetModal
          models={models.data ?? []}
          corpora={(corpora.data ?? []).map((row) => ({ corpus_id: row.corpus_id, name: row.name, chunk_count: row.chunk_count }))}
          teacherEnabled={capabilities.data?.teacher_enabled === true}
          capabilitiesKnown={capabilities.data !== undefined}
          onClose={() => setBuilding(false)}
          onBuilt={() => {
            setBuilding(false);
            datasets.reload();
          }}
        />
      ) : null}

      {launching ? (
        <LaunchModal
          datasets={datasetRows}
          models={(models.data ?? []).filter((model) => model.trainable)}
          smokeMode={capabilities.data?.local_backend_mode !== 'quality'}
          onClose={() => setLaunching(false)}
          onLaunched={(id) => {
            setLaunching(false);
            setSelectedId(id);
            runs.reload();
            adapters.reload();
          }}
        />
      ) : null}
    </>
  );
}

function RunProgress({
  run,
  job,
  now,
  compact = false,
}: {
  run: TrainingRunRow;
  job: ReturnType<typeof useForgeProgress>['training'][string] | undefined;
  now: number;
  compact?: boolean;
}) {
  const completed = job?.completed ?? run.progress_steps;
  const total = job?.total ?? run.total_steps;
  const fraction = progressFraction({
    status: run.status,
    completed,
    total: total > 0 ? total : null,
    detail: null,
    error: null,
    lastUpdate: job?.lastUpdate ?? Date.parse(run.started_at),
  });
  if (run.status !== 'queued' && run.status !== 'running') {
    if (!run.error) return null;
    if (compact) {
      return <div className="text-micro" style={{ color: 'var(--status-fault)' }}>failed</div>;
    }
    return (
      <div className="text-mono-body" style={{ color: 'var(--status-fault)', whiteSpace: 'pre-wrap' }}>
        {run.error}
      </div>
    );
  }
  const age = now - (job?.lastUpdate ?? Date.parse(run.started_at));
  const stale = stalenessLabel(age, null);
  return (
    <div style={{ marginTop: 'var(--space-2)' }}>
      {fraction === null ? (
        <span className="text-micro" style={{ color: 'var(--fg-dim)' }}>started {relativeTime(Date.parse(run.started_at))} ago</span>
      ) : (
        <>
          <span className="progress-line" style={{ ['--progress' as string]: `${Math.round(fraction * 100)}%` }} />
          <span className="text-micro counter">{Math.round(fraction * 100)}% · {completed}/{total}</span>
        </>
      )}
      <div className="text-micro" style={{ color: stale.tone === 'warn' ? 'var(--status-warn)' : stale.tone === 'fg' ? 'var(--fg)' : 'var(--fg-dim)' }}>
        {stale.text}
      </div>
      {job?.detail ? <div className="text-mono-body">{job.detail}</div> : null}
    </div>
  );
}

function TrainingDrawer({
  trainingRunId,
  dataset,
  job,
  now,
  onClose,
}: {
  trainingRunId: string;
  dataset: DatasetRow | undefined;
  job: ReturnType<typeof useForgeProgress>['training'][string] | undefined;
  now: number;
  onClose: () => void;
}) {
  const detail = useResource(() => fetchTrainingRun(trainingRunId), [trainingRunId]);
  const run = detail.data;
  const adapter = run?.adapters[0];
  const stages = run
    ? trainingStages({
        runStatus: run.status,
        runKind: run.run_kind,
        hasSplit: Boolean(dataset?.eval_split_path),
        adapterStatus: adapter?.status ?? null,
        evalCompleted: adapter ? adapter.status !== 'pending_eval' : null,
        evalPassed: adapter?.status === 'promoted' ? true : adapter?.status === 'rejected' ? false : null,
        evalError: adapter?.error ?? run.error,
        judgeErrors: 0,
      })
    : [];

  return (
    <DetailDrawer title={run?.name ?? 'Training run'} subtitle={run?.base_model_id} onClose={onClose}>
      {detail.error ? <LoadError what="this training run" error={detail.error} onRetry={detail.reload} /> : null}
      {run ? (
        <>
          <DrawerSection title="Pipeline">
            <StageRail stages={stages} />
            <RunProgress run={run} job={job} now={now} />
          </DrawerSection>
          <DrawerSection title="Run">
            <Field label="training_run_id"><CopyToken value={run.training_run_id} /></Field>
            <Field label="backend">{run.backend}</Field>
            <Field label="run_kind">{run.run_kind}</Field>
            <Field label="dataset_id"><CopyToken value={run.dataset_id} /></Field>
            <Field label="started">{new Date(run.started_at).toISOString()} · {relativeTime(Date.parse(run.started_at))} ago</Field>
            {run.run_kind === 'smoke' ? (
              <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
                This smoke run proves the pipeline executes. It is never promotable, and an Agent cannot bind it.
              </p>
            ) : null}
          </DrawerSection>
          <DrawerSection title="Dataset composition">
            {dataset ? (
              <p className="text-body-sm">{breakdownLabel(dataset)} · {dataset.sample_count} samples</p>
            ) : (
              <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>The dataset for this run is no longer listed.</p>
            )}
          </DrawerSection>
          {adapter ? (
            <DrawerSection title="Adapter">
              <Field label="adapter"><CopyToken value={adapter.adapter_id} /></Field>
              <Field label="status">{adapter.status}</Field>
              <p className="text-body-sm">
                <Link to="/models">Open Models</Link> to read the evaluation and promotion state.
              </p>
            </DrawerSection>
          ) : null}
        </>
      ) : (
        <p className="text-body">Loading…</p>
      )}
    </DetailDrawer>
  );
}

function BuildDatasetModal({
  models,
  corpora,
  teacherEnabled,
  capabilitiesKnown,
  onClose,
  onBuilt,
}: {
  models: BaseModelRow[];
  corpora: { corpus_id: string; name: string; chunk_count: number }[];
  teacherEnabled: boolean;
  capabilitiesKnown: boolean;
  onClose: () => void;
  onBuilt: () => void;
}) {
  const [source, setSource] = useState<'jsonl' | 'corpus'>('jsonl');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [corpusId, setCorpusId] = useState(corpora[0]?.corpus_id ?? '');
  const [baseModelId, setBaseModelId] = useState(models.find((model) => model.smoke_test)?.base_model_id ?? models[0]?.base_model_id ?? '');
  const preview = useMemo(() => previewJsonl(text), [text]);
  const nameOk = MODEL_NAME.test(name);

  const build = useAction(async () => {
    if (source === 'jsonl') {
      await uploadSuppliedJsonl(name, text);
      await createDataset({ supplied_file: name, base_model_id: baseModelId });
    } else {
      await createDataset({ corpus_id: corpusId, base_model_id: baseModelId });
    }
    onBuilt();
  });

  const corpusReason = !capabilitiesKnown
    ? 'Checking whether corpus distillation is enabled.'
    : !teacherEnabled
      ? 'Corpus-derived samples require distillation enabled in config/teacher.yaml, and it is disabled by default.'
      : undefined;

  return (
    <Modal label="Build dataset" onClose={onClose}>
        <h2 className="text-section" style={{ margin: '0 0 var(--space-4)' }}>Build dataset</h2>
        <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
          <button type="button" className={source === 'jsonl' ? 'tab tab-active' : 'tab'} onClick={() => setSource('jsonl')}>Upload JSONL</button>
          <button
            type="button"
            className={source === 'corpus' ? 'tab tab-active' : 'tab'}
            disabled={corpusReason !== undefined}
            onClick={() => setSource('corpus')}
          >
            From corpus
          </button>
        </div>
        {corpusReason ? (
          <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
            From corpus is unavailable. Corpus-derived samples require distillation enabled in{' '}
            <CopyToken value="config/teacher.yaml" />, and it is disabled by default.
          </p>
        ) : null}

        <label className="text-body-sm" htmlFor="dataset-base">Base model template</label>
        <select id="dataset-base" className="input" value={baseModelId} onChange={(event) => setBaseModelId(event.target.value)} style={{ width: '100%', marginBottom: 'var(--space-3)' }}>
          {models.filter((model) => model.trainable).map((model) => (
            <option key={model.base_model_id} value={model.base_model_id}>{model.base_model_id}</option>
          ))}
        </select>

        {source === 'jsonl' ? (
          <>
            <input className="input" value={name} placeholder="dataset-name" onChange={(event) => setName(event.target.value)} style={{ width: '100%', fontFamily: 'var(--font-mono)' }} />
            <p className="text-body-sm" style={{ color: nameOk || name === '' ? 'var(--fg-muted)' : 'var(--status-fault)' }}>
              Lowercase letters, digits, and hyphens. This name stores the upload.
            </p>
            <input
              className="input"
              type="file"
              accept=".jsonl,application/jsonl,text/plain"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                void file.text().then(setText);
                if (name === '') setName(file.name.replace(/\.jsonl$/i, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, ''));
              }}
            />
            <p className="text-body-sm">{preview.lineCount} records</p>
            {preview.firstRecord ? <pre className="text-mono-body" style={{ whiteSpace: 'pre-wrap' }}>{preview.firstRecord}</pre> : null}
            {preview.problems.length > 0 && text !== '' ? (
              <ul style={{ color: 'var(--status-fault)', paddingLeft: '1.2em' }}>
                {preview.problems.map((problem) => (
                  <li key={`${problem.line}-${problem.message}`} className="text-mono-body">line {problem.line}: {problem.message}</li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <select className="input" value={corpusId} onChange={(event) => setCorpusId(event.target.value)} style={{ width: '100%' }}>
            {corpora.map((corpus) => (
              <option key={corpus.corpus_id} value={corpus.corpus_id}>
                {corpus.name} · {corpus.chunk_count} chunks
              </option>
            ))}
          </select>
        )}

        {build.error ? <p className="text-body-sm" style={{ color: 'var(--status-fault)' }}>{errorText(build.error)}</p> : null}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)', marginTop: 'var(--space-6)' }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={
              build.pending
              || baseModelId === ''
              || (source === 'jsonl' && (!nameOk || preview.problems.length > 0 || preview.lineCount === 0))
              || (source === 'corpus' && (corpusReason !== undefined || corpusId === ''))
            }
            onClick={() => void build.run()}
          >
            Build
          </button>
        </div>
    </Modal>
  );
}

function LaunchModal({
  datasets,
  models,
  smokeMode,
  onClose,
  onLaunched,
}: {
  datasets: DatasetRow[];
  models: BaseModelRow[];
  smokeMode: boolean;
  onClose: () => void;
  onLaunched: (trainingRunId: string) => void;
}) {
  const smokeModel = models.find((model) => model.smoke_test)?.base_model_id ?? '';
  const [name, setName] = useState('');
  const [datasetId, setDatasetId] = useState(datasets[0]?.dataset_id ?? '');
  const [baseModelId, setBaseModelId] = useState(smokeMode ? smokeModel : (models[0]?.base_model_id ?? ''));
  const nameOk = MODEL_NAME.test(name);
  const dataset = datasets.find((row) => row.dataset_id === datasetId);
  const needsSplit = !smokeMode && !dataset?.eval_split_path;

  const launch = useAction(async () => {
    const result = await startTrainingRun({
      name,
      backend: 'local',
      base_model_id: baseModelId,
      dataset_id: datasetId,
    });
    onLaunched(result.training_run_id);
  });

  return (
    <Modal label="Launch run" onClose={onClose}>
        <h2 className="text-section" style={{ margin: '0 0 var(--space-4)' }}>Launch run</h2>
        <input className="input" autoFocus value={name} placeholder="model-name" onChange={(event) => setName(event.target.value)} style={{ width: '100%', fontFamily: 'var(--font-mono)' }} />
        <p className="text-body-sm" style={{ color: nameOk || name === '' ? 'var(--fg-muted)' : 'var(--status-fault)' }}>
          This name labels the run and the Adapter. An Agent still binds by base model and adapter, not by this name.
        </p>
        <select className="input" value={datasetId} onChange={(event) => setDatasetId(event.target.value)} style={{ width: '100%', marginTop: 'var(--space-2)' }}>
          {datasets.map((row) => (
            <option key={row.dataset_id} value={row.dataset_id}>
              {row.sample_count} samples · {row.eval_split_path ? 'split' : 'no split'} · {row.dataset_id.slice(0, 8)}
            </option>
          ))}
        </select>
        <select className="input" value={baseModelId} onChange={(event) => setBaseModelId(event.target.value)} style={{ width: '100%', marginTop: 'var(--space-2)' }}>
          {models.map((model) => {
            const blocked = smokeMode && !model.smoke_test;
            return (
              <option key={model.base_model_id} value={model.base_model_id} disabled={blocked}>
                {model.base_model_id}{blocked ? ' · needs a GPU' : ''}
              </option>
            );
          })}
        </select>
        {smokeMode ? (
          <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
            Local training is in smoke mode. The run uses qwen3-0.6b for 20 steps and cannot be promoted.
          </p>
        ) : null}
        {needsSplit ? (
          <p className="text-body-sm" style={{ color: 'var(--status-warn)' }}>
            This run can produce a promotable Adapter, so the dataset needs a held-out split first.
          </p>
        ) : null}
        {launch.error ? <p className="text-body-sm" style={{ color: 'var(--status-fault)' }}>{errorText(launch.error)}</p> : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)', marginTop: 'var(--space-6)' }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={!nameOk || !datasetId || !baseModelId || needsSplit || launch.pending} onClick={() => void launch.run()}>
            Launch
          </button>
        </div>
    </Modal>
  );
}

function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay-scrim" style={{ display: 'grid', placeItems: 'center', zIndex: 60 }}>
      <div role="dialog" aria-modal="true" aria-label={label} className="panel" style={{ width: label === 'Build dataset' ? '560px' : '520px', maxWidth: 'calc(100vw - 32px)', borderRadius: 'var(--radius-overlay)', padding: 'var(--space-6)' }}>
        {children}
      </div>
    </div>
  );
}

function breakdownLabel(dataset: DatasetRow): string {
  const breakdown = dataset.source_breakdown ?? {};
  const parts = ['supplied', 'distilled', 'trajectory']
    .map((key) => `${key} ${String(breakdown[key] ?? 0)}`)
    .join(' · ');
  const corpus = typeof breakdown.corpus_name === 'string' ? breakdown.corpus_name : null;
  return corpus ? `${parts} · ${corpus}` : parts;
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}
