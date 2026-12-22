/**
 * Layout helpers for the corpus embedding map.
 *
 * The dashboard suite has no DOM renderer, so the checks that can fail in CI live here:
 * the projected points stay in view, and a cosine rank is labelled as a cosine rank.
 */

export interface MapCoord {
  x: number;
  y: number;
  z: number;
}

export interface MapExtent {
  cx: number;
  cy: number;
  cz: number;
  span: number;
}

/** Center and scale a set of projected points so the cloud fits a unit view. */
export function mapExtent(coords: MapCoord[]): MapExtent {
  const first = coords[0];
  if (!first) return { cx: 0, cy: 0, cz: 0, span: 1 };
  let minX = first.x;
  let maxX = first.x;
  let minY = first.y;
  let maxY = first.y;
  let minZ = first.z;
  let maxZ = first.z;
  for (const coord of coords) {
    minX = Math.min(minX, coord.x);
    maxX = Math.max(maxX, coord.x);
    minY = Math.min(minY, coord.y);
    maxY = Math.max(maxY, coord.y);
    minZ = Math.min(minZ, coord.z);
    maxZ = Math.max(maxZ, coord.z);
  }
  const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-6);
  return {
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    cz: (minZ + maxZ) / 2,
    span,
  };
}

export function placeCoord(coord: MapCoord, extent: MapExtent): MapCoord {
  const scale = 1.6 / extent.span;
  return {
    x: (coord.x - extent.cx) * scale,
    y: (coord.y - extent.cy) * scale,
    z: (coord.z - extent.cz) * scale,
  };
}

export function varianceLabel(variance: number[]): string {
  const parts = variance.slice(0, 3).map((value, index) => {
    const pct = Math.round(value * 100);
    return `PC${index + 1} ${pct}%`;
  });
  return parts.join(' · ');
}

export function cosineLabel(similarity: number): string {
  return `cosine ${similarity.toFixed(3)}`;
}

export function mapPath(corpusId: string, query?: string): string {
  const base = `/forge/corpora/${encodeURIComponent(corpusId)}/map`;
  if (!query) return base;
  return `${base}?q=${encodeURIComponent(query)}`;
}
