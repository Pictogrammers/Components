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
 * A labeled horizontal line, `value` lines from the top.
 */
export interface NamedLine {
  name: string;
  label?: string;
  value: number;
  // Any CSS color, defaults to --pg-input-pixel-editor-line-color.
  color?: string;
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
 * Named lines with a name and a whole number value, copied.
 */
export function normalizeNamedLines(lines: unknown): NamedLine[] {
  if (!Array.isArray(lines)) { return []; }
  return lines
    .filter((line) => line
      && typeof line.name === 'string'
      && line.name !== ''
      && Number.isInteger(line.value))
    .map(({ name, label, value, color }) => ({
      name,
      label: typeof label === 'string' ? label : name,
      value,
      ...(typeof color === 'string' ? { color } : {}),
    }));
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
