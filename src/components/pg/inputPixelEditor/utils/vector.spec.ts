import { describe, expect, it } from 'vitest';
import getEllipsePixels from './getEllipsePixels';
import getEllipseOutlinePixels from './getEllipseOutlinePixels';
import getRectangleOutlinePixels from './getRectangleOutlinePixels';
import { isPixelPerfectCorner } from './pixelPerfect';
import {
  defaultOrigin,
  shapeOrigin,
  withOrigin,
  DEFAULT_VECTOR_OPTIONS,
  VectorNode,
  VectorParametric,
  VectorPath,
  VectorShape,
  clampNodesMove,
  clampShapeMove,
  cloneShape,
  vectorArea,
  cloneVector,
  gearHole,
  insertNode,
  isClosedShape,
  maxRectangleRadius,
  moveHandle,
  moveNode,
  reversePath,
  roundPath,
  moveNodes,
  nearestOnPath,
  normalizeShape,
  normalizeShapeOptions,
  normalizeVector,
  pathCells,
  rectanglePath,
  rectangleRadius,
  removeNode,
  placeShape,
  removeNodes,
  renderVector,
  shapeAspect,
  shapeBounds,
  shapeCells,
  shapeFillCells,
  shapeFrame,
  shapeOptions,
  shapeOutline,
  shapePathData,
  snapAnchor,
  snapHandle,
  snapVectorAngle,
  toggleSmooth,
  toolShape,
  translateShape,
  vectorBounds,
  vectorFillCells,
  vectorNudge,
  vectorStrokeCells,
  withBox,
} from './vector';

const path = (nodes: VectorNode[], closed = false): VectorPath => ({ type: 'path', nodes, closed });
const keys = (cells: { x: number, y: number }[]) => [...new Set(cells.map(({ x, y }) => `${x},${y}`))].sort();
const touching = (a: { x: number, y: number }, b: { x: number, y: number }) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) === 1;

// A circle of radius r around (cx, cy) as four smooth curves.
const circlePath = (cx: number, cy: number, r: number): VectorPath => {
  const k = snapHandle(0.5523 * r);
  return path([
    { point: [cx, cy - r], in: [cx - k, cy - r], out: [cx + k, cy - r], smooth: true },
    { point: [cx + r, cy], in: [cx + r, cy - k], out: [cx + r, cy + k], smooth: true },
    { point: [cx, cy + r], in: [cx + k, cy + r], out: [cx - k, cy + r], smooth: true },
    { point: [cx - r, cy], in: [cx - r, cy + k], out: [cx - r, cy - k], smooth: true },
  ], true);
};

const reversed = (shape: VectorPath): VectorPath => path([...shape.nodes].reverse().map((node) => ({
  point: node.point,
  ...(node.out ? { in: node.out } : {}),
  ...(node.in ? { out: node.in } : {}),
})), shape.closed);

describe('snapping', () => {
  it('puts anchors on pixels and handles on quarter pixels', () => {
    expect(snapAnchor(2.4)).toBe(2);
    expect(snapAnchor(-0.4)).toBe(0);
    expect(snapHandle(2.13)).toBe(2.25);
    expect(snapHandle(-0.1)).toBe(0);
  });
});

describe('normalizeVector', () => {
  it('fills in defaults', () => {
    expect(normalizeVector(null)).toEqual({
      shape: { type: 'path', nodes: [], closed: false }, stroke: 0, fill: 0, weight: 1, align: 'center',
    });
  });

  it('keeps the weight whole and in range, and the align known', () => {
    const shape = { type: 'rectangle', from: [0, 0], to: [3, 3] } as VectorShape;
    expect(normalizeVector({ shape, weight: 2.6, align: 'outer' })).toMatchObject({ weight: 3, align: 'outer' });
    expect(normalizeVector({ shape, weight: 0, align: 'sideways' as any })).toMatchObject({ weight: 1, align: 'center' });
    expect(normalizeVector({ shape, weight: 500 }).weight).toBe(64);
  });

  it('snaps points and drops handles on their anchor', () => {
    const vector = normalizeVector({
      stroke: 2,
      fill: 1.5,
      shape: path([
        { point: [1.2, 2.7], in: [1, 3], out: [3.1, 3.4], smooth: true },
        { point: [5, 5] },
      ], true),
    });
    expect(vector).toEqual({
      stroke: 2,
      fill: 0,
      weight: 1,
      align: 'center',
      shape: path([{ point: [1, 3], out: [3, 3.5], smooth: true }, { point: [5, 5] }], true),
    });
  });

  it('keeps rectangles and ellipses, rounding their corners', () => {
    expect(normalizeVector({ shape: { type: 'ellipse', from: [1.4, 2], to: [6, 7.6] } }).shape)
      .toEqual({ type: 'ellipse', from: [1, 2], to: [6, 8] });
  });

  it('only closes paths of two nodes or more', () => {
    expect(normalizeVector({ shape: path([{ point: [1, 1] }], true) }).shape.type === 'path'
      && (normalizeVector({ shape: path([{ point: [1, 1] }], true) }).shape as VectorPath).closed).toBe(false);
  });
});

describe('isClosedShape', () => {
  it('is closed for rectangles, ellipses and closed paths', () => {
    expect(isClosedShape({ type: 'rectangle', from: [0, 0], to: [2, 2] })).toBe(true);
    expect(isClosedShape({ type: 'ellipse', from: [0, 0], to: [2, 2] })).toBe(true);
    expect(isClosedShape(path([{ point: [0, 0] }, { point: [2, 2] }], true))).toBe(true);
    expect(isClosedShape(path([{ point: [0, 0] }, { point: [2, 2] }]))).toBe(false);
  });
});

describe('lines', () => {
  it('draws a straight segment like the line tool, from either end', () => {
    const line = path([{ point: [0, 0] }, { point: [7, 3] }]);
    const cells = pathCells(line);
    expect(cells).toHaveLength(8);
    expect(keys(cells)).toEqual(keys(pathCells(reversed(line))));
  });

  it('steps a 2:1 line two pixels at a time', () => {
    const cells = pathCells(path([{ point: [0, 0] }, { point: [7, 3] }]));
    expect(cells.length).toBe(8);
    const rows = [0, 1, 2, 3].map((y) => cells.filter((cell) => cell.y === y).length);
    expect(rows).toEqual([2, 2, 2, 2]);
  });

  it('treats handles along the line as straight', () => {
    const straight = path([{ point: [0, 0] }, { point: [8, 4] }]);
    const handles = path([{ point: [0, 0], out: [2, 1] }, { point: [8, 4], in: [6, 3] }]);
    expect(pathCells(handles)).toEqual(pathCells(straight));
  });

  it('is one pixel for one node', () => {
    expect(pathCells(path([{ point: [3, 4] }]))).toEqual([{ x: 3, y: 4 }]);
    expect(pathCells(path([]))).toEqual([]);
  });
});

