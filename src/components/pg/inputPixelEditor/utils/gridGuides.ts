/**
 * Grid lines drawn over the pixel editor.
 *
 * Positions are grid line indexes: 0 is the top (or left) edge of the
 * canvas, `height` (or `width`) the bottom (or right) edge, and `n` the line
 * between row (or column) `n - 1` and `n`.
 */

export type GuideEdge = 'top' | 'right' | 'bottom' | 'left';

/**
 * A line kept a fixed distance from one edge, so it follows that edge when
 * the canvas is resized. `top`/`bottom` guides are horizontal lines,
 * `left`/`right` guides vertical ones.
 */
export interface Guide {
  edge: GuideEdge;
  offset: number;
  // A slice line, ex: of a 9 slice sprite. Drawn dashed.
  slice?: boolean;
}

/**
 * A labeled line: horizontal, `value` lines from the top, or with
 * `vertical`, `value` lines from the left.
 */
export interface NamedLine {
  name: string;
  label?: string;
  value: number;
  // A vertical line, its value counted from the left edge.
  vertical?: boolean;
  // Grid lines it can be moved between. Without `max`, up to the far
  // edge; a `max` past it lets the line out past the canvas.
  min?: number;
  max?: number;
  // Its value is shown as the distance from this grid line, ex: a glyph's
  // advance from its pen position. Events still give the grid line.
  from?: number;
  // Any CSS color, defaults to --pg-input-pixel-editor-line-color.
  color?: string;
}

/**
 * A handle placed by stackHandles(): where it starts and ends along the
 * canvas edge, and its size out from it.
 */
export interface HandleSpan {
  start: number;
  end: number;
  size: number;
}

export const GUIDE_EDGES: GuideEdge[] = ['top', 'right', 'bottom', 'left'];

export function isHorizontalEdge(edge: GuideEdge) {
  return edge === 'top' || edge === 'bottom';
}

/**
 * Number of lines a guide can be placed between: height for horizontal
 * guides, width for vertical ones.
 */
export function getGuideMax(guide: Guide, width: number, height: number) {
  return isHorizontalEdge(guide.edge) ? height : width;
}

/**
 * Grid line index of a guide, counted from the top or left.
 */
export function getGuidePosition(guide: Guide, width: number, height: number) {
  switch (guide.edge) {
    case 'top':
    case 'left':
      return guide.offset;
    case 'bottom':
      return height - guide.offset;
    case 'right':
      return width - guide.offset;
  }
}

/**
 * The guide's offset from its edge for a grid line index counted from the
 * top or left.
 */
export function getGuideOffset(edge: GuideEdge, position: number, width: number, height: number) {
  switch (edge) {
    case 'top':
    case 'left':
      return position;
    case 'bottom':
      return height - position;
    case 'right':
      return width - position;
  }
}

/**
 * Guides with a valid edge and a whole number offset, copied. `slice` is
 * kept only when true.
 */
export function normalizeGuides(guides: unknown): Guide[] {
  if (!Array.isArray(guides)) { return []; }
  return guides
    .filter((guide) => guide
      && GUIDE_EDGES.includes(guide.edge)
      && Number.isInteger(guide.offset))
    .map(({ edge, offset, slice }) => ({ edge, offset, ...(slice === true ? { slice } : {}) }));
}

/**
 * Named lines with a name and a whole number value, copied. `vertical` is
 * kept only when true; `min`, `max` and `from` only when whole numbers.
 */
export function normalizeNamedLines(lines: unknown): NamedLine[] {
  if (!Array.isArray(lines)) { return []; }
  return lines
    .filter((line) => line
      && typeof line.name === 'string'
      && line.name !== ''
      && Number.isInteger(line.value))
    .map(({ name, label, value, vertical, min, max, from, color }) => ({
      name,
      label: typeof label === 'string' ? label : name,
      value,
      ...(vertical === true ? { vertical } : {}),
      ...(Number.isInteger(min) ? { min } : {}),
      ...(Number.isInteger(max) ? { max } : {}),
      ...(Number.isInteger(from) ? { from } : {}),
      ...(typeof color === 'string' ? { color } : {}),
    }));
}

/**
 * Last grid line a named line is shown on: the bottom edge (the right edge
 * for a vertical line), or its `max` past it.
 */
export function getNamedLineMax(line: NamedLine, width: number, height: number) {
  const edge = line.vertical ? width : height;
  return Math.max(edge, line.max ?? edge);
}

/**
 * A position for a named line: from the top (or left) edge to the far
 * edge, within its own `min` and `max`. A `max` past the far edge lets it
 * out past the canvas, ex: so the page can make the canvas bigger. A
 * `min` past `max` wins.
 */
export function clampNamedLine(line: NamedLine, position: number, width: number, height: number) {
  const edge = line.vertical ? width : height;
  const min = Math.max(0, line.min ?? 0);
  const max = line.max ?? edge;
  return Math.max(min, Math.min(max, position));
}

/**
 * The number a named line's handle shows: its grid line, or its distance
 * from `from`.
 */
export function namedLineText(line: NamedLine) {
  return `${line.value - (line.from ?? 0)}`;
}

/**
 * Place handles along a canvas edge so none overlap: each takes the first
 * row out from the canvas it clears, in order along the edge (by center).
 * Rows are as deep as their deepest handle.
 * @returns Each handle's row, and each row's distance from the canvas
 */
export function stackHandles(spans: HandleSpan[], gap: number) {
  const order = spans
    .map((span, index) => ({ span, index }))
    .sort((a, b) => (a.span.start + a.span.end) - (b.span.start + b.span.end));
  const ends: number[] = [];
  const sizes: number[] = [];
  const rows = new Array<number>(spans.length).fill(0);
  order.forEach(({ span, index }) => {
    let row = ends.findIndex((end) => end + gap <= span.start);
    if (row === -1) {
      ends.push(-Infinity);
      sizes.push(0);
      row = ends.length - 1;
    }
    ends[row] = span.end;
    sizes[row] = Math.max(sizes[row], span.size);
    rows[index] = row;
  });
  const offsets: number[] = [];
  let total = 0;
  sizes.forEach((size) => {
    offsets.push(total);
    total += size + gap;
  });
  return { rows, offsets, total };
}

/**
 * Pixel offset of a grid line's center: the 1px gap between cells when
 * gridSize is 1.
 */
export function gridLineToPixel(position: number, size: number, gridSize: number) {
  return position * (size + gridSize) - gridSize / 2;
}

/**
 * Nearest grid line index to a pixel offset. Not clamped.
 */
export function pixelToGridLine(pixel: number, size: number, gridSize: number) {
  return Math.round((pixel + gridSize / 2) / (size + gridSize));
}
