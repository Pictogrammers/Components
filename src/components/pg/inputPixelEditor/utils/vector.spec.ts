import { describe, expect, it } from 'vitest';
import getEllipsePixels from './getEllipsePixels';
import getEllipseOutlinePixels from './getEllipseOutlinePixels';
import getRectangleOutlinePixels from './getRectangleOutlinePixels';
import { isPixelPerfectCorner } from './pixelPerfect';
import {
  VectorNode,
  VectorPath,
  VectorShape,
  clampNodesMove,
  clampShapeMove,
  cloneShape,
  insertNode,
  isClosedShape,
  maxRectangleRadius,
  moveHandle,
  moveNode,
  moveNodes,
  nearestOnPath,
  normalizeVector,
  pathCells,
  rectanglePath,
  rectangleRadius,
  removeNode,
  removeNodes,
  renderVector,
  shapeBounds,
  shapeCells,
  shapeFillCells,
  shapePathData,
  snapAnchor,
  snapHandle,
  snapVectorAngle,
  toggleSmooth,
  translateShape,
  vectorBounds,
  vectorFillCells,
  vectorNudge,
  vectorStrokeCells,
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

  it('keeps moved anchors on the canvas, all of them', () => {
    const shape = path([{ point: [1, 1] }, { point: [5, 5] }, { point: [7, 0] }]);
    expect(clampNodesMove(shape, [0, 1], -3, 9, 8, 8)).toEqual([-1, 2]);
    // Anchors not moved don't count.
    expect(clampNodesMove(shape, [0], 0, -1, 8, 8)).toEqual([0, -1]);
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

  it('moves shapes and keeps them on the canvas', () => {
    const shape: VectorShape = { type: 'rectangle', from: [1, 1], to: [3, 4] };
    expect(translateShape(shape, 2, -1)).toEqual({ type: 'rectangle', from: [3, 0], to: [5, 3] });
    expect(clampShapeMove(shape, -5, 9, 8, 8)).toEqual([-1, 3]);
    // A handle already past the top edge doesn't push the shape down.
    const handle = path([{ point: [2, 1], out: [3, -1.5] }, { point: [5, 2] }]);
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