describe('curves', () => {
  it('passes through every anchor, each pixel touching the next', () => {
    const shape = path([{ point: [1, 10], out: [10, 10] }, { point: [14, 1], in: [5, 1] }]);
    const cells = pathCells(shape);
    expect(cells[0]).toEqual({ x: 1, y: 10 });
    expect(cells[cells.length - 1]).toEqual({ x: 14, y: 1 });
    for (let i = 1; i < cells.length; i++) {
      expect(touching(cells[i - 1], cells[i])).toBe(true);
    }
  });

  it('is pixel perfect: no L corners', () => {
    const cells = pathCells(circlePath(12, 12, 9));
    for (let i = 1; i < cells.length - 1; i++) {
      expect(isPixelPerfectCorner(cells[i - 1], cells[i], cells[i + 1])).toBe(false);
    }
  });

  it('draws the same pixels in either direction', () => {
    const shape = path([{ point: [1, 10], out: [10, 10] }, { point: [14, 1], in: [5, 1] }]);
    expect(keys(pathCells(shape))).toEqual(keys(pathCells(reversed(shape))));
    expect(keys(pathCells(circlePath(9, 9, 7)))).toEqual(keys(pathCells(reversed(circlePath(9, 9, 7)))));
  });

  it('draws mirrored curves mirrored', () => {
    const up = pathCells(path([{ point: [1, 8], out: [1, 2] }, { point: [13, 8], in: [13, 2] }]));
    const down = pathCells(path([{ point: [1, 2], out: [1, 8] }, { point: [13, 2], in: [13, 8] }]));
    expect(keys(down)).toEqual(keys(up.map(({ x, y }) => ({ x, y: 10 - y }))));
    expect(keys(up)).toEqual(keys(up.map(({ x, y }) => ({ x: 14 - x, y }))));
  });

  it('draws a circle of curves like the ellipse tool', () => {
    for (const r of [3, 5, 7]) {
      const size = 2 * r;
      const ellipse = getEllipseOutlinePixels(0, 0, size, size);
      expect(keys(pathCells(circlePath(r, r, r)))).toEqual(keys(ellipse));
    }
  });
});

describe('rectangles and ellipses', () => {
  it('draw like the pixel tools', () => {
    expect(keys(shapeCells({ type: 'rectangle', from: [5, 4], to: [1, 1] })))
      .toEqual(keys(getRectangleOutlinePixels(1, 1, 5, 4)));
    expect(keys(shapeCells({ type: 'ellipse', from: [9, 6], to: [1, 1] })))
      .toEqual(keys(getEllipseOutlinePixels(1, 1, 9, 6)));
  });

  it('fill like the pixel tools', () => {
    for (const [w, h] of [[4, 4], [5, 9], [12, 7], [10, 10], [1, 6], [6, 1]]) {
      const fill = shapeFillCells({ type: 'ellipse', from: [0, 0], to: [w, h] });
      expect(keys(fill)).toEqual(keys(getEllipsePixels(0, 0, w, h)));
    }
    expect(shapeFillCells({ type: 'rectangle', from: [0, 0], to: [3, 2] })).toHaveLength(12);
  });
});

describe('fills', () => {
  it('cover the outline and what it encloses, nothing outside', () => {
    const triangle = path([{ point: [0, 6] }, { point: [3, 0] }, { point: [6, 6] }], true);
    const fill = keys(shapeFillCells(triangle));
    const outline = keys(shapeCells(triangle));
    outline.forEach((cell) => expect(fill).toContain(cell));
    expect(fill).toContain('3,3');
    expect(fill).not.toContain('0,0');
    expect(fill).not.toContain('6,0');
  });

  it('leave no gaps against a curve', () => {
    const shape = circlePath(10, 10, 8);
    const fill = new Set(keys(shapeFillCells(shape)));
    // Every row is one run of pixels.
    for (let y = 2; y <= 18; y++) {
      const row = [...fill].map((key) => key.split(',').map(Number)).filter(([, cy]) => cy === y).map(([x]) => x);
      expect(Math.max(...row) - Math.min(...row) + 1).toBe(row.length);
    }
  });

  it('are nothing for open paths', () => {
    expect(shapeFillCells(path([{ point: [0, 0] }, { point: [4, 0] }, { point: [4, 4] }]))).toEqual([]);
  });
});

describe('renderVector', () => {
  const square: VectorShape = { type: 'rectangle', from: [1, 1], to: [3, 3] };

  it('draws the fill under the stroke, clipped to the size', () => {
    expect(renderVector({ shape: square, stroke: 1, fill: 2 }, 4, 4)).toEqual([
      [0, 0, 0, 0],
      [0, 1, 1, 1],
      [0, 1, 2, 1],
      [0, 1, 1, 1],
    ]);
  });

  it('draws a fill without a stroke over the outline too', () => {
    expect(renderVector({ shape: square, stroke: 0, fill: 2 }, 4, 4)[1]).toEqual([0, 2, 2, 2]);
  });

  it('ignores a fill on an open path', () => {
    const open = path([{ point: [0, 0] }, { point: [2, 0] }, { point: [2, 2] }]);
    expect(renderVector({ shape: open, stroke: 1, fill: 2 }, 3, 3)).toEqual([
      [1, 1, 1],
      [0, 0, 1],
      [0, 0, 1],
    ]);
  });
});

