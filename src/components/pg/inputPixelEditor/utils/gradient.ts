/**
 * Dithered gradients drawn with palette colors, see the gradient layer in
 * PgInputPixelEditor. A gradient is only its settings: the pixels are
 * worked out from them by renderGradient() each time they change.
 */

export type GradientShape = 'linear' | 'radial';

/**
 * How cells between two stop colors pick one of them: an ordered (Bayer)
 * pattern of 2x2, 4x4 or 8x8 cells, or `none` for hard bands.
 */
export type GradientDither = 'bayer2' | 'bayer4' | 'bayer8' | 'none';

export type GradientStop = {
  // 0 (start point) to 1 (end point)
  offset: number;
  // Palette index, 0 is transparent.
  color: number;
};

export type GradientPoint = [number, number];

/**
 * A gradient's settings. Points are where grid lines cross, 0 to width
 * across and 0 to height down (cell x, y spans x to x + 1). A linear
 * gradient runs from the start point to the end point, a radial one is
 * centered on the start point and reaches the end point. Each cell takes
 * the gradient's value at its center.
 */
export type Gradient = {
  shape: GradientShape;
  start: GradientPoint;
  end: GradientPoint;
  stops: GradientStop[];
  dither: GradientDither;
};

export const GRADIENT_DITHERS: GradientDither[] = ['bayer2', 'bayer4', 'bayer8', 'none'];

const BAYER_SIZES: Record<GradientDither, number> = {
  bayer2: 2,
  bayer4: 4,
  bayer8: 8,
  none: 1,
};

const bayerCache = new Map<number, number[][]>();

/**
 * Bayer (ordered dither) matrix, `size` a power of 2: each of 0 to
 * size² - 1 once, spread out so any threshold lights evenly spaced cells.
 */
export function bayerMatrix(size: number): number[][] {
  const cached = bayerCache.get(size);
  if (cached) { return cached; }
  let matrix = [[0]];
  while (matrix.length < size) {
    const n = matrix.length;
    const next: number[][] = [];
    for (let y = 0; y < n * 2; y++) {
      next.push([]);
      for (let x = 0; x < n * 2; x++) {
        const value = matrix[y % n][x % n] * 4;
        // Quadrants: top left +0, top right +2, bottom left +3, bottom right +1
        const quadrant = (y < n ? 0 : 2) + (x < n ? 0 : 1);
        next[y].push(value + [0, 2, 3, 1][quadrant]);
      }
    }
    matrix = next;
  }
  bayerCache.set(size, matrix);
  return matrix;
}

/**
 * 0 to 1 (never either) threshold of a cell for a dither: a share past it
 * of the way to the next stop shows the next stop's color.
 */
export function ditherThreshold(dither: GradientDither, x: number, y: number) {
  const size = BAYER_SIZES[dither] ?? 1;
  if (size === 1) { return 0.5; }
  const matrix = bayerMatrix(size);
  const row = matrix[((y % size) + size) % size];
  return (row[((x % size) + size) % size] + 0.5) / (size * size);
}

/**
 * Position of a cell along a gradient, 0 at the start point and 1 at the
 * end point (or the radius). Not clamped.
 */
export function gradientPosition(gradient: Pick<Gradient, 'shape' | 'start' | 'end'>, x: number, y: number) {
  const [startX, startY] = gradient.start;
  const [endX, endY] = gradient.end;
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  if (gradient.shape === 'radial') {
    const distance = Math.hypot(x - startX, y - startY);
    if (lengthSquared === 0) { return distance === 0 ? 0 : 1; }
    return distance / Math.sqrt(lengthSquared);
  }
  if (lengthSquared === 0) { return 0; }
  return ((x - startX) * deltaX + (y - startY) * deltaY) / lengthSquared;
}

/**
 * Stops sorted by offset, offsets kept between 0 and 1. Stops sharing an
 * offset keep their order.
 */
