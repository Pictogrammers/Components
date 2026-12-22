/**
 * Reference layers: another canvas (ex: a frame of the same project)
 * placed as a box. Its pixels always come from that canvas, the `tile`,
 * given by the host.
 *
 * The tile's slice lines decide how the box can be sized, along each axis
 * on its own:
 *
 * - No slice lines: the box is the tile's size, it can't be resized that
 *   way.
 * - Slice lines (grid line positions inside the tile): the part before the
 *   first line and the part after the last stay fixed, ex: corners, and
 *   the part between them repeats to fill the box. With one line only the
 *   part before it is fixed and the rest repeats. The box can't be smaller
 *   than the fixed parts.
 */

export type ReferencePoint = [number, number];

/**
 * Grid line positions of a tile's slice lines, `x` vertical lines from its
 * left edge, `y` horizontal ones from its top.
 */
export type ReferenceSlices = { x: number[]; y: number[] };

/**
 * Where a reference sits: its box's top left cell (can be past the canvas
 * edges) and size in cells.
 */
export interface ReferenceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A reference layer's settings: its box, and what it shows: `tile` color
 * indexes (0 transparent), its `slices`, and `source`, where the tile came
 * from, kept for the host.
 */
export interface Reference extends ReferenceBox {
  source: string;
  tile: number[][];
  slices: ReferenceSlices;
}

// Largest box side, in cells.
export const MAX_REFERENCE_SIZE = 4096;

/**
 * How one axis of a tile stretches: the fixed parts at its `start` and
 * `end`, and the repeated part from `middle` (in the tile), `repeat` long.
 * `locked` axes have no slice lines and keep the tile's size.
 */
export type ReferenceAxis = {
  size: number;
  locked: boolean;
  start: number;
  end: number;
  middle: number;
  repeat: number;
  // Smallest box size along it.
  min: number;
};

/**
 * Slice lines inside a tile `size` long: whole numbers between its edges,
 * sorted, without repeats.
 */
export function normalizeSliceLines(lines: unknown, size: number): number[] {
  if (!Array.isArray(lines)) { return []; }
  return [...new Set(lines.filter((line) => Number.isInteger(line) && line > 0 && line < size))]
    .sort((a, b) => a - b);
}

export function referenceAxis(size: number, lines: number[]): ReferenceAxis {
  const inside = normalizeSliceLines(lines, size);
  if (inside.length === 0 || size <= 0) {
    return { size, locked: true, start: size, end: 0, middle: 0, repeat: 0, min: size };
  }
  const first = inside[0];
  const last = inside[inside.length - 1];
  const start = first;
  // One line: the rest repeats, nothing fixed at the end.
  const end = inside.length === 1 ? 0 : size - last;
  const repeat = size - start - end;
  return { size, locked: false, start, end, middle: first, repeat, min: start + end };
}

/**
 * A box size along an axis as it can be: the tile's size when locked,
 * else at least the fixed parts.
 */
export function fitAxisSize(axis: ReferenceAxis, size: number) {
  if (axis.locked) { return axis.size; }
  const whole = Number.isFinite(size) ? Math.round(size) : axis.size;
  return Math.max(Math.max(1, axis.min), Math.min(MAX_REFERENCE_SIZE, whole));
}

/**
 * Cell of the tile shown `offset` cells into a box `length` long.
 */
export function mapAxis(axis: ReferenceAxis, offset: number, length: number) {
  if (axis.locked) { return offset; }
  if (offset < axis.start) { return offset; }
  const fromEnd = length - offset;
  if (fromEnd <= axis.end) { return axis.size - fromEnd; }
  return axis.middle + ((offset - axis.start) % axis.repeat);
}

/**
 * Both axes of a tile with its slice lines.
 */
export function referenceAxes(tile: number[][], slices: ReferenceSlices) {
  const width = tile[0]?.length ?? 0;
  const height = tile.length;
  return {
    x: referenceAxis(width, slices.x),
    y: referenceAxis(height, slices.y),
  };
}