describe('editing', () => {
  it('moves an anchor with its handles', () => {
    const shape = moveNode(path([{ point: [1, 1], out: [2.5, 1] }, { point: [5, 5] }]), 0, [2, 3]);
    expect(shape.nodes[0]).toEqual({ point: [2, 3], out: [3.5, 3] });
  });

  it('mirrors a smooth node\'s other handle, or breaks it', () => {
    const shape = path([{ point: [4, 4], in: [3, 4], out: [5, 4], smooth: true }, { point: [8, 4] }]);
    expect(moveHandle(shape, 0, 'out', [5.6, 5.1]).nodes[0])
      .toEqual({ point: [4, 4], in: [2.5, 3], out: [5.5, 5], smooth: true });
    expect(moveHandle(shape, 0, 'out', [5.6, 5.1], true).nodes[0])
      .toEqual({ point: [4, 4], in: [3, 4], out: [5.5, 5] });
  });

  it('toggles a node between corner and smooth', () => {
    const shape = path([{ point: [0, 0] }, { point: [3, 3] }, { point: [6, 0] }]);
    const smooth = toggleSmooth(shape, 1);
    expect(smooth.nodes[1]).toEqual({ point: [3, 3], in: [1.5, 3], out: [4.5, 3], smooth: true });
    expect(toggleSmooth(smooth, 1).nodes[1]).toEqual({ point: [3, 3] });
  });

  it('removes nodes, keeping two', () => {
    const shape = path([{ point: [0, 0] }, { point: [3, 3] }, { point: [6, 0] }], true);
    const removed = removeNode(shape, 1);
    expect(removed.nodes.map((node) => node.point)).toEqual([[0, 0], [6, 0]]);
    expect(removed.closed).toBe(false);
    expect(removeNode(removed, 0).nodes).toHaveLength(2);
  });

  it('moves some anchors together, each with its handles', () => {
    const shape = path([{ point: [1, 1], out: [2.5, 1] }, { point: [5, 5], in: [4, 5] }, { point: [7, 1] }]);
    const moved = moveNodes(shape, [0, 1, 1], 1, -1);
    expect(moved.nodes[0]).toEqual({ point: [2, 0], out: [3.5, 0] });
    expect(moved.nodes[1]).toEqual({ point: [6, 4], in: [5, 4] });
    expect(moved.nodes[2]).toEqual({ point: [7, 1] });
    // Unchanged.
    expect(shape.nodes[0].point).toEqual([1, 1]);
  });

  it('keeps moved anchors within reach of the canvas, all of them', () => {
    const shape = path([{ point: [1, 1] }, { point: [5, 5] }, { point: [7, 0] }]);
    // 16 past each edge of an 8 by 8 canvas: -16 to 23.
    expect(vectorArea(8, 8)).toEqual({ minX: -16, minY: -16, maxX: 23, maxY: 23 });
    expect(vectorArea(40, 20)).toEqual({ minX: -40, minY: -40, maxX: 79, maxY: 59 });
    expect(clampNodesMove(shape, [0, 1], -3, 9, 8, 8)).toEqual([-3, 9]);
    expect(clampNodesMove(shape, [0, 1], -30, 30, 8, 8)).toEqual([-17, 18]);
    // Anchors not moved don't count.
    expect(clampNodesMove(shape, [0], 0, -20, 8, 8)).toEqual([0, -17]);
    // Already past it (ex: the frame was made smaller): never further
    // out, back in freely.
    const far = path([{ point: [-30, 1] }, { point: [2, 2] }]);
    expect(clampNodesMove(far, [0, 1], -5, 0, 8, 8)).toEqual([0, 0]);
    expect(clampNodesMove(far, [0, 1], 5, 0, 8, 8)).toEqual([5, 0]);
    expect(clampNodesMove(shape, [], 2, 2, 8, 8)).toEqual([0, 0]);
  });

  it('removes some anchors, keeping two', () => {
    const shape = path([{ point: [0, 0] }, { point: [3, 3] }, { point: [6, 0] }, { point: [6, 6] }], true);
    const removed = removeNodes(shape, [1, 3]);
    expect(removed.nodes.map((node) => node.point)).toEqual([[0, 0], [6, 0]]);
    expect(removed.closed).toBe(false);
    expect(removeNodes(shape, [0]).closed).toBe(true);
    expect(removeNodes(shape, [0, 1, 2]).nodes).toHaveLength(4);
  });

  it('inserts a node on a pixel, keeping a curve\'s shape', () => {
    const line = insertNode(path([{ point: [0, 0] }, { point: [6, 2] }]), 0, 0.5);
    expect(line.index).toBe(1);
    expect(line.shape.nodes.map((node) => node.point)).toEqual([[0, 0], [3, 1], [6, 2]]);
    const arc = path([{ point: [0, 4], out: [0, 0] }, { point: [8, 4], in: [8, 0] }]);
    const split = insertNode(arc, 0, 0.5);
    expect(split.shape.nodes[1]).toEqual({ point: [4, 1], in: [2, 1], out: [6, 1], smooth: true });
    expect(keys(pathCells(split.shape))).toEqual(keys(pathCells(arc)));
  });

  it('finds the nearest point on a path', () => {
    const nearest = nearestOnPath(path([{ point: [0, 0] }, { point: [10, 0] }, { point: [10, 10] }]), [9, 6]);
    expect(nearest?.segment).toBe(1);
    expect(nearest?.t).toBeCloseTo(0.6, 1);
    expect(nearest?.distance).toBeCloseTo(1, 1);
  });

  it('moves shapes and keeps them within reach of the canvas', () => {
    const shape: VectorShape = { type: 'rectangle', from: [1, 1], to: [3, 4] };
    expect(translateShape(shape, 2, -1)).toEqual({ type: 'rectangle', from: [3, 0], to: [5, 3] });
    // Off the canvas, as far as 16 past its edges.
    expect(clampShapeMove(shape, -5, 9, 8, 8)).toEqual([-5, 9]);
    expect(clampShapeMove(shape, -40, 40, 8, 8)).toEqual([-17, 19]);
    // A handle already past the area doesn't push the shape back.
    const handle = path([{ point: [2, 1], out: [3, -17.5] }, { point: [5, 2] }]);
    expect(clampShapeMove(handle, -1, 0, 8, 8)).toEqual([-1, 0]);
    expect(clampShapeMove(handle, 0, -1, 8, 8)).toEqual([0, 0]);
    expect(shapeBounds(shape)).toEqual({ minX: 1, minY: 1, maxX: 3, maxY: 4 });
  });
});

describe('snapVectorAngle', () => {
  it('locks to horizontal, vertical, 45° and 2:1', () => {
    expect(snapVectorAngle([0, 0], [7, 1])).toEqual([7, 0]);
    expect(snapVectorAngle([0, 0], [1, -7])).toEqual([0, -7]);
    expect(snapVectorAngle([0, 0], [5, 4])).toEqual([5, 5]);
    expect(snapVectorAngle([0, 0], [6, 3.4])).toEqual([6, 3]);
    expect(snapVectorAngle([2, 2], [0, 6])).toEqual([0, 6]);
    expect(snapVectorAngle([0, 0], [-6, -3])).toEqual([-6, -3]);
  });
});

describe('shapePathData', () => {
  it('outlines shapes through pixel centers', () => {
    const place = ([x, y]: [number, number]): [number, number] => [x * 10 + 5, y * 10 + 5];
    expect(shapePathData({ type: 'rectangle', from: [0, 0], to: [2, 1] }, place)).toBe('M5,5L25,5L25,15L5,15Z');
    expect(shapePathData(path([{ point: [0, 0] }, { point: [1, 1], in: [0.5, 1] }]), place)).toBe('M5,5C5,5 10,15 15,15');
    expect(shapePathData({ type: 'ellipse', from: [0, 0], to: [2, 2] }, place)).toBe('M5,15A10,10 0 1 0 25,15A10,10 0 1 0 5,15Z');
  });
});