export function sortStops(stops: GradientStop[]): GradientStop[] {
  return stops
    .map((stop, index) => ({ stop: { offset: Math.min(1, Math.max(0, stop.offset)), color: stop.color }, index }))
    .sort((a, b) => a.stop.offset - b.stop.offset || a.index - b.index)
    .map(({ stop }) => stop);
}

/**
 * Color of a cell at position `t` along the gradient. Between two stops
 * the dither picks one of their colors, the next one more often the
 * closer `t` is to it.
 * @param stops Sorted, see sortStops()
 */
export function colorAt(stops: GradientStop[], dither: GradientDither, t: number, x: number, y: number) {
  if (stops.length === 0) { return 0; }
  const first = stops[0];
  if (t <= first.offset) { return first.color; }
  for (let i = 1; i < stops.length; i++) {
    const next = stops[i];
    if (t < next.offset) {
      const previous = stops[i - 1];
      const share = (t - previous.offset) / (next.offset - previous.offset);
      return share > ditherThreshold(dither, x, y) ? next.color : previous.color;
    }
  }
  return stops[stops.length - 1].color;
}

/**
 * The gradient's pixels: palette indexes, `height` rows of `width`, 0 where
 * `area` (rows of 1 and 0) is 0.
 */
export function renderGradient(gradient: Gradient, area: number[][], width: number, height: number): number[][] {
  const stops = sortStops(gradient.stops);
  const grid: number[][] = [];
  for (let y = 0; y < height; y++) {
    const row = new Array(width).fill(0);
    const areaRow = area[y];
    if (areaRow) {
      for (let x = 0; x < width; x++) {
        if (areaRow[x]) {
          row[x] = colorAt(stops, gradient.dither, gradientPosition(gradient, x + 0.5, y + 0.5), x, y);
        }
      }
    }
    grid.push(row);
  }
  return grid;
}

/**
 * Shape of the brush painting a gradient's or pattern's area.
 */
export type BrushShape = 'square' | 'circle';

/**
 * Cells of a brush `size` cells across, as offsets from the cell under
 * the pointer (even sizes reach a cell further right and down). Square
 * brushes fill their box; for circles 1 is that cell, 3 a plus, larger
 * sizes circles.
 */
export function brushCells(size: number, shape: BrushShape = 'square'): [number, number][] {
  const diameter = Math.max(1, Math.round(size));
  const center = (diameter - 1) / 2;
  const limit = shape === 'square' ? Infinity : (diameter / 2) ** 2 - diameter / 4;
  const shift = Math.floor(center);
  const cells: [number, number][] = [];
  for (let y = 0; y < diameter; y++) {
    for (let x = 0; x < diameter; x++) {
      if ((x - center) ** 2 + (y - center) ** 2 <= limit) {
        cells.push([x - shift, y - shift]);
      }
    }
  }
  return cells;
}

/**
 * Inclusive bounds of the cells set in `area`, null when none are.
 */
export function areaBounds(area: number[][]) {
  let bounds: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  area.forEach((row, y) => {
    row.forEach((value, x) => {
      if (!value) { return; }
      if (!bounds) {
        bounds = { minX: x, minY: y, maxX: x, maxY: y };
        return;
      }
      bounds.minX = Math.min(bounds.minX, x);
      bounds.minY = Math.min(bounds.minY, y);
      bounds.maxX = Math.max(bounds.maxX, x);
      bounds.maxY = Math.max(bounds.maxY, y);
    });
  });
  return bounds as { minX: number; minY: number; maxX: number; maxY: number } | null;
}

/**
 * Start and end points spanning an area: left to right through its middle
 * for a linear gradient (top to bottom when taller than wide), from its
 * center to its farthest edge for a radial one.
 */
