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
import { Tip } from './Tip';
import { CAST_TIPS } from '../lib/knowledge';
import { castPackagePath, estimateCastCost, fpgaSpecLine, type CastViewName, type CostLine } from '../lib/castView';
import { ApiError, fetchCorpora } from '../lib/api';
import { useAction, useResource } from '../lib/useResource';

interface BoardChoice {
  board_type: string;
  name: string;
  summary: string;
}

interface CastRecord {
  cast_id: string;
  name: string;
  board_type: string;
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
  bom?: {
    designators: string;
    quantity: number;
    manufacturer: string;
    mpn: string;
    description: string;
    package: string;
    kind: string;
    notes?: string;
  }[];
  weight_preview: number[];
  board: {
    board_type?: string;
    name?: string;
    form_factor?: string;
    connector?: string;
    width_mm: number;
    height_mm: number;
    layers: number;
    material: string;
    thickness_mm: number;
    copper_oz: number;
    finish_note: string;
  };
  performance: {
    context: number;
    embed: number;
    hidden: number;
    vocab: number;
    steps: number;
    final_loss: number;
    parameter_count: number;
    rom_bits: number;
    rom_bytes: number;
    weight_bits: number;
    flash_bits: number;
    flash_bytes: number;
    flash_used_percent: number;
    fpga_logic_cells: number;
    fpga_ebr_kbits: number;
    fpga_spram_kbits: number;
    note: string;
  };
  cost_defaults: {
    currency: string;
    note: string;
    fab_setup_usd: number;
    fab_per_board_usd: number;
    assembly_per_board_usd: number;
    lines: { id: string; label: string; quantity: number; unit_usd: number }[];
  };
}

const FALLBACK_BOARDS: BoardChoice[] = [
  {
    board_type: 'usb-carrier',
    name: 'USB carrier',
    summary: '100 × 70 mm USB-C carrier. The iCE40UP5K runs the cast model. This board has no PCIe edge.',
  },
  {
    board_type: 'pcie-card',
    name: 'PCIe card',
    summary:
      'Low-profile PCIe x1 card. The XC7A35T is the PCIe endpoint. The package does not include a PCIe bitstream.',
  },
];

async function fetchBoards(): Promise<BoardChoice[]> {
  const response = await fetch('/forge/casts/boards');
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(body)) {
    throw new ApiError(response.status, body, 'Board types could not be loaded.');
  }
  return body as BoardChoice[];
}