describe('stroke weight', () => {
  const line = (from: [number, number], to: [number, number]) => path([{ point: from }, { point: to }]);
  const box = (x0: number, y0: number, x1: number, y1: number, holeX0 = 0, holeY0 = 0, holeX1 = -1, holeY1 = -1) => {
    const cells: { x: number, y: number }[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (x >= holeX0 && x <= holeX1 && y >= holeY0 && y <= holeY1) { continue; }
        cells.push({ x, y });
      }
    }
    return keys(cells);
  };
  const stroke = (shape: VectorShape, weight: number, align: 'center' | 'inner' | 'outer' = 'center') =>
    keys(vectorStrokeCells({ shape, stroke: 1, fill: 0, weight, align }));

  it('draws one pixel strokes as before', () => {
    const shape = circlePath(8, 8, 5);
    expect(stroke(shape, 1)).toEqual(keys(shapeCells(shape)));
  });

  it('covers whole rows: odd weights evenly, even ones a row more below', () => {
    expect(stroke(line([2, 3], [10, 3]), 3)).toEqual(box(2, 2, 10, 4));
    expect(stroke(line([2, 3], [10, 3]), 2)).toEqual(box(2, 3, 10, 4));
    expect(stroke(line([4, 1], [4, 9]), 4)).toEqual(box(3, 1, 6, 9));
  });

  it('cuts line ends square at the end anchors, either way it runs', () => {
    expect(stroke(line([10, 3], [2, 3]), 3)).toEqual(stroke(line([2, 3], [10, 3]), 3));
    expect(stroke(line([10, 10], [2, 2]), 2)).toEqual(stroke(line([2, 2], [10, 10]), 2));
    expect(stroke(line([15, 9], [1, 2]), 3)).toEqual(stroke(line([1, 2], [15, 9]), 3));
  });

  it('draws a 45° line of weight 2 as three even diagonals', () => {
    const cells = stroke(line([2, 2], [10, 10]), 2);
    const expected: { x: number, y: number }[] = [];
    for (let i = 2; i <= 10; i++) {
      expected.push({ x: i, y: i });
      if (i < 10) { expected.push({ x: i + 1, y: i }, { x: i, y: i + 1 }); }
    }
    expect(cells).toEqual(keys(expected));
  });

  it('strokes rectangles with square corners, centered, inside or outside', () => {
    const shape: VectorShape = { type: 'rectangle', from: [2, 2], to: [10, 8] };
    expect(stroke(shape, 3)).toEqual(box(1, 1, 11, 9, 4, 4, 8, 6));
    expect(stroke(shape, 2)).toEqual(box(2, 2, 11, 9, 4, 4, 9, 7));
    expect(stroke(shape, 3, 'inner')).toEqual(box(2, 2, 10, 8, 5, 5, 7, 5));
    expect(stroke(shape, 2, 'outer')).toEqual(box(1, 1, 11, 9, 3, 3, 9, 7));
  });

  it('keeps the one pixel outline as the edge of inner and outer strokes', () => {
    const shape: VectorShape = { type: 'ellipse', from: [2, 2], to: [14, 12] };
    const outline = keys(shapeCells(shape));
    const filled = new Set(keys(shapeFillCells(shape)));
    [2, 3].forEach((weight) => {
      const inner = stroke(shape, weight, 'inner');
      const outer = stroke(shape, weight, 'outer');
      expect(inner).toEqual(expect.arrayContaining(outline));
      expect(outer).toEqual(expect.arrayContaining(outline));
      // Inner stays inside, outer reaches nothing inside but the outline.
      expect(inner.every((cell) => filled.has(cell))).toBe(true);
      expect(outer.filter((cell) => filled.has(cell)).sort()).toEqual(outline);
      expect(inner.length).toBeGreaterThan(outline.length);
      expect(outer.length).toBeGreaterThan(outline.length);
    });
  });

  it('draws centered circles evenly: odd weights on the center, even ones half a pixel past it', () => {
    const shape: VectorShape = { type: 'ellipse', from: [2, 2], to: [12, 12] };
    // Mirrored across and down through (center, center).
    const mirror = (cells: string[], center: number) => cells.map((cell) => {
      const [x, y] = cell.split(',').map(Number);
      return `${2 * center - x},${2 * center - y}`;
    }).sort();
    const odd = stroke(shape, 3);
    expect(mirror(odd, 7)).toEqual(odd);
    const even = stroke(shape, 2);
    expect(mirror(even, 7.5)).toEqual(even);
  });

  it('miters path corners', () => {
    // An L: the outside corner is filled square.
    const shape = path([{ point: [2, 8] }, { point: [2, 2] }, { point: [8, 2] }]);
    const cells = new Set(stroke(shape, 3));
    expect(cells.has('1,1')).toBe(true);
    expect(cells.has('3,3')).toBe(true);
    expect(cells.has('0,0')).toBe(false);
  });

  it('joins corners round or beveled, and caps ends round or square', () => {
    const corner = path([{ point: [4, 10] }, { point: [4, 4] }, { point: [10, 4] }]);
    const joined = (join?: 'miter' | 'round' | 'bevel') =>
      new Set(keys(vectorStrokeCells({ shape: corner, stroke: 1, fill: 0, weight: 5, join })));
    const miter = joined('miter');
    const round = joined('round');
    const bevel = joined('bevel');
    expect([...joined()]).toEqual([...miter]);
    // Outside the corner: square to its tip, round within the reach,
    // beveled to the line across the stroke's edges.
    expect(miter.has('2,2')).toBe(true);
    expect(round.has('2,2')).toBe(false);
    expect(round.has('2,3')).toBe(true);
    expect(bevel.has('2,3')).toBe(false);
    expect(bevel.has('3,3')).toBe(true);
    expect(bevel.size).toBeLessThan(round.size);
    expect(round.size).toBeLessThan(miter.size);
    // Inside it, all the same.
    ['5,5', '6,6'].forEach((cell) => [miter, round, bevel].forEach((cells) => expect(cells.has(cell)).toBe(true)));
    // Square rectangles too.
    const square = { type: 'rectangle' as const, from: [2, 2] as [number, number], to: [10, 10] as [number, number] };
    const rect = (join?: 'round') => new Set(keys(vectorStrokeCells({ shape: square, stroke: 1, fill: 0, weight: 5, join })));
    expect(rect().has('0,0')).toBe(true);
    expect(rect('round').has('0,0')).toBe(false);
    expect(rect('round').has('2,0')).toBe(true);

    const line = path([{ point: [4, 6] }, { point: [12, 6] }]);
    const capped = (cap?: 'butt' | 'round' | 'square') =>
      new Set(keys(vectorStrokeCells({ shape: line, stroke: 1, fill: 0, weight: 5, cap })));
    // Butt: the end anchors' columns; square: half the weight past them;
    // round: a half circle.
    expect([...capped('butt')].every((cell) => +cell.split(',')[0] >= 4 && +cell.split(',')[0] <= 12)).toBe(true);
    expect(capped('square').has('2,4')).toBe(true);
    expect(capped('square').has('14,8')).toBe(true);
    expect(capped('round').has('2,6')).toBe(true);
    expect(capped('round').has('2,4')).toBe(false);
    expect(capped('round').has('14,6')).toBe(true);
    // Kept only when not the default, and known.
    expect(normalizeVector({ shape: line, join: 'round', cap: 'square' } as any)).toMatchObject({ join: 'round', cap: 'square' });
    expect(normalizeVector({ shape: line, join: 'miter', cap: 'butt' } as any)).not.toHaveProperty('join');
    expect(normalizeVector({ shape: line, join: 'x', cap: 'butt' } as any)).not.toHaveProperty('cap');
    expect(normalizeVector({ shape: line, join: 'x' } as any)).not.toHaveProperty('join');
  });

  it('fills under an even centered stroke without a gap', () => {
    const shape: VectorShape = { type: 'ellipse', from: [1, 1], to: [13, 11] };
    const vector = { shape, stroke: 1, fill: 2, weight: 2 };
    const painted = new Set([...keys(vectorFillCells(vector)), ...keys(vectorStrokeCells(vector))]);
    const outline = new Set(keys(shapeCells(shape)));
    // Everything inside the outline is painted.
    keys(shapeFillCells(shape)).filter((cell) => !outline.has(cell)).forEach((cell) => {
      expect(painted.has(cell)).toBe(true);
    });
  });

  it('moves only even centered strokes half a pixel', () => {
    const rectangle: VectorShape = { type: 'rectangle', from: [0, 0], to: [4, 4] };
    const open = line([0, 0], [4, 0]);
    expect(vectorNudge({ shape: rectangle, stroke: 1, fill: 0, weight: 2 })).toBe(0.5);
    expect(vectorNudge({ shape: rectangle, stroke: 1, fill: 0, weight: 3 })).toBe(0);
    expect(vectorNudge({ shape: rectangle, stroke: 1, fill: 0, weight: 2, align: 'inner' })).toBe(0);
    // Open paths are always centered.
    expect(vectorNudge({ shape: open, stroke: 1, fill: 0, weight: 4, align: 'outer' })).toBe(0.5);
  });

  it('widens bounds by the stroke', () => {
    const shape: VectorShape = { type: 'rectangle', from: [2, 2], to: [6, 6] };
    expect(vectorBounds({ shape, stroke: 1, fill: 0, weight: 4 })).toEqual({ minX: 1, minY: 1, maxX: 8, maxY: 8 });
    expect(vectorBounds({ shape, stroke: 1, fill: 0, weight: 4, align: 'inner' })).toEqual({ minX: 2, minY: 2, maxX: 6, maxY: 6 });
    expect(vectorBounds({ shape, stroke: 1, fill: 0, weight: 3, align: 'outer' })).toEqual({ minX: 0, minY: 0, maxX: 8, maxY: 8 });
  });

  it('renders the fill, then the stroke over it', () => {
    const grid = renderVector({ shape: { type: 'rectangle', from: [0, 0], to: [4, 4] }, stroke: 1, fill: 2, weight: 2, align: 'inner' }, 5, 5);
    expect(grid.map((row) => row.join(''))).toEqual(['11111', '11111', '11211', '11111', '11111']);
  });
});

