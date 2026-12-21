/**
 * Cast a board-scale model from a Corpus and download the PCBWay carrier package.
 *
 * Mounted on the Models page. The design spec enumerates the dashboard surfaces and does
 * not add a navigation destination, so this panel lives on the page that already owns
 * models.
 */

import { useState } from 'react';

import { CastView, type CastSchematic } from './CastView';
import { Icon } from './Icon';
import { castPackagePath, type CastViewName } from '../lib/castView';
import { ApiError, fetchCorpora } from '../lib/api';
import { useAction, useResource } from '../lib/useResource';

interface CastRecord {
  cast_id: string;
  name: string;
  limitation: string;
  source: { kind: string; name: string; corpus_name?: string; base_model_id?: string };
  model: {
    final_loss: number;
    parameter_count: number;
    rom_bits: number;
    hardened_sample: string;
    steps: number;
  };
  schematic: CastSchematic;
  weight_preview: number[];
}

async function postCast(corpusName: string): Promise<CastRecord> {
  const response = await fetch('/forge/casts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ corpus_name: corpusName, steps: 1200 }),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      body && typeof body === 'object' && 'detail' in body ? String((body as { detail: unknown }).detail) : response.statusText;
    throw new ApiError(response.status, body, detail);
  }
  return body as CastRecord;
}

export function CastPanel() {
  const corpora = useResource(fetchCorpora, []);
  const [corpusName, setCorpusName] = useState('');
  const [view, setView] = useState<CastViewName>('board');
  const [cast, setCast] = useState<CastRecord | null>(null);

  const run = useAction(async (name: string) => {
    const next = await postCast(name);
    setCast(next);
  });

  const rows = corpora.data ?? [];
  const selected = corpusName || rows.find((row) => row.chunk_count > 0)?.name || '';

  return (
    <section style={{ marginTop: 'var(--space-8)' }}>
      <h2 className="text-section" style={{ margin: '0 0 var(--space-3)' }}>
        Cast to a carrier board
      </h2>
      <p className="text-body-sm" style={{ color: 'var(--fg-muted)', margin: '0 0 var(--space-3)' }}>
        A BaseModel and its LoRA Adapter are too large to hardwire. Casting trains a compact
        character model from the Corpus text, freezes those weights to int4, and builds the
        PCBWay package for the carrier board. PCBWay fabricates the board. It does not
        fabricate a custom ASIC. Review the Gerbers in the PCBWay viewer before ordering.
      </p>

      {corpora.error ? (
        <p className="text-body-sm" style={{ color: 'var(--status-warn)' }}>
          Corpora could not be loaded: {corpora.error.message}
        </p>
      ) : corpora.loading ? (
        <p className="text-body-sm">Loading corpora…</p>
      ) : rows.length === 0 ? (
        <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
          No Corpus exists yet. Ingest domain text on the Corpora page, then cast it here.
        </p>
      ) : (
        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="text-body-sm" htmlFor="cast-corpus">
            Corpus
          </label>
          <select
            id="cast-corpus"
            className="input"
            value={selected}
            onChange={(event) => setCorpusName(event.target.value)}
          >
            {rows.map((row) => (
              <option key={row.corpus_id} value={row.name}>
                {row.name} · {row.chunk_count} chunks
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-primary"
            disabled={run.pending || selected.length === 0}
            onClick={() => {
              setCorpusName(selected);
              void run.run(selected);
            }}
          >
            <Icon name="board" />
            {run.pending ? 'Casting…' : 'Cast board'}
          </button>
        </div>
      )}

      {run.error ? (
        <p className="text-body-sm" style={{ color: 'var(--status-warn)', marginTop: 'var(--space-3)' }}>
          {run.error instanceof Error ? run.error.message : 'The cast failed.'}
        </p>
      ) : null}

      {cast ? (
        <div style={{ marginTop: 'var(--space-4)' }}>
          <p className="text-body-sm" style={{ margin: '0 0 var(--space-2)' }}>
            <span className="counter">{cast.name}</span>
            {' · '}
            loss {cast.model.final_loss.toFixed(3)}
            {' · '}
            {cast.model.parameter_count.toLocaleString()} int4 weights
            {' · '}
            {cast.model.rom_bits.toLocaleString()} ROM bits
          </p>
          <p className="text-body-sm" style={{ color: 'var(--fg-muted)' }}>
            {cast.limitation}
          </p>
          <pre
            className="text-body-sm"
            style={{
              whiteSpace: 'pre-wrap',
              background: 'var(--surface-2)',
              padding: 'var(--space-3)',
              border: '1px solid var(--line)',
            }}
          >
            {cast.model.hardened_sample}
          </pre>
          <div style={{ display: 'flex', gap: 'var(--space-2)', margin: 'var(--space-3) 0', flexWrap: 'wrap' }}>
            {(['board', 'die', 'schematic'] as const).map((name) => (
              <button
                key={name}
                type="button"
                className={view === name ? 'btn btn-primary' : 'btn'}
                onClick={() => setView(name)}
              >
                <Icon name={name} />
                {name}
              </button>
            ))}
            <a className="btn" href={castPackagePath(cast.cast_id)} download={`${cast.name}-pcbway.zip`}>
              <Icon name="download" />
              Download PCBWay zip
            </a>
          </div>
          <CastView view={view} schematic={cast.schematic} weights={cast.weight_preview} />
          {view === 'schematic' ? (
            <p className="text-body-sm" style={{ color: 'var(--fg-muted)', marginTop: 'var(--space-2)' }}>
              {cast.schematic.parts.map((part) => `${part.ref} ${part.label}`).join(' · ')}
              {' · '}
              {cast.schematic.nets.map((net) => net.name).join(', ')}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
