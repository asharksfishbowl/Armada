/**
 * Pure helpers for the Models-page cast panel.
 *
 * The dashboard suite has no DOM renderer, so the checks that can fail in CI live here:
 * the download path the operator actually opens, and the int4 colour the die view uses.
 */

export type CastViewName = 'board' | 'die' | 'schematic';

export function castPackagePath(castId: string): string {
  return `/forge/casts/${encodeURIComponent(castId)}/package`;
}

/** int4 weights run from -7 to 7. The die paints them on a blue ramp, not as a status. */
export function weightTone(value: number): string {
  const clamped = Math.max(-7, Math.min(7, Math.round(value)));
  const step = (clamped + 7) / 14;
  const blue = Math.round(70 + step * 170);
  return `rgb(${Math.round(20 + step * 40)}, ${Math.round(blue * 0.72)}, ${blue})`;
}