describe('rounded rectangles', () => {
  const rounded = (to: [number, number], radius: number, from: [number, number] = [0, 0]): VectorShape => (
    { type: 'rectangle', from, to, radius }
  );
  const draw = (shape: VectorShape, style: { stroke?: number, fill?: number, weight?: number, align?: 'center' | 'inner' | 'outer' }, width: number, height: number) =>
    renderVector({ shape, stroke: 0, fill: 0, ...style }, width, height).map((row) => row.join('').replace(/0/g, '.'));
  const mirrored = (rows: string[]) => rows.map((row) => [...row].reverse().join(''));

  it('keep a whole radius, rectangles only', () => {
    expect(normalizeVector({ shape: { type: 'rectangle', from: [0, 0], to: [6, 6], radius: 2.4 } as any }).shape)
      .toEqual({ type: 'rectangle', from: [0, 0], to: [6, 6], radius: 2 });
    expect(normalizeVector({ shape: { type: 'rectangle', from: [0, 0], to: [6, 6], radius: 0 } as any }).shape)
      .toEqual({ type: 'rectangle', from: [0, 0], to: [6, 6] });
    expect(normalizeVector({ shape: { type: 'rectangle', from: [0, 0], to: [6, 6], radius: -3 } as any }).shape)
      .toEqual({ type: 'rectangle', from: [0, 0], to: [6, 6] });
    expect(normalizeVector({ shape: { type: 'ellipse', from: [0, 0], to: [6, 6], radius: 2 } as any }).shape)
      .toEqual({ type: 'ellipse', from: [0, 0], to: [6, 6] });
    // Copied and moved with it.
    expect(cloneShape(rounded([6, 6], 2))).toEqual(rounded([6, 6], 2));
    expect(translateShape(rounded([6, 6], 2), 1, 2)).toEqual(rounded([7, 8], 2, [1, 2]));
  });

  it('draw no larger a radius than half the shorter side allows', () => {
    expect(maxRectangleRadius(7, 5)).toBe(2);
    expect(maxRectangleRadius(8, 8)).toBe(3);
    expect(maxRectangleRadius(2, 9)).toBe(0);
    expect(rectangleRadius(rounded([6, 4], 9) as any)).toBe(2);
    expect(rectangleRadius(rounded([6, 4], 1) as any)).toBe(1);
    // Two pixels across: square.
    expect(draw(rounded([1, 4], 3), { fill: 1 }, 2, 5)).toEqual(['11', '11', '11', '11', '11']);
  });

  it('step each radius differently: one, then two then one', () => {
    expect(draw(rounded([6, 4], 1), { fill: 1 }, 7, 5)).toEqual([
      '.11111.',
      '1111111',
      '1111111',
      '1111111',
      '.11111.',
    ]);
    expect(draw(rounded([6, 4], 2), { fill: 1 }, 7, 5)).toEqual([
      '..111..',
      '.11111.',
      '1111111',
      '.11111.',
      '..111..',
    ]);
  });

  it('outline the pixels they cover, where a corner steps three then one, one', () => {
    const rows = draw(rounded([8, 8], 3), { stroke: 1 }, 9, 9);
    expect(rows).toEqual([
      '...111...',
      '.11...11.',
      '.1.....1.',
      '1.......1',
      '1.......1',
      '1.......1',
      '.1.....1.',
      '.11...11.',
      '...111...',
    ]);
    // The fill stays inside the stroke.
    expect(draw(rounded([8, 8], 3), { stroke: 1, fill: 2 }, 9, 9)[1]).toBe('.1122211.');
  });

  it('stroke wide along their corners, evenly, inside or outside', () => {
    const shape = rounded([10, 10], 4, [2, 2]);
    const centered = draw(shape, { stroke: 1, weight: 3 }, 13, 13);
    expect(mirrored(centered)).toEqual(centered);
    expect([...centered].reverse()).toEqual(centered);
    const fill = keys(shapeFillCells(shape));
    const outline = keys(shapeCells(shape));
    const inner = keys(vectorStrokeCells({ shape, stroke: 1, fill: 0, weight: 3, align: 'inner' }));
    const outer = keys(vectorStrokeCells({ shape, stroke: 1, fill: 0, weight: 3, align: 'outer' }));
    expect(inner.every((cell) => fill.includes(cell))).toBe(true);
    expect(outer.filter((cell) => fill.includes(cell))).toEqual(outline);
    expect(inner.length).toBeGreaterThan(outline.length);
    expect(outer.length).toBeGreaterThan(outline.length);
  });

  it('are a path of straight sides and quarter circles', () => {
    expect(rectanglePath({ type: 'rectangle', from: [4, 4], to: [0, 0] }).nodes.map(({ point }) => point))
      .toEqual([[0, 0], [4, 0], [4, 4], [0, 4]]);
    const sides = rectanglePath(rounded([8, 6], 2) as any);
    expect(sides.closed).toBe(true);
    expect(sides.nodes.map(({ point }) => point)).toEqual([[2, 0], [6, 0], [8, 2], [8, 4], [6, 6], [2, 6], [0, 4], [0, 2]]);
    expect(sides.nodes[0]).toEqual({ point: [2, 0], in: [1, 0] });
    // Curves meeting: one smooth anchor each.
    const round = rectanglePath(rounded([4, 4], 2) as any);
    expect(round.nodes.map(({ point }) => point)).toEqual([[2, 0], [4, 2], [2, 4], [0, 2]]);
    expect(round.nodes.every((node) => node.smooth && node.in && node.out)).toBe(true);
    expect(shapePathData(rounded([8, 6], 2), (point) => point)).toBe(shapePathData(sides, (point) => point));
  });
});

