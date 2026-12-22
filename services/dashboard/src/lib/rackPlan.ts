/**
 * Planning math for hosting a conversational model on PCIe cards in a rack.
 *
 * Armada does not measure a card and does not emit a PCIe package. The operator enters
 * the card memory, the conversations one card has been measured to hold, and the chassis.
 * Model memory starts from the shortlist `min_ram_gb`, which is a host floor, not a
 * measured VRAM figure.
 */

export interface RackPlanInput {
  concurrentSessions: number;
  sessionsPerCard: number;
  cardMemoryGb: number;
  modelMemoryGb: number;
  slotsPerServer: number;
  serversPerRack: number;
}

export interface RackPlan {
  modelFits: boolean;
  cards: number;
  servers: number;
  racks: number;
}

function positiveInt(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

export function planRack(input: RackPlanInput): RackPlan {
  const sessions = positiveInt(input.concurrentSessions);
  const perCard = positiveInt(input.sessionsPerCard);
  const slots = positiveInt(input.slotsPerServer);
  const serversPerRack = positiveInt(input.serversPerRack);
  const cardMemory = Number.isFinite(input.cardMemoryGb) ? input.cardMemoryGb : 0;
  const modelMemory = Number.isFinite(input.modelMemoryGb) ? input.modelMemoryGb : 0;
  const modelFits = cardMemory >= modelMemory && modelMemory > 0;
  if (!modelFits) return { modelFits: false, cards: 0, servers: 0, racks: 0 };
  const cards = Math.ceil(sessions / perCard);
  const servers = Math.ceil(cards / slots);
  const racks = Math.ceil(servers / serversPerRack);
  return { modelFits: true, cards, servers, racks };
}
