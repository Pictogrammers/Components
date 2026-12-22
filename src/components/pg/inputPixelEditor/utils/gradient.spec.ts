import { describe, expect, it } from 'vitest';
import {
  areaBounds,
  bayerMatrix,
  brushCells,
  colorAt,
  ditherThreshold,
  fitGradientPoints,
  gradientPosition,
  normalizeGradient,
  remapStops,
  renderGradient,
  snapAngle,
  sortStops,
} from './gradient';

const full = (width: number, height: number) => Array.from({ length: height }, () => new Array(width).fill(1));

describe('bayerMatrix', () => {
  it('builds the 2x2 and 4x4 matrices', () => {
    expect(bayerMatrix(2)).toEqual([[0, 2], [3, 1]]);
    expect(bayerMatrix(4)).toEqual([
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5],
    ]);
  });

  it('uses every value once', () => {
    const values = bayerMatrix(8).flat().sort((a, b) => a - b);
    expect(values).toEqual(Array.from({ length: 64 }, (_, i) => i));
  });
});

describe('ditherThreshold', () => {
  it('is between 0 and 1 and repeats', () => {
    expect(ditherThreshold('bayer2', 0, 0)).toBe(0.125);
    expect(ditherThreshold('bayer2', 2, 2)).toBe(0.125);
    expect(ditherThreshold('bayer2', -1, 0)).toBe(ditherThreshold('bayer2', 1, 0));
    expect(ditherThreshold('none', 3, 7)).toBe(0.5);
  });
});

describe('gradientPosition', () => {
  it('projects onto a linear gradient', () => {
    const gradient = { shape: 'linear' as const, start: [0, 0] as [number, number], end: [4, 0] as [number, number] };
    expect(gradientPosition(gradient, 0, 3)).toBe(0);
    expect(gradientPosition(gradient, 2, 9)).toBe(0.5);
    expect(gradientPosition(gradient, 4, 0)).toBe(1);
    expect(gradientPosition(gradient, 6, 0)).toBe(1.5);
  });

  it('measures the distance for a radial gradient', () => {
    const gradient = { shape: 'radial' as const, start: [2, 2] as [number, number], end: [6, 2] as [number, number] };
    expect(gradientPosition(gradient, 2, 2)).toBe(0);
    expect(gradientPosition(gradient, 2, 4)).toBe(0.5);
  });

  it('handles matching points', () => {
    expect(gradientPosition({ shape: 'linear', start: [1, 1], end: [1, 1] }, 5, 5)).toBe(0);
    expect(gradientPosition({ shape: 'radial', start: [1, 1], end: [1, 1] }, 1, 1)).toBe(0);
    expect(gradientPosition({ shape: 'radial', start: [1, 1], end: [1, 1] }, 2, 1)).toBe(1);
  });
});

describe('colorAt', () => {
  const stops = sortStops([{ offset: 1, color: 2 }, { offset: 0, color: 1 }]);

  it('uses the end colors past the stops', () => {
    expect(colorAt(stops, 'bayer4', -1, 0, 0)).toBe(1);
    expect(colorAt(stops, 'bayer4', 2, 0, 0)).toBe(2);
  });

  it('mixes colors by the share between stops', () => {
    const count = (t: number) => {
      let next = 0;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          if (colorAt(stops, 'bayer4', t, x, y) === 2) { next++; }
        }
      }
      return next;
    };
    expect(count(0)).toBe(0);
    expect(count(0.25)).toBe(4);
    expect(count(0.5)).toBe(8);
    expect(count(0.999)).toBe(16);
  });

  it('makes hard bands without dither', () => {
    expect(colorAt(stops, 'none', 0.49, 0, 0)).toBe(1);
    expect(colorAt(stops, 'none', 0.51, 0, 0)).toBe(2);
  });

  it('skips stops sharing an offset', () => {
    const sharp = sortStops([{ offset: 0, color: 1 }, { offset: 0.5, color: 2 }, { offset: 0.5, color: 3 }, { offset: 1, color: 3 }]);
    expect(colorAt(sharp, 'none', 0.5, 0, 0)).toBe(3);
  });
});

describe('renderGradient', () => {
  it('only fills the area', () => {
    const area = [[1, 1, 0], [0, 1, 1]];
    const grid = renderGradient({
      shape: 'linear',
      start: [0, 0],
      end: [2, 0],
      stops: [{ offset: 0, color: 1 }, { offset: 1, color: 2 }],
      dither: 'none',
    }, area, 3, 2);
    // Cell centers 0.5, 1.5 and 2.5 along the 0 to 2 line.
    expect(grid).toEqual([[1, 2, 0], [0, 2, 2]]);
  });

  it('dithers a ramp', () => {
    const grid = renderGradient({
      shape: 'linear',
      start: [0, 0],
      end: [8, 0],
      stops: [{ offset: 0, color: 1 }, { offset: 1, color: 2 }],
      dither: 'bayer2',
    }, full(9, 2), 9, 2);
    expect(grid[0][0]).toBe(1);
    expect(grid[0][8]).toBe(2);
    const middle = [grid[0][4], grid[0][5], grid[1][4], grid[1][5]];
    expect(middle).toContain(1);
    expect(middle).toContain(2);
  });
});