describe('polygons, stars and gears', () => {
  const mirroredX = (cells: { x: number, y: number }[], width: number) => keys(cells.map(({ x, y }) => ({ x: width - x, y })));
  const mirroredY = (cells: { x: number, y: number }[], height: number) => keys(cells.map(({ x, y }) => ({ x, y: height - y })));

  it('keep their settings in range, and a turn only when they have one', () => {
    expect(normalizeShape({ type: 'star', from: [0.4, 0], to: [9, 9], points: 2, inner: 140, rotation: -90 }))
      .toEqual({ type: 'star', from: [0, 0], to: [9, 9], points: 3, inner: 100, rotation: 270 });
    expect(normalizeShape({ type: 'polygon', from: [0, 0], to: [9, 9], rotation: 360 }))
      .toEqual({ type: 'polygon', from: [0, 0], to: [9, 9], sides: DEFAULT_VECTOR_OPTIONS.sides });
    expect(normalizeShape({ type: 'gear', from: [0, 0], to: [9, 9], teeth: 12.4, depth: 0, hole: -5 }))
      .toEqual({ type: 'gear', from: [0, 0], to: [9, 9], teeth: 12, depth: 1, hole: 0 });
    expect(normalizeShape({ type: 'gear', from: [0, 0] })).toEqual({ type: 'path', nodes: [], closed: false });
    expect(normalizeShapeOptions({ radius: -2, sides: 100, inner: 0.4 })).toEqual({
      ...DEFAULT_VECTOR_OPTIONS, radius: 0, sides: 64, inner: 1,
    });
  });

  it('are drawn by the tools with their settings', () => {
    expect(toolShape('star', [1, 2], [9, 8], { points: 6, inner: 50, sides: 9 }))
      .toEqual({ type: 'star', from: [1, 2], to: [9, 8], points: 6, inner: 50 });
    expect(toolShape('rectangle', [0, 0], [4, 4], { radius: 0 })).toEqual({ type: 'rectangle', from: [0, 0], to: [4, 4] });
    expect(toolShape('gear', [0, 0], [4, 4], {}, 45)).toEqual({
      type: 'gear', from: [0, 0], to: [4, 4], teeth: 8, depth: 25, hole: 35, rotation: 45,
    });
    expect(shapeOptions({ type: 'star', from: [0, 0], to: [4, 4], points: 7, inner: 20 })).toEqual({ points: 7, inner: 20, radius: 0 });
    // A corner radius for polygons, stars and gears, only when set.
    expect(toolShape('polygon', [0, 0], [8, 8], { radius: 2 })).toEqual({ type: 'polygon', from: [0, 0], to: [8, 8], sides: 6, radius: 2 });
    expect(toolShape('gear', [0, 0], [8, 8], { radius: 2 })).toMatchObject({ radius: 2 });
    expect(toolShape('gear', [0, 0], [8, 8], { radius: 0 })).not.toHaveProperty('radius');
    expect(normalizeShape({ type: 'star', from: [0, 0], to: [9, 9], radius: 2.6 })).toMatchObject({ radius: 3 });
    expect(normalizeShape({ type: 'star', from: [0, 0], to: [9, 9], radius: -1 })).not.toHaveProperty('radius');
  });

  it('round their corners with a radius', () => {
    const square: VectorParametric = { type: 'polygon', from: [0, 0], to: [10, 10], sides: 4, rotation: 45, radius: 3 };
    const path = shapeOutline(square);
    // Each corner: an anchor on either side, 3 pixels along, a curve between.
    expect(path.nodes.map(({ point }) => point)).toEqual([
      [7, 0], [10, 3], [10, 7], [7, 10], [3, 10], [0, 7], [0, 3], [3, 0],
    ]);
    expect(path.nodes[0].out).toEqual([8.75, 0]);
    expect(path.nodes[1].in).toEqual([10, 1.25]);
    const cells = keys(shapeCells(square));
    expect(cells).not.toContain('10,0');
    expect(cells).toContain('5,0');
    // As large as the sides allow: arcs meet halfway, one smooth anchor.
    const round = shapeOutline({ ...square, radius: 100 });
    expect(round.nodes.map(({ point }) => point)).toEqual([[5, 0], [10, 5], [5, 10], [0, 5]]);
    expect(round.nodes.every((node) => node.smooth && node.in && node.out)).toBe(true);
    // Star inner corners round too.
    const star: VectorParametric = { type: 'star', from: [0, 0], to: [20, 19], points: 5, inner: 50 };
    expect(shapeOutline({ ...star, radius: 2 }).nodes.length).toBe(20);
    expect(keys(shapeCells(star))).toContain('10,0');
    expect(keys(shapeCells({ ...star, radius: 2 }))).not.toContain('10,0');
    expect(shapePathData({ ...star, radius: 2 }, (point) => point)).toContain('C');
  });

  it('round a gear\'s corners, tips and roots, its settings keeping the radius', () => {
    const gear = toolShape('gear', [0, 0], [30, 30], { teeth: 8, depth: 25, hole: 35, radius: 2 }) as VectorParametric;
    expect(gear).toMatchObject({ radius: 2 });
    expect(shapeOptions(gear)).toMatchObject({ radius: 2, teeth: 8 });
    const sharp = shapeOutline({ ...gear, radius: 0 });
    const round = shapeOutline(gear);
    expect(round.nodes.length).toBeGreaterThan(sharp.nodes.length);
    expect(round.nodes.some((node) => node.in || node.out)).toBe(true);
    expect(keys(shapeCells(gear))).not.toEqual(keys(shapeCells({ ...gear, radius: 0 })));
    // The hole stays a circle.
    expect(gearHole(gear)).toEqual(gearHole({ ...gear, radius: 0 }));
  });

  it('draw rounded corners the same either side of their middle, flipped and turned', () => {
    let checked = 0;
    for (const type of ['polygon', 'star', 'gear'] as const) {
      for (const count of [3, 4, 5, 6]) {
        for (const radius of [1, 2, 4]) {
          for (const [w, h] of [[12, 12], [16, 10], [20, 20]]) {
            const shape = toolShape(type, [0, 0], [w, h], { sides: count, points: count, teeth: count + 3, inner: 50, radius });
            const cells = shapeCells(shape);
            expect(mirroredX(cells, w)).toEqual(keys(cells));
            expect(mirroredX(shapeFillCells(shape), w)).toEqual(keys(shapeFillCells(shape)));
            const down = shapeCells({ ...shape, rotation: 180 } as VectorShape);
            expect(keys(down)).toEqual(mirroredY(cells, h));
            const right = shapeCells({ ...shape, to: [h, w], rotation: 90 } as VectorShape);
            expect(keys(right)).toEqual(keys(cells.map(({ x, y }) => ({ x: h - y, y: x }))));
            checked++;
          }
        }
      }
    }
    expect(checked).toBe(108);
  });

  it('fill their box, corners on pixels', () => {
    const triangle = shapeOutline({ type: 'polygon', from: [0, 0], to: [8, 6], sides: 3 });
    expect(triangle.closed).toBe(true);
    expect(triangle.nodes.map(({ point }) => point)).toEqual([[4, 0], [8, 6], [0, 6]]);
    const diamond = shapeOutline({ type: 'polygon', from: [0, 0], to: [6, 6], sides: 4 });
    expect(diamond.nodes.map(({ point }) => point)).toEqual([[3, 0], [6, 3], [3, 6], [0, 3]]);
    // Turned an eighth: a square.
    const square = shapeOutline({ type: 'polygon', from: [0, 0], to: [6, 6], sides: 4, rotation: 45 });
    expect(square.nodes.map(({ point }) => point)).toEqual([[6, 0], [6, 6], [0, 6], [0, 0]]);
    expect(shapeBounds({ type: 'star', from: [2, 3], to: [12, 12], points: 5, inner: 38 })).toEqual({ minX: 2, minY: 3, maxX: 12, maxY: 12 });
    const cells = shapeCells({ type: 'star', from: [2, 3], to: [12, 12], points: 5, inner: 38 });
    expect(Math.min(...cells.map(({ x }) => x))).toBe(2);
    expect(Math.max(...cells.map(({ y }) => y))).toBe(12);
  });

  it('draw the same either side of their middle', () => {
    const shapes: VectorShape[] = [
      { type: 'polygon', from: [0, 0], to: [14, 12], sides: 3 },
      { type: 'polygon', from: [0, 0], to: [16, 14], sides: 6 },
      { type: 'polygon', from: [0, 0], to: [12, 11], sides: 5 },
      { type: 'star', from: [0, 0], to: [16, 15], points: 5, inner: 38 },
      { type: 'gear', from: [0, 0], to: [16, 16], teeth: 8, depth: 25, hole: 35 },
      { type: 'gear', from: [0, 0], to: [23, 23], teeth: 12, depth: 20, hole: 30 },
    ];
    shapes.forEach((shape) => {
      const { maxX } = shapeBounds(shape)!;
      [shapeCells(shape), shapeFillCells(shape), vectorStrokeCells({ shape, stroke: 1, fill: 0, weight: 3, align: 'inner' })]
        .forEach((cells) => expect(mirroredX(cells, maxX)).toEqual(keys(cells)));
    });
    // Even teeth and sides: the same top and bottom too.
    const gear = shapes[4];
    expect(mirroredY(shapeCells(gear), 16)).toEqual(keys(shapeCells(gear)));
    const hexagon = shapes[1];
    expect(mirroredY(shapeCells(hexagon), 14)).toEqual(keys(shapeCells(hexagon)));
  });

  it('draw flipped and turned a quarter as their pixels flip and turn', () => {
    let checked = 0;
    for (const type of ['polygon', 'star', 'gear'] as const) {
      for (const count of [3, 5, 6, 7]) {
        // Middles on pixels: a corner can't fall between two there.
        for (const [w, h] of [[8, 8], [12, 10], [14, 14], [16, 10], [20, 20]]) {
          const shape = toolShape(type, [0, 0], [w, h], { sides: count, points: count, teeth: count, hole: 30 });
          const cells = shapeCells(shape);
          // Pointing down: its pixels upside down.
          const down = shapeCells({ ...shape, rotation: 180 } as VectorShape);
          expect(keys(down)).toEqual(mirroredY(cells, h));
          // Pointing right in the turned box: its pixels turned clockwise.
          // (Not a gear's hole: pixel ellipses don't turn exactly.)
          const solid = { ...shape, hole: 0 } as VectorShape;
          const right = shapeCells({ ...solid, to: [h, w], rotation: 90 } as VectorShape);
          expect(keys(right)).toEqual(keys(shapeCells(solid).map(({ x, y }) => ({ x: h - y, y: x }))));
          checked++;
        }
      }
    }
    expect(checked).toBe(60);
  });

  it('cut a gear\'s hole out of its fill, keeping its outline', () => {
    const gear: VectorShape = { type: 'gear', from: [0, 0], to: [16, 16], teeth: 8, depth: 25, hole: 35 };
    const hole = gearHole(gear)!;
    expect(hole).toEqual({ type: 'ellipse', from: [5, 5], to: [11, 11] });
    const fill = keys(shapeFillCells(gear));
    expect(fill).not.toContain('8,8');
    expect(fill).toContain('8,5');
    expect(keys(shapeCells(gear))).toContain('8,5');
    expect(gearHole({ ...gear, hole: 0 })).toBeNull();
    expect(keys(shapeFillCells({ ...gear, hole: 0 }))).toContain('8,8');
    // An even centered stroke's fill keeps the hole open too.
    expect(keys(vectorFillCells({ shape: gear, stroke: 1, fill: 2, weight: 2 }))).not.toContain('8,8');
    // Inner strokes go into the gear, around its hole as well.
    const inner = keys(vectorStrokeCells({ shape: gear, stroke: 1, fill: 0, weight: 2, align: 'inner' }));
    expect(inner).toContain('8,4');
    expect(inner).not.toContain('8,6');
    expect(shapePathData(gear, (point) => point).match(/M/g)).toHaveLength(2);
  });

  it('keep their settings when moved, copied or put in another box', () => {
    const star: VectorShape = { type: 'star', from: [0, 0], to: [8, 8], points: 6, inner: 40, rotation: 30 };
    expect(translateShape(star, 2, 1)).toEqual({ ...star, from: [2, 1], to: [10, 9] });
    expect(cloneShape(star)).toEqual(star);
    expect(withBox(star, [1, 1], [5, 5])).toEqual({ ...star, from: [1, 1], to: [5, 5] });
  });

  it('know their own proportions, and where their middle is', () => {
    expect(shapeAspect({ type: 'polygon', from: [0, 0], to: [1, 1], sides: 4 })).toBeCloseTo(1);
    expect(shapeAspect({ type: 'polygon', from: [0, 0], to: [1, 1], sides: 3 })).toBeCloseTo(Math.sqrt(3) / 1.5);
    const triangle: VectorParametric = { type: 'polygon', from: [0, 0], to: [8, 6], sides: 3 };
    const { center, scale } = shapeFrame(triangle);
    expect(center[0]).toBeCloseTo(4);
    expect(center[1]).toBeCloseTo(4);
    expect(scale[1]).toBeCloseTo(4);
    expect(placeShape(triangle, center, scale)).toEqual(triangle);
  });
});