/**
 * The box with its size fitted to the tile, see fitAxisSize().
 */
export function fitReferenceBox(reference: Pick<Reference, 'tile' | 'slices'> & ReferenceBox): ReferenceBox {
  const axes = referenceAxes(reference.tile, reference.slices);
  return {
    x: reference.x,
    y: reference.y,
    width: fitAxisSize(axes.x, reference.width),
    height: fitAxisSize(axes.y, reference.height),
  };
}

/**
 * Move a box so at least one of its cells stays on a canvas.
 */
export function clampReferenceBox(box: ReferenceBox, width: number, height: number): ReferenceBox {
  return {
    ...box,
    x: Math.max(1 - box.width, Math.min(width - 1, box.x)),
    y: Math.max(1 - box.height, Math.min(height - 1, box.y)),
  };
}

function whole(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
}

/**
 * Reference settings with whole number boxes, a rectangular tile and
 * slices inside it, the size fitted. Missing values default to an empty
 * tile at 0, 0.
 */
export function normalizeReference(value: Partial<Reference>): Reference {
  const rows = Array.isArray(value.tile) ? value.tile : [];
  const width = rows.reduce((max, row) => Math.max(max, Array.isArray(row) ? row.length : 0), 0);
  const tile = rows.map((row) => Array.from({ length: width }, (_, x) => {
    const color = Array.isArray(row) ? row[x] : 0;
    return Number.isInteger(color) && color > 0 ? color : 0;
  }));
  const slices = {
    x: normalizeSliceLines(value.slices?.x, width),
    y: normalizeSliceLines(value.slices?.y, tile.length),
  };
  const box = fitReferenceBox({
    tile,
    slices,
    x: whole(value.x, 0),
    y: whole(value.y, 0),
    width: whole(value.width, width),
    height: whole(value.height, tile.length),
  });
  return {
    source: typeof value.source === 'string' ? value.source : '',
    tile,
    slices,
    ...box,
  };
}

/**
 * Color index of every cell of a canvas as a reference draws it: the tile
 * over its box, stretched by its slices; 0 elsewhere and where the tile is
 * transparent.
 */
export function renderReference(reference: Reference, width: number, height: number): number[][] {
  const grid = Array.from({ length: height }, () => new Array(width).fill(0));
  const { tile } = reference;
  if (!tile.length || !tile[0]?.length) { return grid; }
  const axes = referenceAxes(tile, reference.slices);
  const box = fitReferenceBox(reference);
  const fromX = Math.max(0, box.x);
  const toX = Math.min(width, box.x + box.width);
  const fromY = Math.max(0, box.y);
  const toY = Math.min(height, box.y + box.height);
  if (fromX >= toX || fromY >= toY) { return grid; }
  const columns: number[] = [];
  for (let x = fromX; x < toX; x++) {
    columns.push(mapAxis(axes.x, x - box.x, box.width));
  }
  for (let y = fromY; y < toY; y++) {
    const row = tile[mapAxis(axes.y, y - box.y, box.height)];
    const out = grid[y];
    for (let x = fromX; x < toX; x++) {
      out[x] = row[columns[x - fromX]] ?? 0;
    }
  }
  return grid;
}

/**
 * Slice lines of a canvas from its guides marked as slices (see Guide):
 * vertical guides (`left`, `right`) give `x`, horizontal ones `y`, as
 * positions from the left and top. Those on or past an edge are left out.
 */
export function slicesFromGuides(guides: { edge: string; offset: number; slice?: boolean }[], width: number, height: number): ReferenceSlices {
  const x: number[] = [];
  const y: number[] = [];
  guides.forEach(({ edge, offset, slice }) => {
    if (slice !== true || !Number.isInteger(offset)) { return; }
    switch (edge) {
      case 'left': x.push(offset); break;
      case 'right': x.push(width - offset); break;
      case 'top': y.push(offset); break;
      case 'bottom': y.push(height - offset); break;
    }
  });
  return { x: normalizeSliceLines(x, width), y: normalizeSliceLines(y, height) };
}
