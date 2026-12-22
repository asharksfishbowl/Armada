/**
 * Planning panel for hosting a conversational model on PCIe cards.
 *
 * The cast boards on this page cannot run that model. This panel sizes a rack from
 * figures the operator enters. It is not a hardware order and not a measured benchmark.
 */

import { useMemo, useState } from 'react';

import type { BaseModelRow } from '../lib/api';
import { planRack } from '../lib/rackPlan';

export function RackPanel({ models }: { models: BaseModelRow[] }) {
  const conversational = models.filter((model) => !model.smoke_test);
  const [modelId, setModelId] = useState(conversational[0]?.base_model_id ?? models[0]?.base_model_id ?? '');
  const selected = models.find((model) => model.base_model_id === modelId) ?? models[0];
  const [sessions, setSessions] = useState(32);
  const [perCard, setPerCard] = useState(1);
  const [cardMemory, setCardMemory] = useState(selected?.min_ram_gb ?? 6);
  const [slots, setSlots] = useState(1);
  const [serversPerRack, setServersPerRack] = useState(1);

  const plan = useMemo(
    () =>
      planRack({
        concurrentSessions: sessions,
        sessionsPerCard: perCard,
        cardMemoryGb: cardMemory,
        modelMemoryGb: selected?.min_ram_gb ?? 0,
        slotsPerServer: slots,
        serversPerRack,
      }),
    [sessions, perCard, cardMemory, selected, slots, serversPerRack],
  );

  return (
    <section data-tour="rack-panel" style={{ marginTop: 'var(--space-8)' }}>
      <h2 className="text-section" style={{ margin: '0 0 var(--space-3)' }}>
        Host the conversational model on PCIe cards
      </h2>
      <p className="text-body-sm" style={{ color: 'var(--fg-muted)', margin: '0 0 var(--space-3)' }}>
        A game NPC talks through a served BaseModel, and through a promoted Adapter once a
        quality run has passed evaluation. That model does not fit the cast flash on the
        USB carrier or on the PCIe card. The USB carrier has no PCIe edge. The PCIe cast
        package is a review skeleton for the compact character model, and it does not
        include a PCIe bitstream. A rack host puts the served model on cards in PCIe
        slots. Armada has not measured those host cards.
        Enter the card you will use. Conversations per card stays at 1 until you replace it
        with a measurement. Model memory starts from the shortlist host floor.
      </p>

      <div className="rack-grid">
        <label className="text-body-sm">
          Model
          <select className="input" value={selected?.base_model_id ?? ''} onChange={(event) => {
            const next = models.find((model) => model.base_model_id === event.target.value);
            setModelId(event.target.value);
            if (next) setCardMemory(next.min_ram_gb);
          }}>
            {models.map((model) => (
              <option key={model.base_model_id} value={model.base_model_id}>
                {model.base_model_id} · {model.min_ram_gb} GB floor
              </option>
            ))}
          </select>
        </label>
        <NumberField label="Concurrent conversations" value={sessions} onChange={setSessions} />
        <NumberField label="Measured conversations per card" value={perCard} onChange={setPerCard} />
        <NumberField label="Card memory GB" value={cardMemory} onChange={setCardMemory} />
        <NumberField label="PCIe slots per server" value={slots} onChange={setSlots} />
        <NumberField label="Servers per rack" value={serversPerRack} onChange={setServersPerRack} />
      </div>

      {plan.modelFits ? (
        <p className="text-body" style={{ marginTop: 'var(--space-3)' }}>
          {plan.cards} {plan.cards === 1 ? 'card' : 'cards'}, {plan.servers}{' '}
          {plan.servers === 1 ? 'server' : 'servers'}, {plan.racks} {plan.racks === 1 ? 'rack' : 'racks'}.
        </p>
      ) : (
        <p className="text-body-sm" style={{ color: 'var(--status-warn)', marginTop: 'var(--space-3)' }}>
          This card memory is below the {selected?.min_ram_gb ?? 0} GB floor for {selected?.base_model_id ?? 'the model'}.
          No conversation fits until the card can hold the model.
        </p>
      )}
      <p className="text-micro" style={{ color: 'var(--fg-dim)', marginTop: 'var(--space-2)' }}>
        A CPU smoke Adapter cannot be promoted, so it cannot be the model a rack serves.
      </p>
    </section>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="text-body-sm">
      {label}
      <input
        className="input"
        type="number"
        min={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}