describe('rotation origins', () => {
  const path: VectorShape = { type: 'path', nodes: [{ point: [0, 0] }, { point: [4, 0] }, { point: [4, 3] }], closed: true };

  it('are the middle of the box unless set, following the points', () => {
    expect(defaultOrigin(path)).toEqual([2, 1.5]);
    expect(shapeOrigin(path)).toEqual([2, 1.5]);
    // A point added: the middle moves with it.
    const wider: VectorShape = { ...path, nodes: [...(path as any).nodes, { point: [8, 3] }] } as VectorShape;
    expect(shapeOrigin(wider)).toEqual([4, 1.5]);
    expect(shapeOrigin({ type: 'ellipse', from: [1, 1], to: [6, 4] })).toEqual([3.5, 2.5]);
    expect(defaultOrigin({ type: 'path', nodes: [], closed: false })).toBeNull();
  });

  it('stay where they were set, on half pixels, as points change', () => {
    const set = withOrigin(path, [0.3, 2.8]);
    expect(set.origin).toEqual([0.5, 3]);
    expect(shapeOrigin(set)).toEqual([0.5, 3]);
    expect(shapeOrigin(moveNode(set as VectorPath, 1, [9, 0]))).toEqual([0.5, 3]);
    expect(withOrigin(set, null)).toEqual(path);
  });

  it('are kept by copies and files, and move with the shape', () => {
    const box = withOrigin({ type: 'rectangle', from: [1, 1], to: [5, 5], radius: 2 } as VectorShape, [0, 0]);
    expect(cloneShape(box)).toEqual(box);
    expect(cloneShape(box).origin).not.toBe(box.origin);
    expect(normalizeShape(JSON.parse(JSON.stringify(box)))).toEqual(box);
    expect(normalizeShape({ type: 'star', from: [0, 0], to: [8, 8], origin: [2.2, 7.9] })).toMatchObject({ origin: [2, 8] });
    expect(normalizeShape({ type: 'ellipse', from: [0, 0], to: [8, 8], origin: 'x' })).not.toHaveProperty('origin');
    expect(translateShape(box, 2, -1).origin).toEqual([2, -1]);
    expect(translateShape(path, 2, -1)).not.toHaveProperty('origin');
    // Resized: the same place in the new box.
    const star = withOrigin(toolShape('star', [0, 0], [8, 8]), [2, 6]);
    expect(withBox(star, [0, 0], [12, 12]).origin).toEqual([3, 9]);
    expect(withBox(star, [4, 4], [12, 12]).origin).toEqual([6, 10]);
    // Flipped boxes: from the smaller side still.
    expect(withBox(star, [8, 8], [0, 0]).origin).toEqual([2, 6]);
    // A line of a box: moved along with it.
    expect(withBox(withOrigin({ type: 'rectangle', from: [2, 2], to: [2, 6] } as VectorShape, [2, 3]) as any, [5, 2], [9, 6]).origin).toEqual([5, 3]);
    expect(withBox(toolShape('star', [0, 0], [8, 8]), [0, 0], [12, 12])).not.toHaveProperty('origin');
    expect(reversePath(withOrigin(path, [1, 1]) as VectorPath).origin).toEqual([1, 1]);
  });
});

