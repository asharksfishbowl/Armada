/**
 * ModelsPage — design-dashboard.md Requirements 129, 29, 30, 97; build-plan Requirements
 * 10-14.
 *
 * Two stacked tables (Requirement 129): the BaseModel shortlist, then the Adapter list.
 * The adapter drawer renders candidate-versus-baseline score bars (Requirement 130).
 *
 * REQUIREMENT 129'S FIVE COLUMNS ALL RENDER, and two of them are the reason this phase
 * touched forge. `base_model_id`, `context_window`, and base binding status come from
 * `GET /models/bindings`, which reads the `model_bindings` table. `quantization` and
 * `smoke_test` are properties of `config/base-models.yaml` that are NEVER written to that
 * table — so no join could recover them, and the choice was to add a read-only
 * `GET /models/base` or to render two columns as permanently unavailable. The endpoint was
 * the smaller lie.
 *
 * MATERIALIZATION USES THE INLINE-ROW TREATMENT (build-plan Requirement 10), not the
 * training stage rail: it is single-stage, and a one-segment rail is dead chrome. The
 * `Download · {n} GB` cell becomes a 2px progress line in place, then the achromatic
 * `local` flag chip (Requirement 11).
 *
 * A FAILED MATERIALIZATION RENDERS AMBER, NOT RED (build-plan Requirement 13). A failed
 * pull is a recoverable environment condition, not a system fault, and --status-fault stays
 * reserved. The cell reverts to `Download` with `retry · last attempt failed`.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';

import { CastPanel } from '../components/CastPanel';
import { RackPanel } from '../components/RackPanel';
import { ReasonerPanel } from '../components/ReasonerPanel';
import { Icon } from '../components/Icon';
import { Tip } from '../components/Tip';
import { MODEL_COLUMN_TIPS } from '../lib/knowledge';
import { PageHeader } from '../components/AppShell';
import { CopyToken } from '../components/CopyToken';
import { DetailDrawer, DrawerSection, Field } from '../components/DetailDrawer';
import { EmptyState, LoadError } from '../components/EmptyState';
import { FlagChip, StatusChip } from '../components/StatusChip';
import { ADAPTER_STATUS, BINDING_STATUS, type AdapterState, type BindingState } from '../lib/status';
import {
  fetchAdapter,
  fetchAdapters,
  fetchBaseModels,
  fetchBindings,
  materializeBinding,
  promoteAdapter,
  type BindingRow,
} from '../lib/api';
import { scorePairs } from '../lib/trainingView';
import { useAction, useResource } from '../lib/useResource';
import { isJobRunning, progressFraction, useForgeProgress } from '../lib/useForgeProgress';
import { relativeTime } from '../lib/format';

export function ModelsPage() {
  const shortlist = useResource(fetchBaseModels, []);
  const bindings = useResource(fetchBindings, []);
  const adapters = useResource(fetchAdapters, []);
  const progress = useForgeProgress();
  const [selectedAdapter, setSelectedAdapter] = useState<string | null>(null);

  const materialize = useAction(async (tag: string) => {
    await materializeBinding(tag);
    bindings.reload();
  });

  if (shortlist.error) {
    return <LoadError what="the BaseModel shortlist" error={shortlist.error} onRetry={shortlist.reload} />;
  }
  if (bindings.error) {
    return <LoadError what="model bindings" error={bindings.error} onRetry={bindings.reload} />;
  }
  if (adapters.error) {
    return <LoadError what="adapters" error={adapters.error} onRetry={adapters.reload} />;
  }

  const rows = shortlist.data ?? [];
  const bindingByTag = new Map((bindings.data ?? []).map((binding) => [binding.tag, binding]));

  return (
    <>
      <PageHeader title="Models" count={rows.length} />

      {shortlist.loading ? (
        <p className="text-body">Loading…</p>
      ) : rows.length === 0 ? (
        // Requirement 97 says Models is NEVER empty — R4a registers one base binding per
        // shortlist entry at startup. Reaching this state means the shortlist itself is
        // empty, which forge's own startup validation rejects, so it is reported as the
        // anomaly it is rather than as a normal empty page.
        <EmptyState
          headline="The BaseModel shortlist is empty."
          why="config/base-models.yaml requires at least one entry and armada-forge refuses to start without one, so an empty shortlist here means the dashboard is talking to a forge that did not load its config."
        />
      ) : (
        <>
          <h2 className="text-section" style={{ margin: '0 0 var(--space-3)' }}>
            BaseModel shortlist
          </h2>
          <table className="data-table">
            <thead>
              <tr>
                <th><Tip text={MODEL_COLUMN_TIPS.base_model_id ?? ''}>base_model_id</Tip></th>
                <th style={{ width: '130px' }}><Tip text={MODEL_COLUMN_TIPS['Context window'] ?? ''}>Context window</Tip></th>
                <th style={{ width: '120px' }}><Tip text={MODEL_COLUMN_TIPS.Quantization ?? ''}>Quantization</Tip></th>
                <th style={{ width: '110px' }}><Tip text={MODEL_COLUMN_TIPS['Smoke test'] ?? ''}>Smoke test</Tip></th>
                <th style={{ width: '150px' }}><Tip text={MODEL_COLUMN_TIPS['Binding status'] ?? ''}>Binding status</Tip></th>
                <th style={{ width: '240px' }}><Tip text={MODEL_COLUMN_TIPS.Weights ?? ''}>Weights</Tip></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((model) => {
                const binding = bindingByTag.get(model.base_tag);
                const job = progress.materialization[model.base_tag];
                return (
                  <tr
                    key={model.base_model_id}
                    className="row"
                    // Requirement 29 — a `missing` binding carries a 2px fault row edge.
                    style={
                      binding?.status === 'missing'
                        ? { boxShadow: 'inset 2px 0 0 var(--status-fault)' }
                        : undefined
                    }
                  >
                    <td>
                      <CopyToken value={model.base_model_id} />
                    </td>
                    <td className="counter">{model.context_window.toLocaleString()}</td>
                    <td>
                      <FlagChip>{model.quantization}</FlagChip>
                    </td>
                    <td>
                      {model.smoke_test ? (
                        <FlagChip>smoke</FlagChip>
                      ) : (
                        <span style={{ color: 'var(--fg-dim)' }}>—</span>
                      )}
                    </td>
                    <td>
                      {binding ? (
                        <span
                          style={
                            // Requirement 29 — a `retired` binding's tag renders struck
                            // through. Applied to the chip's row cell so the tag below
                            // carries it too.
                            binding.status === 'retired' ? { textDecoration: 'line-through' } : undefined
                          }
                        >
                          <StatusChip status={BINDING_STATUS[(binding.status as BindingState) ?? 'promoted']} />
                        </span>
                      ) : (
                        <span style={{ color: 'var(--fg-dim)' }}>not registered</span>
                      )}
                    </td>
                    <td>
                      <WeightsCell
                        binding={binding}
                        tag={model.base_tag}
                        minDiskGb={model.min_disk_gb}
                        job={job}
                        onMaterialize={() => void materialize.run(model.base_tag)}
                        pending={materialize.pending}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {(bindings.data ?? []).some((binding) => binding.status === 'missing') ? (
            <p className="text-body-sm" style={{ color: 'var(--status-fault)', marginTop: 'var(--space-3)' }}>
              A binding is recorded as promoted while armada-models does not serve it. This is the
              only status in the platform that is never an expected state, and it is the only one
              that raises a badge on the navigation rail.
            </p>
          ) : null}

          <h2 className="text-section" style={{ margin: 'var(--space-8) 0 var(--space-3)' }}>
            Adapters
          </h2>
          {(adapters.data ?? []).length === 0 ? (
            <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
              No adapters. Adapters come from training runs, and a local smoke run is never
              promotable. <Link to="/training">Open Training</Link> to build a dataset and launch a named run.
            </p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>base_model_id</th>
                  <th>Corpus</th>
                  <th style={{ width: '80px' }}>Version</th>
                  <th style={{ width: '140px' }}>Status</th>
                  <th style={{ width: '100px' }}>Run</th>
                </tr>
              </thead>
              <tbody>
                {(adapters.data ?? []).map((adapter) => (
                  <tr
                    key={adapter.adapter_id}
                    className={`row${selectedAdapter === adapter.adapter_id ? ' row-selected' : ''}`}
                    onClick={() => setSelectedAdapter(adapter.adapter_id)}
                  >
                    <td>{adapter.name ? <CopyToken value={adapter.name} /> : <span style={{ color: 'var(--fg-dim)' }}>unnamed</span>}</td>
                    <td><CopyToken value={adapter.base_model_id} /></td>
                    <td><CopyToken value={adapter.corpus_name} /></td>
                    <td className="counter">{adapter.version}</td>
                    <td><StatusChip status={ADAPTER_STATUS[adapter.status as AdapterState] ?? ADAPTER_STATUS.pending_eval} /></td>
                    <td>{adapter.run_kind}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {selectedAdapter ? (
            <AdapterDrawer
              adapterId={selectedAdapter}
              onClose={() => setSelectedAdapter(null)}
              onChanged={() => {
                adapters.reload();
                bindings.reload();
              }}
            />
          ) : null}

          <CastPanel />
          <RackPanel models={rows} />
          <ReasonerPanel />
        </>
      )}
    </>
  );
}

function AdapterDrawer({
  adapterId,
  onClose,
  onChanged,
}: {
  adapterId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const detail = useResource(() => fetchAdapter(adapterId), [adapterId]);
  const promote = useAction(async () => {
    await promoteAdapter(adapterId);
    detail.reload();
    onChanged();
  });
  const adapter = detail.data;
  const pairs = scorePairs(adapter?.evaluation?.candidate_scores, adapter?.evaluation?.baseline_scores);
  const canRetry =
    adapter?.status === 'pending_eval'
    && adapter.evaluation?.completed === true
    && adapter.evaluation.passed === true
    && adapter.run_kind !== 'smoke';

  return (
    <DetailDrawer
      title={adapter?.name ?? 'Adapter'}
      subtitle={adapter ? `${adapter.base_model_id} · v${adapter.version}` : undefined}
      onClose={onClose}
      safeActions={
        canRetry ? (
          <button type="button" className="btn" disabled={promote.pending} onClick={() => void promote.run()}>
            Retry promotion
          </button>
        ) : null
      }
    >
      {detail.error ? <LoadError what="this adapter" error={detail.error} onRetry={detail.reload} /> : null}
      {adapter ? (
        <>
          <DrawerSection title="Adapter">
            <Field label="adapter_id"><CopyToken value={adapter.adapter_id} /></Field>
            <Field label="status">{adapter.status}</Field>
            <Field label="corpus">{adapter.corpus_name}</Field>
            <Field label="run kind">{adapter.run_kind}</Field>
            {adapter.error ? <p className="text-mono-body" style={{ color: 'var(--status-fault)' }}>{adapter.error}</p> : null}
          </DrawerSection>
          <DrawerSection title="Evaluation">
            {adapter.evaluation_skipped_reason ? (
              <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>{adapter.evaluation_skipped_reason}</p>
            ) : pairs.length === 0 ? (
              <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
                {adapter.evaluation?.completed === false
                  ? `The gate did not complete. ${adapter.evaluation.error ?? ''} ${adapter.evaluation.judge_errors} judge errors.`
                  : 'No scored comparison is recorded for this adapter yet.'}
              </p>
            ) : (
              pairs.map((pair) => {
                const scale = Math.max(pair.candidate, pair.baseline, 0.0001);
                return (
                  <div key={pair.metric} className="score-pair">
                    <span className="text-micro">{pair.metric}</span>
                    <span>
                      <span className="score-bar"><span style={{ width: `${Math.round((pair.baseline / scale) * 100)}%` }} /></span>
                      <span className="score-bar" style={{ marginTop: 2 }}><span style={{ width: `${Math.round((pair.candidate / scale) * 100)}%` }} /></span>
                    </span>
                    <span className="text-micro counter">
                      {pair.delta >= 0 ? '+' : ''}{pair.delta.toFixed(3)}
                    </span>
                  </div>
                );
              })
            )}
            {pairs.some((pair) => pair.metric === 'fact_change_rate') ? (
              <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
                fact_change_rate is how often the answer changed correctly when the deciding fact
                changed. fact_hold_rate is how often it stayed correct when an unrelated fact
                changed. Both use generated records, not this Corpus.
              </p>
            ) : null}
            {(adapter.limitations ?? []).map((limitation) => (
              <p key={limitation.id} className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>{limitation.detail}</p>
            ))}
          </DrawerSection>
        </>
      ) : (
        <p className="text-body">Loading…</p>
      )}
    </DetailDrawer>
  );
}

function WeightsCell({
  binding,
  tag,
  minDiskGb,
  job,
  onMaterialize,
  pending,
}: {
  binding: BindingRow | undefined;
  tag: string;
  minDiskGb: number;
  job: ReturnType<typeof useForgeProgress>['materialization'][string] | undefined;
  onMaterialize: () => void;
  pending: boolean;
}) {
  const running = isJobRunning(job) || binding?.materialization_status === 'materializing';
  const fraction = progressFraction(job);

  if (binding?.materialized && !running) {
    // Requirement 11 — on completion the cell becomes the achromatic `local` flag chip and
    // all motion stops. Achromatic because "the weights are here" is not a status.
    return <FlagChip>local</FlagChip>;
  }

  if (running) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
        <span className="text-micro counter" style={{ color: 'var(--fg-muted)' }}>
          {fraction === null
            ? 'downloading'
            : `downloading · ${(((job?.completed ?? 0) / 1024 ** 3)).toFixed(1)} / ${(((job?.total ?? 0) / 1024 ** 3)).toFixed(1)} GB`}
        </span>
        {fraction === null ? null : (
          <span className="progress-line" style={{ ['--progress' as string]: `${Math.round(fraction * 100)}%` }} />
        )}
        {/* build-plan Requirement 12 — the staleness timestamp matters MORE here than for
            training, because the forge channel is lossy: a stalled download and a dropped
            message are indistinguishable without it. */}
        <span className="text-micro" style={{ color: 'var(--fg-dim)' }}>
          last update {relativeTime(job?.lastUpdate)} ago
        </span>
      </div>
    );
  }

  const failed =
    binding?.materialization_status === 'failed' || job?.status === 'failed' || binding?.materialization_error;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
      <button type="button" className="btn btn-quiet" onClick={onMaterialize} disabled={pending} title={tag}>
        <Icon name="download" />
        Download · ~{minDiskGb} GB
      </button>
      {failed ? (
        // build-plan Requirement 13 — AMBER, not red. A failed pull is a recoverable
        // environment condition; --status-fault stays reserved for a system fault.
        <span className="text-micro" style={{ color: 'var(--status-warn)' }}>
          retry · last attempt failed
        </span>
      ) : null}
    </div>
  );
}