describe('brushCells', () => {
  it('grows from a cell to a circle', () => {
    expect(brushCells(1, 'circle')).toEqual([[0, 0]]);
    expect(brushCells(2, 'circle')).toHaveLength(4);
    expect(brushCells(3, 'circle')).toEqual([[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]);
    expect(brushCells(5, 'circle')).toHaveLength(21);
    const seven = brushCells(7, 'circle');
    expect(seven).toContainEqual([3, 0]);
    expect(seven).not.toContainEqual([3, 3]);
  });

  it('fills its box when square, the default', () => {
    expect(brushCells(1)).toEqual([[0, 0]]);
    expect(brushCells(3)).toHaveLength(9);
    expect(brushCells(3)).toContainEqual([-1, -1]);
    expect(brushCells(3)).toContainEqual([1, 1]);
    // Even sizes reach a cell further right and down.
    const four = brushCells(4, 'square');
    expect(four).toHaveLength(16);
    expect(four).toContainEqual([-1, -1]);
    expect(four).toContainEqual([2, 2]);
    expect(four).not.toContainEqual([-2, 0]);
  });
});

describe('areaBounds and fitGradientPoints', () => {
  const area = [
    [0, 0, 0, 0, 0],
    [0, 1, 1, 1, 0],
    [0, 1, 1, 1, 0],
    [0, 0, 0, 0, 0],
  ];

  it('finds the bounds', () => {
    expect(areaBounds(area)).toEqual({ minX: 1, minY: 1, maxX: 3, maxY: 2 });
    expect(areaBounds([[0]])).toBeNull();
  });

  it('spans the area, on its grid lines', () => {
    expect(fitGradientPoints('linear', area)).toEqual({ start: [1, 2], end: [4, 2] });
    expect(fitGradientPoints('radial', area)).toEqual({ start: [3, 2], end: [4, 2] });
    expect(fitGradientPoints('linear', [[1], [1], [1]])).toEqual({ start: [1, 0], end: [1, 3] });
    expect(fitGradientPoints('linear', [[0]])).toBeNull();
  });
});

describe('snapAngle', () => {
  it('locks to horizontal, vertical and 45° lines', () => {
    expect(snapAngle([5, 5], [12, 6])).toEqual([12, 5]);
    expect(snapAngle([5, 5], [6, -4])).toEqual([5, -4]);
    expect(snapAngle([5, 5], [9, 8])).toEqual([9, 9]);
    expect(snapAngle([5, 5], [1, 9])).toEqual([1, 9]);
    expect(snapAngle([5, 5], [2, 2])).toEqual([2, 2]);
    expect(snapAngle([5, 5], [5, 5])).toEqual([5, 5]);
  });

  it('locks to 2:1 and 1:2 lines in whole steps', () => {
    expect(snapAngle([5, 5], [11, 8])).toEqual([11, 8]);
    expect(snapAngle([5, 5], [12, 7])).toEqual([11, 8]);
    expect(snapAngle([5, 5], [-4, 1])).toEqual([-3, 1]);
    expect(snapAngle([5, 5], [3, 1])).toEqual([3, 1]);
    expect(snapAngle([5, 5], [6, 8])).toEqual([6, 7]);
  });

  it('stays on the line within the bounds', () => {
    expect(snapAngle([5, 5], [20, 19], 10, 8)).toEqual([8, 8]);
    expect(snapAngle([5, 5], [20, 5], 10, 8)).toEqual([10, 5]);
    expect(snapAngle([5, 5], [-3, -3], 10, 8)).toEqual([0, 0]);
    expect(snapAngle([0, 0], [20, 10], 10, 8)).toEqual([10, 5]);
  });
});

describe('normalizeGradient and remapStops', () => {
  it('fills in defaults', () => {
    expect(normalizeGradient({ start: [1.4, 2], stops: [{ offset: 2, color: 3 }] })).toEqual({
      shape: 'linear',
      start: [1, 2],
      end: [0, 0],
      stops: [{ offset: 1, color: 3 }],
      dither: 'bayer4',
    });
    expect(normalizeGradient(null).stops).toHaveLength(2);
  });

  it('remaps colors, removed ones transparent', () => {
    expect(remapStops([{ offset: 0, color: 2 }, { offset: 1, color: 3 }], (color) => color === 2 ? -1 : color - 1))
      .toEqual([{ offset: 0, color: 0 }, { offset: 1, color: 2 }]);
  });
});
