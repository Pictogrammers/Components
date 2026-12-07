export type RegionPoint = [number, number];
export type RegionMap = (x: number, y: number) => RegionPoint;

export interface RegionBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Bounding box of a list of points.
 */
export function getRegionBounds(region: RegionPoint[]): RegionBounds {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  region.forEach(([x, y]) => {
    if (x < minX) { minX = x; }
    if (y < minY) { minY = y; }
    if (x > maxX) { maxX = x; }
    if (y > maxY) { maxY = y; }
  });
  return { minX, minY, maxX, maxY };
}

/**
 * Mirror left to right within the bounds.
 */
export function flipHorizontalMap({ minX, maxX }: RegionBounds): RegionMap {
  return (x, y) => [minX + maxX - x, y];
}

/**
 * Mirror top to bottom within the bounds.
 */
export function flipVerticalMap({ minY, maxY }: RegionBounds): RegionMap {
  return (x, y) => [x, minY + maxY - y];
}

/**
 * Turn 90° around the center of the bounds. When width and height differ
 * by an odd number the result lands half a pixel up/left of true center.
 */
export function rotateMap({ minX, minY, maxX, maxY }: RegionBounds, counterClockwise = false): RegionMap {
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  // Rotated bounds are height x width around the same center.
  const newMinX = Math.floor(minX + (width - height) / 2);
  const newMinY = Math.floor(minY + (height - width) / 2);
  if (counterClockwise) {
    return (x, y) => [newMinX + (y - minY), newMinY + (maxX - x)];
  }
  return (x, y) => [newMinX + (maxY - y), newMinY + (x - minX)];
}

export function translateMap(deltaX: number, deltaY: number): RegionMap {
  return (x, y) => [x + deltaX, y + deltaY];
}

/**
 * A copy of `grid` with the pixels in `region` moved by `map`. The region
 * is cleared first, empty (0) pixels never cover what they land on, and
 * pixels mapped outside the grid are dropped.
 * @param grid 2d color index grid
 * @param region Pixels to move
 * @param map New position of each pixel
 */
export function transformGrid(grid: number[][], region: RegionPoint[], map: RegionMap) {
  const height = grid.length;
  const width = height ? grid[0].length : 0;
  const next = grid.map((row) => row.slice());
  region.forEach(([x, y]) => {
    next[y][x] = 0;
  });
  region.forEach(([x, y]) => {
    const color = grid[y][x];
    if (color === 0) { return; }
    const [newX, newY] = map(x, y);
    if (newX < 0 || newX >= width || newY < 0 || newY >= height) { return; }
    next[newY][newX] = color;
  });
  return next;
}

/**
 * Mirrored copies of a point, including the point itself, without
 * duplicates.
 * @param mode `horizontal` mirrors left/right, `vertical` top/bottom
 */
export function getSymmetryPoints(x: number, y: number, width: number, height: number, mode: string): RegionPoint[] {
  const points: RegionPoint[] = [[x, y]];
  const mirrorX = width - 1 - x;
  const mirrorY = height - 1 - y;
  if (mode === 'horizontal' || mode === 'both') {
    points.push([mirrorX, y]);
  }
  if (mode === 'vertical' || mode === 'both') {
    points.push([x, mirrorY]);
  }
  if (mode === 'both') {
    points.push([mirrorX, mirrorY]);
  }
  const seen = new Set<string>();
  return points.filter(([px, py]) => {
    const key = `${px},${py}`;
    if (seen.has(key)) { return false; }
    seen.add(key);
    return true;
  });
}
