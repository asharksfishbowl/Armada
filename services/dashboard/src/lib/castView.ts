/**
 * Pure helpers for the Models-page cast panel.
 *
 * The dashboard suite has no DOM renderer, so the checks that can fail in CI live here:
 * the download path the operator actually opens, and the int4 colour the die view uses.
 */

export type CastViewName = 'board' | 'die' | 'schematic';
export type CastTheme = 'dark' | 'light';

export function castPackagePath(castId: string): string {
  return `/forge/casts/${encodeURIComponent(castId)}/package`;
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
} {
  if (theme === 'light') {
    return {
      ground: '#D5E6FA',
      board: '#0C4EAE',
      part: '#041526',
      chip: '#7AF0FF',
      trace: '#D7F6FF',
    };
  }
  return {
    ground: '#07101F',
    board: '#17315C',
    part: '#B7D7F5',
    chip: '#00B4FD',
    trace: '#00C2FF',
  };
}