describe('rounded path corners', () => {
  const square = (radius?: number): VectorPath => ({
    type: 'path',
    closed: true,
    nodes: [[0, 0], [8, 0], [8, 8], [0, 8]].map(([x, y]) => ({ point: [x, y] as [number, number], ...(radius ? { radius } : {}) })),
  });
  const key = (cells: { x: number; y: number }[]) => [...new Set(cells.map(({ x, y }) => `${x},${y}`))].sort();

  it('round each corner anchor with a radius', () => {
    const path = square(3);
    expect(roundPath(path).nodes.length).toBe(8);
    const cells = pathCells(path);
    expect(key(cells)).toEqual(key(cells.map(({ x, y }) => ({ x: 8 - x, y }))));
    expect(key(cells)).toEqual(key(cells.map(({ x, y }) => ({ x, y: 8 - y }))));
    expect(shapePathData(path, (point) => point)).toContain('C');
    expect(pathCells(path).some(({ x, y }) => x === 0 && y === 0)).toBe(false);
  });

  it('leave sharp corners, curved sides and an open path\'s ends alone', () => {
    const path = square();
    path.nodes[1].radius = 2;
    expect(roundPath(path).nodes.map(({ point }) => point)).toEqual([[0, 0], [6, 0], [8, 2], [8, 8], [0, 8]]);
    expect(roundPath(square())).toEqual(square());
    const open: VectorPath = { ...square(2), closed: false };
    expect(roundPath(open).nodes[0].point).toEqual([0, 0]);
    expect(roundPath(open).nodes[roundPath(open).nodes.length - 1].point).toEqual([0, 8]);
    const curved = square(2);
    curved.nodes[2].in = [8, 4];
    expect(roundPath(curved).nodes.some(({ point }) => point[0] === 8 && point[1] === 0)).toBe(true);
  });

  it('are kept by copies, moves, files and reversing, dropped by handles', () => {
    const path = square(3);
    expect((cloneShape(path) as VectorPath).nodes[2].radius).toBe(3);
    expect((translateShape(path, 1, 1) as VectorPath).nodes[2].radius).toBe(3);
    expect((reversePath(path)).nodes[0].radius).toBe(3);
    expect((normalizeShape(JSON.parse(JSON.stringify(path))) as VectorPath).nodes[0].radius).toBe(3);
    expect((normalizeShape({ type: 'path', closed: false, nodes: [{ point: [0, 0], out: [1, 1], radius: 2 }] }) as VectorPath).nodes[0].radius).toBeUndefined();
    expect(toggleSmooth(path, 1).nodes[1].radius).toBeUndefined();
  });
});

describe('dashed strokes', () => {
  const line: VectorPath = { type: 'path', closed: false, nodes: [{ point: [0, 0] }, { point: [9, 0] }] };
  const xs = (grid: number[][], y = 0) => grid[y].flatMap((color, x) => (color ? [x] : []));

  it('draw on and off pixels along a one pixel stroke', () => {
    expect(xs(renderVector({ shape: line, stroke: 1, fill: 0, dash: [2, 1] }, 10, 1))).toEqual([0, 1, 3, 4, 6, 7, 9]);
    const dotted = renderVector({ shape: { type: 'rectangle', from: [0, 0], to: [4, 4] }, stroke: 1, fill: 0, dash: [1, 1] }, 5, 5);
    expect(xs(dotted)).toEqual([0, 2, 4]);
    expect(dotted.flat().filter(Boolean).length).toBe(8);
  });

  it('measure dashes in stroke widths, cut square across a wide stroke', () => {
    const grid = renderVector({ shape: { ...line, nodes: [{ point: [0, 1] }, { point: [11, 1] }] }, stroke: 1, fill: 0, weight: 3, dash: [1, 1] }, 12, 3);
    [0, 1, 2].forEach((y) => expect(xs(grid, y)).toEqual([0, 1, 2, 6, 7, 8]));
  });

  it('show the fill in their gaps, and are kept only when valid', () => {
    const vector = { shape: { type: 'rectangle', from: [0, 0], to: [4, 4] } as VectorShape, stroke: 1, fill: 2, dash: [1, 1] as [number, number] };
    expect(renderVector(vector, 5, 5)[0].slice(0, 3)).toEqual([1, 2, 1]);
    expect(renderVector(vector, 5, 5)[2][2]).toBe(2);
    expect(normalizeVector(vector).dash).toEqual([1, 1]);
    expect(normalizeVector({ ...vector, dash: [2, 0] }).dash).toBeUndefined();
    expect(normalizeVector({ ...vector, dash: 'x' as never }).dash).toBeUndefined();
  });
});

describe('patterned fills', () => {
  const square = { type: 'rectangle', from: [0, 0], to: [5, 5] } as VectorShape;

  it('mix the fill with a second color, or empty pixels, on the frame grid', () => {
    const grid = renderVector({ shape: square, stroke: 1, fill: 2, fillPattern: 'checker', fill2: 3 }, 6, 6);
    expect(grid[1].slice(1, 5)).toEqual([2, 3, 2, 3]);
    expect(grid[2].slice(1, 5)).toEqual([3, 2, 3, 2]);
    expect(grid[0][1]).toBe(1);
    const moved = renderVector({ shape: translateShape(square, 1, 0), stroke: 0, fill: 2, fillPattern: 'checker' }, 7, 6);
    expect(moved[1].slice(1, 5)).toEqual([2, 0, 2, 0]);
    const dots = renderVector({ shape: square, stroke: 0, fill: 2, fillPattern: 'dots' }, 6, 6);
    expect(dots.flat().filter(Boolean).length).toBe(9);
  });

  it('are kept only when valid, the second color with a pattern', () => {
    expect(normalizeVector({ shape: square, stroke: 1, fill: 2, fillPattern: 'rows', fill2: 4 })).toMatchObject({ fillPattern: 'rows', fill2: 4 });
    expect(normalizeVector({ shape: square, stroke: 1, fill: 2, fillPattern: 'nope' as never, fill2: 4 })).not.toHaveProperty('fill2');
    expect(cloneVector({ shape: square, stroke: 1, fill: 2, fillPattern: 'grid' }).fillPattern).toBe('grid');
  });
});
