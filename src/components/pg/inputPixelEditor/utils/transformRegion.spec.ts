import { describe, expect, it } from 'vitest';
import {
  flipHorizontalMap,
  flipVerticalMap,
  getRegionBounds,
  getSymmetryPoints,
  rotateMap,
  transformGrid,
  translateMap,
  RegionPoint,
} from './transformRegion';

function allPoints(grid: number[][]) {
  const points: RegionPoint[] = [];
  grid.forEach((row, y) => row.forEach((_, x) => points.push([x, y])));
  return points;
}

describe('transformRegion', () => {
  const grid = [
    [1, 2, 0],
    [0, 3, 0],
    [0, 0, 0],
  ];

  it('flips the whole grid horizontally', () => {
    const region = allPoints(grid);
    expect(transformGrid(grid, region, flipHorizontalMap(getRegionBounds(region)))).toEqual([
      [0, 2, 1],
      [0, 3, 0],
      [0, 0, 0],
    ]);
  });

  it('flips the whole grid vertically', () => {
    const region = allPoints(grid);
    expect(transformGrid(grid, region, flipVerticalMap(getRegionBounds(region)))).toEqual([
      [0, 0, 0],
      [0, 3, 0],
      [1, 2, 0],
    ]);
  });

  it('rotates clockwise and back', () => {
    const region = allPoints(grid);
    const bounds = getRegionBounds(region);
    const turned = transformGrid(grid, region, rotateMap(bounds));
    expect(turned).toEqual([
      [0, 0, 1],
      [0, 3, 2],
      [0, 0, 0],
    ]);
    expect(transformGrid(turned, region, rotateMap(bounds, true))).toEqual(grid);
  });

  it('rotates a non-square region around its center', () => {
    const line = [
      [0, 0, 0],
      [4, 5, 6],
      [0, 0, 0],
    ];
    const region: RegionPoint[] = [[0, 1], [1, 1], [2, 1]];
    expect(transformGrid(line, region, rotateMap(getRegionBounds(region)))).toEqual([
      [0, 4, 0],
      [0, 5, 0],
      [0, 6, 0],
    ]);
  });

  it('only moves the region and keeps what empty pixels land on', () => {
    const region: RegionPoint[] = [[0, 0], [1, 0]];
    expect(transformGrid(grid, region, translateMap(1, 1))).toEqual([
      [0, 0, 0],
      [0, 1, 2],
      [0, 0, 0],
    ]);
    // [1, 1] (3) is covered by 1; the empty [0, 1] does not erase anything.
    const withEmpty: RegionPoint[] = [[0, 0], [0, 1]];
    expect(transformGrid(grid, withEmpty, translateMap(1, 0))).toEqual([
      [0, 1, 0],
      [0, 3, 0],
      [0, 0, 0],
    ]);
  });

  it('drops pixels moved off the grid', () => {
    const region = allPoints(grid);
    expect(transformGrid(grid, region, translateMap(-1, 0))).toEqual([
      [2, 0, 0],
      [3, 0, 0],
      [0, 0, 0],
    ]);
  });

  it('mirrors points without duplicates', () => {
    expect(getSymmetryPoints(0, 0, 4, 4, 'none')).toEqual([[0, 0]]);
    expect(getSymmetryPoints(0, 1, 4, 4, 'horizontal')).toEqual([[0, 1], [3, 1]]);
    expect(getSymmetryPoints(0, 1, 4, 4, 'vertical')).toEqual([[0, 1], [0, 2]]);
    expect(getSymmetryPoints(0, 0, 4, 4, 'both')).toEqual([[0, 0], [3, 0], [0, 3], [3, 3]]);
    // Center column of an odd width mirrors onto itself.
    expect(getSymmetryPoints(2, 0, 5, 5, 'horizontal')).toEqual([[2, 0]]);
  });
});
