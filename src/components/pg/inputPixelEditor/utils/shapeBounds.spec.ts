import { describe, expect, it } from 'vitest';
import { Bounds, Pixel, clipPixels } from './constants';
import getRectanglePixels from './getRectanglePixels';
import getEllipsePixels from './getEllipsePixels';
import getEllipseOutlinePixels from './getEllipseOutlinePixels';
import getLassoPixels from './getLassoPixels';

const bounds: Bounds = { width: 8, height: 6 };

const toSet = (pixels: Pixel[]) => new Set(pixels.map(({ x, y }) => `${x},${y}`));

// Start on the canvas, end inside or past each edge and corner.
const drags: [number, number, number, number][] = [
  [2, 2, 5, 4],
  [3, 3, -6, 2],
  [3, 3, 14, 2],
  [3, 3, 2, -9],
  [3, 3, 2, 11],
  [3, 3, -7, -7],
  [3, 3, 13, 13],
  [0, 0, -5, -5],
  [7, 5, 20, 12],
  [4, 2, 4, 2],
];

const shapes = {
  getRectanglePixels,
  getEllipsePixels,
  getEllipseOutlinePixels,
};

describe('shape utils with bounds', () => {
  for (const [name, getPixels] of Object.entries(shapes)) {
    it(`${name} only returns the pixels inside`, () => {
      for (const [x0, y0, x1, y1] of drags) {
        const clipped = getPixels(x0, y0, x1, y1, bounds);
        expect(toSet(clipped)).toEqual(toSet(clipPixels(getPixels(x0, y0, x1, y1), bounds)));
        expect(clipPixels(clipped, bounds)).toHaveLength(clipped.length);
      }
    });
  }

  it('getLassoPixels only returns the pixels inside', () => {
    const paths: [number, number][][] = [
      [[2, 2], [12, 1], [10, 9], [-4, 7]],
      [[1, 1], [-5, -5], [6, -3], [4, 4]],
      [[3, 3], [5, 3], [4, 5]],
    ];
    for (const path of paths) {
      const clipped = getLassoPixels(path, bounds);
      expect(toSet(clipped)).toEqual(toSet(clipPixels(getLassoPixels(path), bounds)));
      expect(clipPixels(clipped, bounds)).toHaveLength(clipped.length);
    }
  });

  it('is unchanged without bounds', () => {
    expect(getRectanglePixels(-1, -1, 1, 0)).toHaveLength(6);
    expect(clipPixels([{ x: -1, y: 0 }])).toEqual([{ x: -1, y: 0 }]);
  });
});
