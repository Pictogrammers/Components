import { describe, expect, it } from 'vitest';

import { isPixelPerfectCorner, strokeCells } from './pixelPerfect';

describe('isPixelPerfectCorner', () => {
  it('finds the corner of an L', () => {
    expect(isPixelPerfectCorner({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 })).toBe(true);
    expect(isPixelPerfectCorner({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 })).toBe(true);
    expect(isPixelPerfectCorner({ x: 2, y: 2 }, { x: 2, y: 1 }, { x: 1, y: 1 })).toBe(true);
  });

  it('keeps straight runs and diagonals', () => {
    expect(isPixelPerfectCorner({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 })).toBe(false);
    expect(isPixelPerfectCorner({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 })).toBe(false);
    // Turning back on itself
    expect(isPixelPerfectCorner({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 })).toBe(false);
    // A corner with the ends two apart
    expect(isPixelPerfectCorner({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 2 })).toBe(false);
  });
});

describe('strokeCells', () => {
  it('fills the cells between two points, the start left out', () => {
    expect(strokeCells(0, 0, 3, 0)).toEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }]);
    expect(strokeCells(0, 0, 2, 2)).toEqual([{ x: 1, y: 1 }, { x: 2, y: 2 }]);
    expect(strokeCells(3, 1, 0, 0).at(-1)).toEqual({ x: 0, y: 0 });
  });

  it('is empty for the same cell', () => {
    expect(strokeCells(4, 4, 4, 4)).toEqual([]);
  });

  it('steps to touching cells only', () => {
    const cells = strokeCells(0, 0, 7, 3);
    let previous = { x: 0, y: 0 };
    cells.forEach((cell) => {
      expect(Math.max(Math.abs(cell.x - previous.x), Math.abs(cell.y - previous.y))).toBe(1);
      previous = cell;
    });
  });
});
