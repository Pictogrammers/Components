import { describe, expect, it } from 'vitest';
import {
  clampReferenceBox,
  fitAxisSize,
  mapAxis,
  normalizeReference,
  normalizeSliceLines,
  referenceAxis,
  renderReference,
  slicesFromGuides,
} from './reference';

// A 5x5 border: corners 1, edges 2, center 3. Sliced at 1 and 4 both ways
// (a 9 slice with 1 pixel corners).
const BORDER = [
  [1, 2, 2, 2, 1],
  [2, 3, 3, 3, 2],
  [2, 3, 3, 3, 2],
  [2, 3, 3, 3, 2],
  [1, 2, 2, 2, 1],
];
const NINE = { x: [1, 4], y: [1, 4] };

describe('reference', () => {
  it('keeps slice lines inside the tile, sorted, once', () => {
    expect(normalizeSliceLines([4, 0, 2, 2, 5, 1.5, -1, 'x'], 5)).toEqual([2, 4]);
    expect(normalizeSliceLines(null, 5)).toEqual([]);
  });

  it('locks an axis without slice lines to the tile size', () => {
    const axis = referenceAxis(6, []);
    expect(axis.locked).toBe(true);
    expect(fitAxisSize(axis, 20)).toBe(6);
    expect(fitAxisSize(axis, 1)).toBe(6);
  });

  it('fixes the parts outside the slice lines and repeats the middle', () => {
    const axis = referenceAxis(5, [1, 4]);
    expect(axis).toMatchObject({ locked: false, start: 1, end: 1, middle: 1, repeat: 3, min: 2 });
    // Box 9 long: 1 fixed, 7 repeating 1,2,3, 1 fixed.
    expect(Array.from({ length: 9 }, (_, i) => mapAxis(axis, i, 9))).toEqual([0, 1, 2, 3, 1, 2, 3, 1, 4]);
    // Box as small as the fixed parts.
    expect(Array.from({ length: 2 }, (_, i) => mapAxis(axis, i, 2))).toEqual([0, 4]);
  });

  it('repeats everything after a single slice line', () => {
    const axis = referenceAxis(4, [1]);
    expect(axis).toMatchObject({ start: 1, end: 0, middle: 1, repeat: 3, min: 1 });
    expect(Array.from({ length: 6 }, (_, i) => mapAxis(axis, i, 6))).toEqual([0, 1, 2, 3, 1, 2]);
  });

  it('repeats everything between the first and last of several lines', () => {
    const axis = referenceAxis(8, [2, 3, 6]);
    expect(axis).toMatchObject({ start: 2, end: 2, middle: 2, repeat: 4, min: 4 });
  });

  it('stops at the fixed parts when made smaller', () => {
    const axis = referenceAxis(5, [2, 4]);
    expect(fitAxisSize(axis, 1)).toBe(3);
    expect(fitAxisSize(axis, 3)).toBe(3);
    expect(fitAxisSize(axis, 12)).toBe(12);
  });

  it('draws the tile at its size where it is placed', () => {
    const reference = normalizeReference({ tile: [[1, 0], [0, 2]], x: 1, y: 1 });
    expect(reference).toMatchObject({ x: 1, y: 1, width: 2, height: 2 });
    expect(renderReference(reference, 4, 3)).toEqual([
      [0, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 2, 0],
    ]);
  });

  it('stretches a 9 slice: corners kept, edges and center repeated', () => {
    const reference = normalizeReference({ tile: BORDER, slices: NINE, x: 0, y: 0, width: 7, height: 6 });
    expect(renderReference(reference, 7, 6)).toEqual([
      [1, 2, 2, 2, 2, 2, 1],
      [2, 3, 3, 3, 3, 3, 2],
      [2, 3, 3, 3, 3, 3, 2],
      [2, 3, 3, 3, 3, 3, 2],
      [2, 3, 3, 3, 3, 3, 2],
      [1, 2, 2, 2, 2, 2, 1],
    ]);
  });

  it('repeats the middle in order, starting after the fixed part', () => {
    const tile = [[1, 2, 3, 4, 5]];
    const reference = normalizeReference({ tile, slices: { x: [1, 4], y: [] }, width: 9 });
    expect(renderReference(reference, 9, 1)).toEqual([[1, 2, 3, 4, 2, 3, 4, 2, 5]]);
  });

  it('keeps a locked axis at the tile size whatever is asked', () => {
    const reference = normalizeReference({ tile: BORDER, slices: { x: [1, 4], y: [] }, width: 8, height: 20 });
    expect(reference.width).toBe(8);
    expect(reference.height).toBe(5);
  });

  it('clips at the canvas edges', () => {
    const reference = normalizeReference({ tile: BORDER, x: -3, y: 3 });
    expect(renderReference(reference, 3, 5)).toEqual([
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [2, 1, 0],
      [3, 2, 0],
    ]);
  });

  it('draws nothing for an empty tile', () => {
    expect(renderReference(normalizeReference({ x: 0, y: 0 }), 2, 2)).toEqual([[0, 0], [0, 0]]);
  });

  it('normalizes a ragged tile and bad values', () => {
    const reference = normalizeReference({
      tile: [[1, 2, 3], [4], [-1, 1.5, 2]] as any,
      slices: { x: [0, 1, 9], y: [1] },
      x: 1.6 as any,
      y: 'a' as any,
      width: 2,
    });
    expect(reference.tile).toEqual([[1, 2, 3], [4, 0, 0], [0, 0, 2]]);
    expect(reference.slices).toEqual({ x: [1], y: [1] });
    expect(reference).toMatchObject({ x: 2, y: 0, width: 2, height: 3, source: '' });
  });

  it('keeps at least one cell on the canvas', () => {
    expect(clampReferenceBox({ x: -10, y: 20, width: 4, height: 3 }, 8, 8))
      .toEqual({ x: -3, y: 7, width: 4, height: 3 });
    expect(clampReferenceBox({ x: 2, y: 2, width: 4, height: 3 }, 8, 8))
      .toEqual({ x: 2, y: 2, width: 4, height: 3 });
  });

  it('reads slice lines from slice guides only', () => {
    expect(slicesFromGuides([
      { edge: 'left', offset: 2, slice: true },
      { edge: 'right', offset: 2, slice: true },
      { edge: 'top', offset: 3, slice: true },
      { edge: 'bottom', offset: 1 },
      { edge: 'left', offset: 12, slice: true },
    ], 10, 8)).toEqual({ x: [2, 8], y: [3] });
  });
});
