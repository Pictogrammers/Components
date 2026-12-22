import { describe, expect, it } from 'vitest';
import {
  getGuideMax,
  getGuideOffset,
  getGuidePosition,
  gridLineToPixel,
  normalizeGuides,
  normalizeNamedLines,
  pixelToGridLine,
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

  it('maps grid lines to the gap between cells and back', () => {
    // size 10 + 1px gap: line 3 is the gap at pixel 32.
    expect(gridLineToPixel(3, 10, 1)).toBe(32.5);
    expect(pixelToGridLine(32, 10, 1)).toBe(3);
    expect(pixelToGridLine(27, 10, 1)).toBe(3);
    expect(pixelToGridLine(26, 10, 1)).toBe(2);
    expect(pixelToGridLine(-20, 10, 1)).toBe(-2);
  });
});
