import { describe, expect, it } from 'vitest';
import {
  fitPatternOffset,
  normalizePattern,
  normalizeTile,
  remapTile,
  renderPattern,
} from './pattern';

const full = (width: number, height: number) => Array.from({ length: height }, () => new Array(width).fill(1));

describe('normalizeTile', () => {
  it('makes rows as long as the first and cells whole colors', () => {
    expect(normalizeTile([[1, 2, 3], [4], [1.5, -1, 'x']])).toEqual([[1, 2, 3], [4, 0, 0], [0, 0, 0]]);
  });

  it('is empty for anything else', () => {
    expect(normalizeTile(null)).toEqual([]);
    expect(normalizeTile([])).toEqual([]);
    expect(normalizeTile([[]])).toEqual([]);
    expect(normalizeTile('tile')).toEqual([]);
  });
});

describe('normalizePattern', () => {
  it('fills in defaults', () => {
    expect(normalizePattern({})).toEqual({ tile: [], offset: [0, 0], source: '' });
    expect(normalizePattern(null)).toEqual({ tile: [], offset: [0, 0], source: '' });
  });

  it('rounds the offset and keeps the source', () => {
    expect(normalizePattern({ tile: [[1]], offset: [1.4, 2.6], source: 'frame' }))
      .toEqual({ tile: [[1]], offset: [1, 3], source: 'frame' });
  });
});

describe('renderPattern', () => {
  const tile = [[1, 2], [3, 0]];

  it('repeats the tile from 0, 0', () => {
    expect(renderPattern({ tile, offset: [0, 0], source: '' }, full(5, 3), 5, 3)).toEqual([
      [1, 2, 1, 2, 1],
      [3, 0, 3, 0, 3],
      [1, 2, 1, 2, 1],
    ]);
  });

  it('repeats the tile around its offset, before it too', () => {
    expect(renderPattern({ tile, offset: [1, 1], source: '' }, full(4, 3), 4, 3)).toEqual([
      [0, 3, 0, 3],
      [2, 1, 2, 1],
      [0, 3, 0, 3],
    ]);
  });

  it('only fills the area', () => {
    const area = [[1, 0, 1], [0, 1, 0]];
    expect(renderPattern({ tile: [[4]], offset: [0, 0], source: '' }, area, 3, 2)).toEqual([
      [4, 0, 4],
      [0, 4, 0],
    ]);
  });

  it('draws nothing with an empty tile', () => {
    expect(renderPattern({ tile: [], offset: [0, 0], source: '' }, full(2, 2), 2, 2)).toEqual([[0, 0], [0, 0]]);
  });
});

describe('fitPatternOffset', () => {
  it('is the top left of the area', () => {
    expect(fitPatternOffset([[0, 0, 0], [0, 0, 1], [0, 1, 1]])).toEqual([1, 1]);
  });

  it('is null for an empty area', () => {
    expect(fitPatternOffset([[0, 0], [0, 0]])).toBeNull();
  });
});

describe('remapTile', () => {
  it('maps colors, removed ones transparent', () => {
    expect(remapTile([[1, 2], [3, 0]], (color) => color === 2 ? -1 : color > 2 ? color - 1 : color))
      .toEqual([[1, 0], [2, 0]]);
  });
});
