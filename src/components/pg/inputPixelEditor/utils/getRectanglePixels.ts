import { Bounds } from './constants';

/**
 * Filled rectangle between two corners.
 * @param bounds Only return pixels inside, see Bounds
 */
export default function getRectanglePixels(x0: number, y0: number, x1: number, y1: number, bounds?: Bounds) {
  const pixels: { x: number, y: number }[] = [];
  let minX = Math.min(x0, x1);
  let minY = Math.min(y0, y1);
  let maxX = Math.max(x0, x1);
  let maxY = Math.max(y0, y1);
  if (bounds) {
    minX = Math.max(minX, 0);
    minY = Math.max(minY, 0);
    maxX = Math.min(maxX, bounds.width - 1);
    maxY = Math.min(maxY, bounds.height - 1);
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      pixels.push({ x, y });
    }
  }

  return pixels;
}
