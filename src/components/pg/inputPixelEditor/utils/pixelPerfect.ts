export type Cell = { x: number; y: number };

/**
 * Whether `b`, drawn between `a` and `c`, is the corner of an L: `a` and
 * `c` touch diagonally and `b` sits beside both. Pixel perfect strokes
 * drop such corners so a freehand line stays one pixel wide.
 */
export function isPixelPerfectCorner(a: Cell, b: Cell, c: Cell) {
  if (Math.abs(a.x - c.x) !== 1 || Math.abs(a.y - c.y) !== 1) { return false; }
  const besideA = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  const besideC = Math.abs(c.x - b.x) + Math.abs(c.y - b.y) === 1;
  return besideA && besideC;
}

/**
 * Cells a stroke passes through from (x0, y0), not included, to (x1, y1),
 * so fast pointer moves leave no gaps.
 */
export function strokeCells(x0: number, y0: number, x1: number, y1: number): Cell[] {
  const cells: Cell[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let error = dx + dy;
  let x = x0;
  let y = y0;
  while (x !== x1 || y !== y1) {
    const e2 = 2 * error;
    if (e2 >= dy) {
      error += dy;
      x += sx;
    }
    if (e2 <= dx) {
      error += dx;
      y += sy;
    }
    cells.push({ x, y });
  }
  return cells;
}
