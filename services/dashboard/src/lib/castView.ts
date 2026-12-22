/**
 * Pure helpers for the Models-page cast panel.
 *
 * The dashboard suite has no DOM renderer, so the checks that can fail in CI live here:
 * the download path the operator actually opens, and the int4 colour the die view uses.
 */

export type CastViewName = 'board' | 'die' | 'schematic';
export type CastTheme = 'dark' | 'light';

export interface CostLine {
  id: string;
  label: string;
  quantity: number;
  unitUsd: number;
}

export interface CostEstimate {
  partsUsd: number;
  fabUsd: number;
  assemblyUsd: number;
  totalUsd: number;
  perBoardUsd: number;
}

/** Planning total for a carrier order. Prices are estimates the operator can edit. */
export function estimateCastCost(input: {
  boards: number;
  assembly: boolean;
  lines: CostLine[];
  fabSetupUsd: number;
  fabPerBoardUsd: number;
  assemblyPerBoardUsd: number;
}): CostEstimate {
  const boards = Math.max(1, Math.floor(input.boards) || 1);
  const partsUsd = input.lines.reduce((sum, line) => sum + line.quantity * line.unitUsd, 0) * boards;
  const fabUsd = input.fabSetupUsd + input.fabPerBoardUsd * boards;
  const assemblyUsd = input.assembly ? input.assemblyPerBoardUsd * boards : 0;
  const totalUsd = partsUsd + fabUsd + assemblyUsd;
  return {
    partsUsd: roundMoney(partsUsd),
    fabUsd: roundMoney(fabUsd),
    assemblyUsd: roundMoney(assemblyUsd),
    totalUsd: roundMoney(totalUsd),
    perBoardUsd: roundMoney(totalUsd / boards),
  };
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function castPackagePath(castId: string): string {
  return `/forge/casts/${encodeURIComponent(castId)}/package`;
}

/** Pull the board camera back so a longer PCIe card stays in frame. */
export function boardCameraPosition(boardMm: readonly [number, number]): [number, number, number] {
  const usbSpan = Math.hypot(100, 70);
  const scale = Math.max(1, Math.hypot(boardMm[0], boardMm[1]) / usbSpan);
  return [48 * scale, 62 * scale, 78 * scale];
}

/**
 * Orthographic half-height that keeps the whole board on screen, including a narrow canvas.
 * The USB carrier keeps the earlier framing of about 46.
 */
export function schematicHalfHeight(
  boardMm: readonly [number, number],
  width: number,
  height: number,
): number {
  const aspect = width / Math.max(height, 1);
  return Math.max(boardMm[1] * 0.66, (boardMm[0] * 0.66) / aspect);
}

/** FPGA line for the selected board. The PCIe part has no single-port RAM figure. */
export function fpgaSpecLine(performance: {
  fpga_logic_cells: number;
  fpga_ebr_kbits: number;
  fpga_spram_kbits: number;
}): string {
  const cells = `${performance.fpga_logic_cells.toLocaleString()} logic cells`;
  const block = `${performance.fpga_ebr_kbits.toLocaleString()} Kbit block RAM`;
  if (performance.fpga_spram_kbits > 0) {
    return `${cells}, ${block}, ${performance.fpga_spram_kbits.toLocaleString()} Kbit single-port RAM`;
  }
  return `${cells}, ${block}`;
}

export type PackageShape = 'chip' | 'led' | 'soic' | 'sot' | 'qfn' | 'bga' | 'usb' | 'edge' | 'header' | 'inductor' | 'block';

/** Package outline the board viewer draws. The BOM keeps the manufacturer package name. */
export function packageShape(pkg: string | undefined, ref: string): PackageShape {
  const name = (pkg ?? '').toLowerCase();
  if (ref.startsWith('D')) return 'led';
  if (name === '0402' || name === '0603' || name === '0805') return 'chip';
  if (name.includes('soic') || name.includes('sop')) return 'soic';
  if (name.includes('sot')) return 'sot';
  if (name.includes('qfn')) return 'qfn';
  if (name.includes('csg') || name.includes('bga')) return 'bga';
  if (name.includes('usb')) return 'usb';
  if (name.includes('edge')) return 'edge';
  if (name.includes('2.54')) return 'header';
  if (ref.startsWith('L') || name.includes('4x4')) return 'inductor';
  return 'block';
}

/** Header pin grid parsed from a package name such as 2x7 2.54mm. */
export function headerGrid(pkg: string | undefined): { rows: number; cols: number } {
  const match = /(\d+)x(\d+)/.exec(pkg ?? '');
  if (!match) return { rows: 1, cols: 6 };
  return { rows: Number(match[1]), cols: Number(match[2]) };
}

/** Viewer body for a passive. Placement files keep the real package size. */
export function passiveDisplaySize(
  width: number,
  height: number,
  boardMm: readonly [number, number],
): [number, number] {
  return [Math.max(width, boardMm[0] * 0.032), Math.max(height, boardMm[1] * 0.028)];
}

/** int4 weights run from -7 to 7. The die paints them on a blue ramp, not as a status. */
export function weightTone(value: number, theme: CastTheme = 'dark'): string {
  const clamped = Math.max(-7, Math.min(7, Math.round(value)));
  const step = (clamped + 7) / 14;
  if (theme === 'light') {
    // Light theme puts the die on a deep blue plate, so the cells stay bright.
    const blue = Math.round(190 + step * 65);
    return `rgb(${Math.round(70 + step * 90)}, ${Math.round(150 + step * 70)}, ${blue})`;
  }
  const blue = Math.round(70 + step * 170);
  return `rgb(${Math.round(20 + step * 40)}, ${Math.round(blue * 0.72)}, ${blue})`;
}

/**
 * Scene colours for the cast view. Light theme uses a deep blue plate and a bright chip
 * so the board does not wash out against the ice canvas.
 */
export function castSceneColors(theme: CastTheme): {
  ground: string;
  board: string;
  part: string;
  chip: string;
  trace: string;
  edge: string;
  capacitor: string;
  resistor: string;
  led: string;
  ferrite: string;
  inductor: string;
} {
  if (theme === 'light') {
    return {
      ground: '#D5E6FA',
      board: '#0C4EAE',
      part: '#041526',
      chip: '#7AF0FF',
      trace: '#D7F6FF',
      edge: '#F0C14A',
      capacitor: '#C4A574',
      resistor: '#F4E4C8',
      led: '#3DDC84',
      ferrite: '#6B4A32',
      inductor: '#D0D5DC',
    };
  }
  return {
    ground: '#07101F',
    board: '#17315C',
    part: '#B7D7F5',
    chip: '#00B4FD',
    trace: '#00C2FF',
    edge: '#F0C14A',
    capacitor: '#D7B48A',
    resistor: '#E7D7C3',
    led: '#3DDC84',
    ferrite: '#C4A484',
    inductor: '#8A8F98',
  };
}