async function postCast(corpusName: string, boardType: string): Promise<CastRecord> {
  const response = await fetch('/forge/casts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ corpus_name: corpusName, steps: 1200, board_type: boardType }),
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
  const boardList = useResource(fetchBoards, []);
  const [corpusName, setCorpusName] = useState('');
  const [boardType, setBoardType] = useState('usb-carrier');
  const [view, setView] = useState<CastViewName>('board');
  const [cast, setCast] = useState<CastRecord | null>(null);
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [boards, setBoards] = useState(5);
  const [assembly, setAssembly] = useState(true);
  const [fabSetup, setFabSetup] = useState(5);
  const [fabEach, setFabEach] = useState(2.4);
  const [assemblyEach, setAssemblyEach] = useState(8);
  const [lines, setLines] = useState<CostLine[]>([]);

  const run = useAction(async (name: string) => {
    const next = await postCast(name, boardType);
    setCast(next);
    setSelectedRef('U1');
    setFabSetup(next.cost_defaults.fab_setup_usd);
    setFabEach(next.cost_defaults.fab_per_board_usd);
    setAssemblyEach(next.cost_defaults.assembly_per_board_usd);
    setLines(
      next.cost_defaults.lines.map((line) => ({
        id: line.id,
        label: line.label,
        quantity: line.quantity,
        unitUsd: line.unit_usd,
      })),
    );
  });

  const rows = corpora.data ?? [];
  const boardsAvailable = boardList.data && boardList.data.length > 0 ? boardList.data : FALLBACK_BOARDS;
  const selectedBoard = boardsAvailable.find((board) => board.board_type === boardType) ?? boardsAvailable[0];
  const selected = corpusName || rows.find((row) => row.chunk_count > 0)?.name || '';

  return (
    <section data-tour="cast-panel" style={{ marginTop: 'var(--space-8)' }}>
      <h2 className="text-section" style={{ margin: '0 0 var(--space-3)' }}>
        Cast to a board
      </h2>
      <p className="text-body-sm" style={{ color: 'var(--fg-muted)', margin: '0 0 var(--space-3)' }}>
        A BaseModel and its LoRA Adapter are too large to hardwire. Casting trains a compact
        character model from the Corpus text, freezes those weights to int4, and builds the
        PCBWay package for the board you choose. The USB carrier is the default. The PCIe
        card is a separate board: the USB FPGA has no PCIe link, and the PCIe package does
        not include a PCIe bitstream. PCBWay fabricates the board. It does not fabricate a
        custom ASIC. Neither board holds the conversational BaseModel. Review the Gerbers
        in the PCBWay viewer before ordering.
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
          <Tip text={CAST_TIPS.corpus}>
            <label className="text-body-sm" htmlFor="cast-corpus">
              Corpus
            </label>
          </Tip>
          <select
            id="cast-corpus"
            className="input"
            value={selected}
            onChange={(event) => setCorpusName(event.target.value)}
          >
            {rows.map((row) => (
              <option key={row.corpus_id} value={row.name}>
                {row.name} · {row.chunk_count} {row.chunk_count === 1 ? 'chunk' : 'chunks'}
              </option>
            ))}
          </select>
          <Tip text={CAST_TIPS.boardType}>
            <label className="text-body-sm" htmlFor="cast-board">
              Board
            </label>
          </Tip>
          <select
            id="cast-board"
            className="input"
            value={selectedBoard?.board_type ?? 'usb-carrier'}
            onChange={(event) => setBoardType(event.target.value)}
          >
            {boardsAvailable.map((board) => (
              <option key={board.board_type} value={board.board_type}>
                {board.name}
              </option>
            ))}
          </select>
          <Tip text={CAST_TIPS.cast}>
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
          </Tip>
        </div>
      )}

      {selectedBoard && rows.length > 0 ? (
        <p className="text-micro" style={{ color: 'var(--fg-muted)', margin: 'var(--space-2) 0 0' }}>
          {selectedBoard.summary}
        </p>
      ) : null}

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
            {cast.board.name ?? cast.board_type}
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
              <Tip key={name} text={CAST_TIPS[name]}>
                <button
                  type="button"
                  className={view === name ? 'btn btn-primary' : 'btn'}
                  onClick={() => setView(name)}
                >
                  <Icon name={name} />
                  {name}
                </button>
              </Tip>
            ))}
            <Tip text={CAST_TIPS.download}>
              <a className="btn" href={castPackagePath(cast.cast_id)} download={`${cast.name}-pcbway.zip`}>
                <Icon name="download" />
                Download PCBWay zip
              </a>
            </Tip>
          </div>
          <div className="cast-stage">
            <CastView
              view={view}
              schematic={cast.schematic}
              weights={cast.weight_preview}
              selectedRef={selectedRef}
              onSelect={setSelectedRef}
            />
            <aside className="cast-legend" aria-label="Chip legend">
              <Tip text={CAST_TIPS.legend}>
                <h3 className="text-body-sm" style={{ margin: '0 0 var(--space-2)' }}>
                  Legend
                </h3>
              </Tip>
              <p className="text-micro" style={{ color: 'var(--fg-muted)', margin: '0 0 var(--space-2)' }}>
                Select a part on the board or in this list to highlight it.
              </p>
              {selectedRef ? <PartDetail part={cast.schematic.parts.find((part) => part.ref === selectedRef)} /> : null}
              <ul className="cast-legend-list">
                {cast.schematic.parts.map((part) => (
                  <li key={part.ref}>
                    <button
                      type="button"
                      className={selectedRef === part.ref ? 'cast-legend-item cast-legend-item-active' : 'cast-legend-item'}
                      onClick={() => {
                        setSelectedRef(part.ref);
                        if (view === 'die') setView('board');
                      }}
                    >
                      <span className={part.ref === 'U1' ? 'cast-swatch cast-swatch-chip' : 'cast-swatch'} style={{ background: legendSwatch(part.ref) }} />
                      <span>
                        <strong>{part.ref}</strong> {part.label}
                        <span className="cast-legend-role">{part.role ?? 'Part'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </aside>
          </div>

          <div className="cast-specs">
            <section>
              <h3 className="text-body-sm">Board specs</h3>
              <dl className="cast-spec-list">
                <div><dt>Board</dt><dd>{cast.board.name ?? 'USB carrier'}</dd></div>
                <div><dt>Form</dt><dd>{cast.board.form_factor ?? `${cast.board.width_mm} × ${cast.board.height_mm} mm`}</dd></div>
                <div><dt>Connector</dt><dd>{cast.board.connector ?? 'USB-C'}</dd></div>
                <div><dt>Size</dt><dd>{cast.board.width_mm} × {cast.board.height_mm} mm</dd></div>
                <div><dt>Stack</dt><dd>{cast.board.layers} layers, {cast.board.material}, {cast.board.thickness_mm} mm, {cast.board.copper_oz} oz copper</dd></div>
                <div><dt>Nets</dt><dd>{cast.schematic.nets.map((net) => net.name).join(', ')}</dd></div>
              </dl>
              <p className="text-micro" style={{ color: 'var(--fg-muted)' }}>{cast.board.finish_note}</p>
            </section>
            <section>
              <h3 className="text-body-sm">Performance</h3>
              <dl className="cast-spec-list">
                <div><dt>Model</dt><dd>{cast.performance.context}-character context, embed {cast.performance.embed}, hidden {cast.performance.hidden}, vocab {cast.performance.vocab}</dd></div>
                <div><dt>Training</dt><dd>{cast.performance.steps} steps, loss {cast.performance.final_loss.toFixed(3)}</dd></div>
                <div><dt>Weights</dt><dd>{cast.performance.parameter_count.toLocaleString()} int{cast.performance.weight_bits} values, {cast.performance.rom_bits.toLocaleString()} ROM bits ({cast.performance.rom_bytes.toLocaleString()} bytes)</dd></div>
                <div><dt>Flash</dt><dd>{cast.performance.flash_used_percent}% of the {cast.performance.flash_bytes.toLocaleString()} byte SPI flash</dd></div>
                <div><dt>FPGA</dt><dd>{fpgaSpecLine(cast.performance)}</dd></div>
              </dl>
              <p className="text-micro" style={{ color: 'var(--fg-muted)' }}>{cast.performance.note}</p>
            </section>
          </div>

          <section className="cast-cost">
            <h3 className="text-body-sm">Parts list</h3>
            <p className="text-micro" style={{ color: 'var(--fg-muted)' }}>
              Every part on the order. The PCBWay BOM uses these designators, and the placement file uses the same
              coordinates as the viewer. A line marked Mechanical is fitted by hand.
            </p>
            <div className="cast-parts">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Designators</th>
                    <th>Qty</th>
                    <th>Part</th>
                    <th>Value</th>
                    <th>Package</th>
                    <th>Type</th>
                  </tr>
                </thead>
                <tbody>
                  {(cast.bom ?? cast.schematic.parts.map((part) => ({
                    designators: part.ref,
                    quantity: 1,
                    manufacturer: part.manufacturer ?? '',
                    mpn: part.mpn ?? '',
                    description: part.label,
                    package: part.package ?? '',
                    kind: 'SMD',
                  }))).map((line) => (
                    <tr
                      key={line.designators}
                      onClick={() => {
                        const ref = line.designators.split(' ')[0];
                        if (cast.schematic.parts.some((part) => part.ref === ref)) {
                          setSelectedRef(ref ?? null);
                          if (view === 'die') setView('board');
                        }
                      }}
                    >
                      <td>{line.designators}</td>
                      <td>{line.quantity}</td>
                      <td>{line.manufacturer} {line.mpn}</td>
                      <td>{line.description}</td>
                      <td>{line.package}</td>
                      <td>{line.kind}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <CostCalculator
            note={cast.cost_defaults.note}
            currency={cast.cost_defaults.currency}
            boards={boards}
            assembly={assembly}
            fabSetup={fabSetup}
            fabEach={fabEach}
            assemblyEach={assemblyEach}
            lines={lines}
            onBoards={setBoards}
            onAssembly={setAssembly}
            onFabSetup={setFabSetup}
            onFabEach={setFabEach}
            onAssemblyEach={setAssemblyEach}
            onLines={setLines}
          />
        </div>
      ) : null}
    </section>
  );
}

function legendSwatch(ref: string): string | undefined {
  if (ref.startsWith('C')) return '#D7B48A';
  if (ref.startsWith('R')) return '#E7D7C3';
  if (ref.startsWith('D')) return '#3DDC84';
  if (ref.startsWith('FB')) return '#C4A484';
  if (ref.startsWith('L')) return '#8A8F98';
  return undefined;
}

function PartDetail({ part }: { part: CastSchematic['parts'][number] | undefined }) {
  if (!part) return null;
  return (
    <div className="cast-part-detail">
      <p className="text-body-sm" style={{ margin: '0 0 var(--space-1)' }}>
        <strong>{part.ref}</strong> {part.label}
      </p>
      <p className="text-micro" style={{ color: 'var(--fg-muted)', margin: '0 0 var(--space-2)' }}>
        {part.function}
      </p>
      <p className="text-micro" style={{ margin: 0 }}>
        {part.manufacturer} {part.mpn} · {part.package}
      </p>
      {part.specs ? (
        <ul className="cast-part-specs">
          {part.specs.map((spec) => (
            <li key={spec}>{spec}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function CostCalculator({
  note,
  currency,
  boards,
  assembly,
  fabSetup,
  fabEach,
  assemblyEach,
  lines,
  onBoards,
  onAssembly,
  onFabSetup,
  onFabEach,
  onAssemblyEach,
  onLines,
}: {
  note: string;
  currency: string;
  boards: number;
  assembly: boolean;
  fabSetup: number;
  fabEach: number;
  assemblyEach: number;
  lines: CostLine[];
  onBoards: (value: number) => void;
  onAssembly: (value: boolean) => void;
  onFabSetup: (value: number) => void;
  onFabEach: (value: number) => void;
  onAssemblyEach: (value: number) => void;
  onLines: (value: CostLine[]) => void;
}) {
  const estimate = estimateCastCost({
    boards,
    assembly,
    lines,
    fabSetupUsd: fabSetup,
    fabPerBoardUsd: fabEach,
    assemblyPerBoardUsd: assemblyEach,
  });

  return (
    <section className="cast-cost">
      <Tip text={CAST_TIPS.cost}>
        <h3 className="text-body-sm">Cost calculator</h3>
      </Tip>
      <p className="text-micro" style={{ color: 'var(--fg-muted)' }}>{note}</p>
      <div className="cast-cost-controls">
        <label className="text-body-sm">
          Boards
          <input className="input" type="number" min={1} value={boards} onChange={(event) => onBoards(Number(event.target.value))} />
        </label>
        <label className="text-body-sm">
          Fab setup
          <input className="input" type="number" min={0} step="0.01" value={fabSetup} onChange={(event) => onFabSetup(Number(event.target.value))} />
        </label>
        <label className="text-body-sm">
          Fab each
          <input className="input" type="number" min={0} step="0.01" value={fabEach} onChange={(event) => onFabEach(Number(event.target.value))} />
        </label>
        <label className="text-body-sm cast-cost-check">
          <input type="checkbox" checked={assembly} onChange={(event) => onAssembly(event.target.checked)} />
          Include assembly
        </label>
        <label className="text-body-sm">
          Assembly each
          <input className="input" type="number" min={0} step="0.01" value={assemblyEach} disabled={!assembly} onChange={(event) => onAssemblyEach(Number(event.target.value))} />
        </label>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Part</th>
            <th>Qty / board</th>
            <th>Unit {currency}</th>
            <th>Line {currency}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.id}>
              <td>{line.label}</td>
              <td>{line.quantity}</td>
              <td>
                <input
                  className="input"
                  type="number"
                  min={0}
                  step="0.01"
                  value={line.unitUsd}
                  aria-label={`${line.label} unit price`}
                  onChange={(event) =>
                    onLines(lines.map((item) => (item.id === line.id ? { ...item, unitUsd: Number(event.target.value) } : item)))
                  }
                />
              </td>
              <td>{(line.quantity * line.unitUsd * Math.max(1, boards)).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="cast-spec-list">
        <div><dt>Parts</dt><dd>{estimate.partsUsd.toFixed(2)} {currency}</dd></div>
        <div><dt>Fabrication</dt><dd>{estimate.fabUsd.toFixed(2)} {currency}</dd></div>
        <div><dt>Assembly</dt><dd>{estimate.assemblyUsd.toFixed(2)} {currency}</dd></div>
        <div><dt>Total</dt><dd>{estimate.totalUsd.toFixed(2)} {currency} · {estimate.perBoardUsd.toFixed(2)} per board</dd></div>
      </dl>
    </section>
  );
}
