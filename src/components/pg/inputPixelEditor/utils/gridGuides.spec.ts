import { describe, expect, it } from 'vitest';
import {
  clampNamedLine,
  getGuideMax,
  getNamedLineMax,
  getGuideOffset,
  getGuidePosition,
  gridLineToPixel,
  normalizeGuides,
  normalizeNamedLines,
  namedLineText,
  pixelToGridLine,
  stackHandles,
} from './gridGuides';

describe('gridGuides', () => {
  it('positions guides from their edge', () => {
    expect(getGuidePosition({ edge: 'top', offset: 2 }, 10, 12)).toBe(2);
    expect(getGuidePosition({ edge: 'bottom', offset: 2 }, 10, 12)).toBe(10);
    expect(getGuidePosition({ edge: 'left', offset: 3 }, 10, 12)).toBe(3);
    expect(getGuidePosition({ edge: 'right', offset: 3 }, 10, 12)).toBe(7);
  });

  it('keeps the distance to the edge when resized', () => {
    const guide = { edge: 'bottom' as const, offset: 2 };
    expect(getGuidePosition(guide, 10, 12)).toBe(10);
    expect(getGuidePosition(guide, 10, 20)).toBe(18);
  });

  it('converts positions back to offsets', () => {
    expect(getGuideOffset('top', 4, 10, 12)).toBe(4);
    expect(getGuideOffset('bottom', 4, 10, 12)).toBe(8);
    expect(getGuideOffset('left', 4, 10, 12)).toBe(4);
    expect(getGuideOffset('right', 4, 10, 12)).toBe(6);
  });

  it('limits guides by their axis', () => {
    expect(getGuideMax({ edge: 'top', offset: 0 }, 10, 12)).toBe(12);
    expect(getGuideMax({ edge: 'right', offset: 0 }, 10, 12)).toBe(10);
  });

  it('drops invalid guides and copies the rest', () => {
    const guide = { edge: 'left', offset: 1, extra: true };
    const result = normalizeGuides([guide, { edge: 'middle', offset: 1 }, { edge: 'top', offset: 1.5 }, null]);
    expect(result).toEqual([{ edge: 'left', offset: 1 }]);
    expect(result[0]).not.toBe(guide);
    expect(normalizeGuides('nope')).toEqual([]);
  });

  it('keeps slice only when true', () => {
    expect(normalizeGuides([
      { edge: 'top', offset: 2, slice: true },
      { edge: 'left', offset: 3, slice: false },
      { edge: 'right', offset: 1, slice: 'yes' },
    ])).toEqual([
      { edge: 'top', offset: 2, slice: true },
      { edge: 'left', offset: 3 },
      { edge: 'right', offset: 1 },
    ]);
  });

  it('drops invalid named lines and defaults the label', () => {
    expect(normalizeNamedLines([
      { name: 'baseline', value: 10 },
      { name: 'cap', label: 'Cap Height', value: 2, color: 'red' },
      { name: '', value: 1 },
      { name: 'x', value: '3' },
    ])).toEqual([
      { name: 'baseline', label: 'baseline', value: 10 },
      { name: 'cap', label: 'Cap Height', value: 2, color: 'red' },
    ]);
  });

  it('keeps vertical only when true, and whole number limits', () => {
    expect(normalizeNamedLines([
      { name: 'origin', value: 2, vertical: true, min: 0, max: 8 },
      { name: 'advance', value: 6, vertical: 'yes', min: 1.5, from: 2 },
      { name: 'baseline', value: 10, vertical: false, max: '4' },
    ])).toEqual([
      { name: 'origin', label: 'origin', value: 2, vertical: true, min: 0, max: 8 },
      { name: 'advance', label: 'advance', value: 6, from: 2 },
      { name: 'baseline', label: 'baseline', value: 10 },
    ]);
  });

  it('keeps named lines in the canvas, along their own axis', () => {
    const baseline = { name: 'baseline', value: 0 };
    const advance = { name: 'advance', value: 0, vertical: true };
    // 10 wide, 12 tall.
    expect(clampNamedLine(baseline, 20, 10, 12)).toBe(12);
    expect(clampNamedLine(advance, 20, 10, 12)).toBe(10);
    expect(clampNamedLine(advance, -3, 10, 12)).toBe(0);
  });

  it('keeps named lines within their min and max, min first', () => {
    const line = { name: 'advance', value: 0, vertical: true, min: 3, max: 7 };
    expect(clampNamedLine(line, 1, 10, 12)).toBe(3);
    expect(clampNamedLine(line, 9, 10, 12)).toBe(7);
    expect(clampNamedLine(line, 5, 10, 12)).toBe(5);
    // A min past max wins.
    expect(clampNamedLine({ ...line, min: 8, max: 6 }, 7, 10, 12)).toBe(8);
  });

  it('lets a named line with a max past the edge out past the canvas, shown there', () => {
    const line = { name: 'advance', value: 0, vertical: true, max: 40 };
    expect(clampNamedLine(line, 30, 10, 12)).toBe(30);
    expect(clampNamedLine(line, 50, 10, 12)).toBe(40);
    expect(getNamedLineMax(line, 10, 12)).toBe(40);
    // A max inside the canvas still shows lines set past it.
    expect(getNamedLineMax({ ...line, max: 6 }, 10, 12)).toBe(10);
    expect(getNamedLineMax({ name: 'baseline', value: 0 }, 10, 12)).toBe(12);
  });

  it('shows a named line as its distance from `from`', () => {
    expect(namedLineText({ name: 'baseline', value: 10 })).toBe('10');
    expect(namedLineText({ name: 'advance', value: 9, vertical: true, from: 3 })).toBe('6');
  });

  it('stacks handles that would overlap, in order along the edge', () => {
    // Given out of order: 0-10 and 20-30 fit in one row, 5-15 doesn't.
    const { rows, offsets, total } = stackHandles([
      { start: 20, end: 30, size: 8 },
      { start: 5, end: 15, size: 12 },
      { start: 0, end: 10, size: 10 },
    ], 2);
    expect(rows).toEqual([0, 1, 0]);
    expect(offsets).toEqual([0, 12]);
    expect(total).toBe(26);
    expect(stackHandles([], 2)).toEqual({ rows: [], offsets: [], total: 0 });
  });

  it('maps grid lines to the gap between cells and back', () => {
    // size 10 + 1px gap: line 3 is the gap at pixel 32.
    expect(gridLineToPixel(3, 10, 1)).toBe(32.5);
    expect(pixelToGridLine(32, 10, 1)).toBe(3);
    expect(pixelToGridLine(27, 10, 1)).toBe(3);
    expect(pixelToGridLine(26, 10, 1)).toBe(2);
    expect(pixelToGridLine(-20, 10, 1)).toBe(-2);
  });
});