export function fitGradientPoints(shape: GradientShape, area: number[][]): { start: GradientPoint; end: GradientPoint } | null {
  const bounds = areaBounds(area);
  if (!bounds) { return null; }
  // Grid lines around the area.
  const left = bounds.minX;
  const top = bounds.minY;
  const right = bounds.maxX + 1;
  const bottom = bounds.maxY + 1;
  const middleX = Math.round((left + right) / 2);
  const middleY = Math.round((top + bottom) / 2);
  if (shape === 'radial') {
    return {
      start: [middleX, middleY],
      end: right - middleX >= bottom - middleY ? [right, middleY] : [middleX, bottom],
    };
  }
  if (bottom - top > right - left) {
    return { start: [middleX, top], end: [middleX, bottom] };
  }
  return { start: [left, middleY], end: [right, middleY] };
}

/**
 * A gradient from loose input (ex: a saved file): known shape and dither,
 * whole number points, at least one stop.
 */
export function normalizeGradient(value: any): Gradient {
  const point = (input: any): GradientPoint => {
    const [x, y] = Array.isArray(input) ? input : [0, 0];
    return [Math.round(Number(x) || 0), Math.round(Number(y) || 0)];
  };
  const stops: GradientStop[] = Array.isArray(value?.stops)
    ? value.stops
      .filter((stop: any) => stop && Number.isFinite(Number(stop.offset)))
      .map((stop: any) => ({
        offset: Math.min(1, Math.max(0, Number(stop.offset))),
        color: Math.max(0, Math.round(Number(stop.color) || 0)),
      }))
    : [];
  return {
    shape: value?.shape === 'radial' ? 'radial' : 'linear',
    start: point(value?.start),
    end: point(value?.end),
    stops: stops.length ? stops : [{ offset: 0, color: 1 }, { offset: 1, color: 0 }],
    dither: GRADIENT_DITHERS.includes(value?.dither) ? value.dither : 'bayer4',
  };
}

/**
 * Stops after a palette change: `map` gives each color's new index, -1 for
 * a removed color, which becomes transparent (0).
 */
export function remapStops(stops: GradientStop[], map: (color: number) => number): GradientStop[] {
  return stops.map((stop) => {
    const color = map(stop.color);
    return { offset: stop.offset, color: color < 0 ? 0 : color };
  });
}

// Directions Shift snaps to, as whole steps: horizontal, 2:1, 45°, 1:2 and
// vertical. 2:1 is the pixel art line (about 26.57°): two cells across for
// each one down, so it stays even.
const SNAP_DIRECTIONS: [number, number][] = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1]];

/**
 * `to` moved onto the nearest horizontal, 2:1, 45°, 1:2 or vertical line
 * through `from`, a whole number of steps along it. With `maxX` and
 * `maxY` it stays on that line within 0 to maxX across and 0 to maxY down.
 */
export function snapAngle(from: GradientPoint, to: GradientPoint, maxX?: number, maxY?: number): GradientPoint {
  const deltaX = to[0] - from[0];
  const deltaY = to[1] - from[1];
  const signX = Math.sign(deltaX);
  const signY = Math.sign(deltaY);
  const lengthX = Math.abs(deltaX);
  const lengthY = Math.abs(deltaY);
  const angle = Math.atan2(lengthY, lengthX);
  let [stepX, stepY] = SNAP_DIRECTIONS[0];
  let nearest = Infinity;
  for (const [x, y] of SNAP_DIRECTIONS) {
    const difference = Math.abs(Math.atan2(y, x) - angle);
    if (difference < nearest) {
      nearest = difference;
      stepX = x;
      stepY = y;
    }
  }
  // Steps along the direction closest to `to`.
  let steps = Math.round((stepX * lengthX + stepY * lengthY) / (stepX * stepX + stepY * stepY));
  if (maxX !== undefined && maxY !== undefined) {
    const room = (sign: number, start: number, max: number) => sign > 0 ? max - start : sign < 0 ? start : Infinity;
    if (stepX) { steps = Math.min(steps, Math.floor(room(signX, from[0], maxX) / stepX)); }
    if (stepY) { steps = Math.min(steps, Math.floor(room(signY, from[1], maxY) / stepY)); }
    steps = Math.max(0, steps);
  }
  return [from[0] + signX * stepX * steps, from[1] + signY * stepY * steps];
}
