/**
 * Vector shapes drawn as pixels, see renderVector(). Points are in pixels
 * with whole numbers on pixel centers: anchors (and a box shape's
 * corners) sit on a pixel, curve handles on a quarter pixel, a shape's
 * rotation origin on a whole or half pixel (see shapeOrigin()). Polygons,
 * stars and gears keep their settings and are worked out from them, see
 * shapeOutline().
 *
 * One pixel strokes are 8-connected, ex: a 2:1 line steps two pixels
 * across for each one down. Fills cover the stroke and every pixel it
 * encloses, like a bucket fill inside the outline, so a fill never leaves
 * a gap against its stroke or spills past it.
 *
 * Wider strokes (weight) cover the pixels whose centers lie within half
 * the weight of the true outline, with mitered corners and ends cut square
 * half a pixel past the end anchors. Closed shapes can put the stroke
 * inside or outside their outline instead (align), its one pixel outline
 * then the stroke's outer or inner edge. A centered stroke of even weight
 * can't sit evenly on a pixel center, so its outline moves half a pixel
 * right and down onto the grid lines (see vectorNudge()), ex: a 2 pixel
 * line covers its own row and the one below.
 */
import getLinePixels from './getLinePixels';
import getRectangleOutlinePixels from './getRectangleOutlinePixels';
import getEllipseOutlinePixels from './getEllipseOutlinePixels';
import { Cell, isPixelPerfectCorner, strokeCells } from './pixelPerfect';

export type VectorPoint = [number, number];

export type VectorNode = {
  // On a pixel, whole numbers.
  point: VectorPoint;
  // Curve handles on quarter pixels, absolute. Left out, the curve leaves
  // the anchor straight toward the next.
  in?: VectorPoint;
  out?: VectorPoint;
  // Moving one handle mirrors the other through the anchor.
  smooth?: boolean;
  // Corner radius in whole pixels for a corner anchor (no handles) between
  // two straight sides, see roundPath(). Left out: sharp.
  radius?: number;
};

export type VectorRectangle = {
  type: 'rectangle';
  from: VectorPoint;
  to: VectorPoint;
  // Corner radius in whole pixels, square when left out. Drawn no larger
  // than the rectangle allows, see rectangleRadius().
  radius?: number;
  // Where it turns about, on a whole or half pixel. Left out: the middle
  // of its box, following its points, see shapeOrigin().
  origin?: VectorPoint;
};
export type VectorEllipse = {
  type: 'ellipse';
  from: VectorPoint;
  to: VectorPoint;
  // Where it turns about, on a whole or half pixel. Left out: the middle
  // of its box, following its points, see shapeOrigin().
  origin?: VectorPoint;
};

/**
 * Polygons, stars and gears keep their settings, like a rectangle's
 * radius: their outline is worked out from them, stretched to fill the
 * box between `from` and `to` (see shapeOutline()). Turned `rotation`
 * degrees clockwise (0, left out, points up), each is the same either side
 * of the line from its middle through its first corner, point or tooth.
 */
export type VectorPolygon = {
  type: 'polygon';
  from: VectorPoint;
  to: VectorPoint;
  // Corners, 3 or more.
  sides: number;
  // Corner radius in pixels, left out for sharp corners, see shapeOutline().
  radius?: number;
  rotation?: number;
  // Where it turns about, on a whole or half pixel. Left out: the middle
  // of its box, following its points, see shapeOrigin().
  origin?: VectorPoint;
};
export type VectorStar = {
  type: 'star';
  from: VectorPoint;
  to: VectorPoint;
  // Points, 3 or more.
  points: number;
  // Inner corners' distance from the middle, percent of the points'.
  inner: number;
  // Corner radius in pixels (points and inner corners), left out for
  // sharp corners, see shapeOutline().
  radius?: number;
  rotation?: number;
  // Where it turns about, on a whole or half pixel. Left out: the middle
  // of its box, following its points, see shapeOrigin().
  origin?: VectorPoint;
};
export type VectorGear = {
  type: 'gear';
  from: VectorPoint;
  to: VectorPoint;
  // Teeth, 3 or more.
  teeth: number;
  // How far teeth stand out, percent of the gear's radius.
  depth: number;
  // A round hole in the middle, its radius percent of the gear's; 0 none.
  hole: number;
  // Corner radius in pixels (tooth tips and roots), left out for sharp
  // corners, see shapeOutline().
  radius?: number;
  rotation?: number;
  // Where it turns about, on a whole or half pixel. Left out: the middle
  // of its box, following its points, see shapeOrigin().
  origin?: VectorPoint;
};
export type VectorPath = {
  type: 'path';
  nodes: VectorNode[];
  closed: boolean;
  // Where it turns about, on a whole or half pixel. Left out: the middle
  // of its box, following its points, see shapeOrigin().
  origin?: VectorPoint;
};

/**
 * Shapes kept as their settings, see VectorPolygon.
 */
export type VectorParametric = VectorPolygon | VectorStar | VectorGear;

/**
 * Shapes drawn in the box between two corner pixels (included).
 */
export type VectorBox = VectorRectangle | VectorEllipse | VectorParametric;

/**
 * A rectangle (its corners square or rounded), ellipse, polygon, star or
 * gear between two corner pixels (included), or a path through its nodes.
 * A line is a path of two.
 */
export type VectorShape = VectorBox | VectorPath;

/**
 * Settings the shape tools draw with, see toolShape(): a rectangle's,
 * polygon's, star's or gear's corner radius, a polygon's sides, a star's
 * points and inner radius, a gear's teeth, their depth and its hole.
 */
export type VectorShapeOptions = {
  radius: number;
  sides: number;
  points: number;
  inner: number;
  teeth: number;
  depth: number;
  hole: number;
};

export const DEFAULT_VECTOR_OPTIONS: VectorShapeOptions = {
  radius: 0,
  sides: 6,
  points: 5,
  inner: 38,
  teeth: 8,
  depth: 25,
  hole: 35,
};

// Smallest and largest setting kept, see normalizeShapeOptions().
export const VECTOR_OPTION_LIMITS: Record<Exclude<keyof VectorShapeOptions, 'radius'>, [number, number]> = {
  sides: [3, 64],
  points: [3, 64],
  inner: [1, 100],
  teeth: [3, 64],
  depth: [1, 90],
  hole: [0, 90],
};

/**
 * Where a closed shape's stroke lies: centered on its outline, inside it
 * or outside it. Open paths are always centered.
 */
export type VectorAlign = 'center' | 'inner' | 'outer';

export const VECTOR_ALIGNS: VectorAlign[] = ['center', 'inner', 'outer'];

/**
 * How a stroke wider than a pixel turns a corner: pointed (cut past 4 half
 * widths, as SVG does), round or cut straight across.
 */
export type VectorJoin = 'miter' | 'round' | 'bevel';

export const VECTOR_JOINS: VectorJoin[] = ['miter', 'round', 'bevel'];

/**
 * How an open path's stroke wider than a pixel ends: at its end anchor's
 * pixel, round, or square half its width past the anchor.
 */
export type VectorCap = 'butt' | 'round' | 'square';

export const VECTOR_CAPS: VectorCap[] = ['butt', 'round', 'square'];

// Widest stroke, in pixels.
export const MAX_VECTOR_WEIGHT = 64;

// Largest corner radius kept, in pixels.
export const MAX_VECTOR_RADIUS = 4096;
// Longest dash or gap, in stroke widths.
export const MAX_VECTOR_DASH = 64;

export type Vector = {
  shape: VectorShape;
  // Color index of the outline, 0 for none.
  stroke: number;
  // Color index inside closed shapes, 0 for none.
  fill: number;
  // Stroke width in whole pixels, 1 when left out.
  weight?: number;
  // 'center' when left out.
  align?: VectorAlign;
  // 'miter' when left out.
  join?: VectorJoin;
  // 'butt' when left out, open paths only.
  cap?: VectorCap;
  // Dashes along the stroke: [on, off] in stroke widths, whole numbers
  // from 1, ex: [1, 1] dotted. Left out: solid. See dashCells().
  dash?: [number, number];
  // The fill in a pattern of `fill` and `fill2` (0 leaves those pixels
  // empty) on the frame's pixels, so shapes side by side line up. Left
  // out: solid. See fillPatternAt().
  fillPattern?: VectorFillPattern;
  fill2?: number;
};

export type VectorFillPattern = 'checker' | 'dots' | 'grid' | 'rows' | 'columns' | 'diagonal';

export const VECTOR_FILL_PATTERNS: VectorFillPattern[] = ['checker', 'dots', 'grid', 'rows', 'columns', 'diagonal'];

/**
 * Whether a patterned fill shows its first color (`fill`) at x, y, else
 * its second (`fill2`): checker every other pixel; dots one in four;
 * grid three in four (lines every other row and column); rows and columns
 * every other line; diagonal lines one in four, down to the left.
 */
export function fillPatternAt(pattern: VectorFillPattern | undefined, x: number, y: number) {
  const even = (value: number) => ((value % 2) + 2) % 2 === 0;
  switch (pattern) {
    case 'checker': return even(x + y);
    case 'dots': return even(x) && even(y);
    case 'grid': return even(x) || even(y);
    case 'rows': return even(y);
    case 'columns': return even(x);
    case 'diagonal': return (((x + y) % 4) + 4) % 4 === 0;
    default: return true;
  }
}

// Pixel range (included) of a shape.
export type VectorBounds = { minX: number; minY: number; maxX: number; maxY: number };

type Segment = [VectorPoint, VectorPoint, VectorPoint, VectorPoint];

const EPSILON = 1e-9;

/**
 * Nearest pixel, for anchors and corners.
 */
export function snapAnchor(value: number) {
  return Math.round(value) + 0;
}

/**
 * Nearest quarter pixel, for curve handles.
 */
export function snapHandle(value: number) {
  return Math.round(value * 4) / 4 + 0;
}

/**
 * Nearest half pixel, for a shape's rotation origin: a pixel's center or
 * a grid line.
 */
export function snapOrigin(value: number) {
  return Math.round(value * 2) / 2 + 0;
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function toPoint(value: unknown, snap: (value: number) => number): VectorPoint | null {
  if (!Array.isArray(value) || !isNumber(value[0]) || !isNumber(value[1])) { return null; }
  return [snap(value[0]), snap(value[1])];
}

function samePoint(a: VectorPoint, b: VectorPoint) {
  return a[0] === b[0] && a[1] === b[1];
}

function toColor(value: unknown) {
  return isNumber(value) && Number.isInteger(value) && value >= 0 ? value : 0;
}

/**
 * A node with its anchor on a pixel and handles on quarter pixels. A
 * handle on its anchor is left out.
 */
export function normalizeNode(value: unknown): VectorNode | null {
  const input = value as Partial<VectorNode> | null;
  const point = toPoint(input?.point, snapAnchor);
  if (!point) { return null; }
  const node: VectorNode = { point };
  const handleIn = toPoint(input?.in, snapHandle);
  const handleOut = toPoint(input?.out, snapHandle);
  if (handleIn && !samePoint(handleIn, point)) { node.in = handleIn; }
  if (handleOut && !samePoint(handleOut, point)) { node.out = handleOut; }
  if (input?.smooth === true && (node.in || node.out)) { node.smooth = true; }
  const radius = isNumber(input?.radius) ? Math.min(MAX_VECTOR_RADIUS, Math.round(input!.radius!)) : 0;
  if (radius > 0 && !node.in && !node.out) { node.radius = radius; }
  return node;
}

/**
 * A shape, ex: from a file, with points snapped: anchors and corners to
 * pixels, handles to quarter pixels. Anything invalid is an empty path.
 */
export function normalizeShape(value: unknown): VectorShape {
  const shape = normalizeShapeOnly(value);
  const origin = toPoint((value as { origin?: unknown } | null)?.origin, snapOrigin);
  return origin && shapeBounds(shape) ? withOrigin(shape, origin) : shape;
}

function normalizeShapeOnly(value: unknown): VectorShape {
  const input = value as { type?: unknown; from?: unknown; to?: unknown; radius?: unknown; nodes?: unknown; closed?: unknown } | null;
  if (input?.type === 'rectangle' || input?.type === 'ellipse') {
    const from = toPoint(input.from, snapAnchor);
    const to = toPoint(input.to, snapAnchor);
    if (from && to) {
      const radius = isNumber(input.radius) ? Math.min(MAX_VECTOR_RADIUS, Math.round(input.radius)) : 0;
      return input.type === 'rectangle' && radius > 0
        ? { type: 'rectangle', from, to, radius }
        : { type: input.type, from, to };
    }
  }
  if (input?.type === 'polygon' || input?.type === 'star' || input?.type === 'gear') {
    const from = toPoint(input.from, snapAnchor);
    const to = toPoint(input.to, snapAnchor);
    if (from && to) {
      const options = normalizeShapeOptions(input as Partial<VectorShapeOptions>);
      return toolShape(input.type, from, to, options, (input as { rotation?: unknown }).rotation);
    }
  }
  if (input?.type === 'path' && Array.isArray(input.nodes)) {
    const nodes = input.nodes
      .map(normalizeNode)
      .filter((node): node is VectorNode => node !== null);
    return { type: 'path', nodes, closed: input.closed === true && nodes.length > 1 };
  }
  return { type: 'path', nodes: [], closed: false };
}

/**
 * Vector settings with defaults for what is missing or invalid. A fill is
 * kept for open paths too, it shows once they are closed.
 */
export function normalizeVector(value: Partial<Vector> | null | undefined): Vector {
  const weight = value?.weight;
  return {
    shape: normalizeShape(value?.shape),
    stroke: toColor(value?.stroke),
    fill: toColor(value?.fill),
    weight: isNumber(weight) ? Math.max(1, Math.min(MAX_VECTOR_WEIGHT, Math.round(weight))) : 1,
    align: VECTOR_ALIGNS.includes(value?.align as VectorAlign) ? value!.align : 'center',
    // Kept only when not the default.
    ...(VECTOR_JOINS.includes(value?.join as VectorJoin) && value!.join !== 'miter' ? { join: value!.join } : {}),
    ...(VECTOR_CAPS.includes(value?.cap as VectorCap) && value!.cap !== 'butt' ? { cap: value!.cap } : {}),
    ...(toDash(value?.dash) ? { dash: toDash(value?.dash)! } : {}),
    ...(VECTOR_FILL_PATTERNS.includes(value?.fillPattern as VectorFillPattern) ? { fillPattern: value!.fillPattern } : {}),
    ...(VECTOR_FILL_PATTERNS.includes(value?.fillPattern as VectorFillPattern) && toColor(value?.fill2) ? { fill2: toColor(value?.fill2) } : {}),
  };
}

function toDash(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || !isNumber(value[0]) || !isNumber(value[1])) { return null; }
  const on = Math.max(1, Math.min(MAX_VECTOR_DASH, Math.round(value[0])));
  const off = Math.max(0, Math.min(MAX_VECTOR_DASH, Math.round(value[1])));
  return off > 0 ? [on, off] : null;
}

/**
 * Shape tool settings with defaults for what is missing or invalid, each
 * a whole number in its range (see VECTOR_OPTION_LIMITS).
 */
export function normalizeShapeOptions(value: Partial<VectorShapeOptions> | null | undefined): VectorShapeOptions {
  const options = { ...DEFAULT_VECTOR_OPTIONS };
  const radius = value?.radius;
  if (isNumber(radius)) {
    options.radius = Math.max(0, Math.min(MAX_VECTOR_RADIUS, Math.round(radius)));
  }
  (Object.keys(VECTOR_OPTION_LIMITS) as (keyof typeof VECTOR_OPTION_LIMITS)[]).forEach((name) => {
    const input = value?.[name];
    const [min, max] = VECTOR_OPTION_LIMITS[name];
    if (isNumber(input)) {
      options[name] = Math.max(min, Math.min(max, Math.round(input)));
    }
  });
  return options;
}

/**
 * Degrees from 0 up to 360, to a hundredth; 0 for anything invalid.
 */
export function normalizeRotation(value: unknown) {
  if (!isNumber(value)) { return 0; }
  const turn = Math.round((((value % 360) + 360) % 360) * 100) / 100;
  return turn >= 360 ? 0 : turn + 0;
}

/**
 * The shape a shape tool draws between two corner pixels with `options`,
 * ex: a star with its points and inner radius. A corner radius is left
 * out when 0, a turn (`rotation` degrees) when none.
 */
export function toolShape(
  type: VectorBox['type'],
  from: VectorPoint,
  to: VectorPoint,
  options: Partial<VectorShapeOptions> = {},
  rotation: unknown = 0,
): VectorBox {
  const settings = normalizeShapeOptions(options);
  const corners = { from: [...from] as VectorPoint, to: [...to] as VectorPoint };
  const turn = normalizeRotation(rotation);
  const turned = turn ? { rotation: turn } : {};
  const rounded = settings.radius ? { radius: settings.radius } : {};
  switch (type) {
    case 'rectangle':
      return settings.radius ? { type, ...corners, radius: settings.radius } : { type, ...corners };
    case 'ellipse':
      return { type, ...corners };
    case 'polygon':
      return { type, ...corners, sides: settings.sides, ...rounded, ...turned };
    case 'star':
      return { type, ...corners, points: settings.points, inner: settings.inner, ...rounded, ...turned };
    case 'gear':
      return { type, ...corners, teeth: settings.teeth, depth: settings.depth, hole: settings.hole, ...rounded, ...turned };
  }
}

/**
 * A box shape's settings as tool settings, ex: a star's points, others
 * left at their defaults.
 */
export function shapeOptions(shape: VectorShape): Partial<VectorShapeOptions> {
  switch (shape.type) {
    case 'rectangle': return { radius: shape.radius ?? 0 };
    case 'polygon': return { sides: shape.sides, radius: shape.radius ?? 0 };
    case 'star': return { points: shape.points, inner: shape.inner, radius: shape.radius ?? 0 };
    case 'gear': return { teeth: shape.teeth, depth: shape.depth, hole: shape.hole, radius: shape.radius ?? 0 };
    default: return {};
  }
}

/**
 * A box shape between other corner pixels, its settings (and turn) kept.
 * A rotation origin set keeps its place in the box, ex: a corner's stays
 * on that corner as the box is resized (on the nearest half pixel).
 */
export function withBox<T extends VectorBox>(shape: T, from: VectorPoint, to: VectorPoint): T {
  const resized = { ...shape, from: [...from], to: [...to] } as T;
  if (!shape.origin) { return resized; }
  const place = (value: number, oldA: number, oldB: number, newA: number, newB: number) => {
    const oldMin = Math.min(oldA, oldB);
    const oldSize = Math.abs(oldB - oldA);
    const newMin = Math.min(newA, newB);
    const newSize = Math.abs(newB - newA);
    return oldSize ? newMin + ((value - oldMin) * newSize) / oldSize : newMin + value - oldMin;
  };
  return withOrigin(resized, [
    place(shape.origin[0], shape.from[0], shape.to[0], from[0], to[0]),
    place(shape.origin[1], shape.from[1], shape.to[1], from[1], to[1]),
  ]);
}

/**
 * The shape with its rotation origin at `origin` (on the nearest half
 * pixel), or with none (null): then it turns about the middle of its box,
 * see shapeOrigin().
 */
export function withOrigin<T extends VectorShape>(shape: T, origin: VectorPoint | null | undefined): T {
  const { origin: _, ...rest } = shape;
  return (origin ? { ...rest, origin: [snapOrigin(origin[0]), snapOrigin(origin[1])] } : rest) as T;
}

/**
 * Where a shape turns about when its origin is left out: the middle of
 * its box (see shapeBounds()), so it follows as its points change. Null
 * for an empty path.
 */
export function defaultOrigin(shape: VectorShape): VectorPoint | null {
  const bounds = shapeBounds(shape);
  if (!bounds) { return null; }
  return [(bounds.minX + bounds.maxX) / 2 + 0, (bounds.minY + bounds.maxY) / 2 + 0];
}

/**
 * Where a shape turns about: its origin, else the middle of its box (see
 * defaultOrigin()). Null for an empty path.
 */
export function shapeOrigin(shape: VectorShape): VectorPoint | null {
  return shape.origin ? [...shape.origin] : defaultOrigin(shape);
}

/**
 * Whether a shape is kept as its settings: a polygon, star or gear.
 */
export function isParametricShape(shape: VectorShape): shape is VectorParametric {
  return shape.type === 'polygon' || shape.type === 'star' || shape.type === 'gear';
}

export function cloneShape(shape: VectorShape): VectorShape {
  return withOrigin(cloneShapeOnly(shape), shape.origin);
}

function cloneShapeOnly(shape: VectorShape): VectorShape {
  if (shape.type === 'rectangle' && shape.radius) {
    return { type: 'rectangle', from: [...shape.from], to: [...shape.to], radius: shape.radius };
  }
  if (isParametricShape(shape)) {
    return withBox(shape, shape.from, shape.to);
  }
  if (shape.type !== 'path') {
    return { type: shape.type, from: [...shape.from], to: [...shape.to] };
  }
  return {
    type: 'path',
    closed: shape.closed,
    nodes: shape.nodes.map((node) => {
      const copy: VectorNode = { point: [...node.point] };
      if (node.in) { copy.in = [...node.in]; }
      if (node.out) { copy.out = [...node.out]; }
      if (node.smooth) { copy.smooth = true; }
      if (node.radius) { copy.radius = node.radius; }
      return copy;
    }),
  };
}

export function cloneVector(vector: Vector): Vector {
  return {
    shape: cloneShape(vector.shape),
    stroke: vector.stroke,
    fill: vector.fill,
    weight: vector.weight ?? 1,
    align: vector.align ?? 'center',
    ...(vector.join ? { join: vector.join } : {}),
    ...(vector.cap ? { cap: vector.cap } : {}),
    ...(vector.dash ? { dash: [vector.dash[0], vector.dash[1]] as [number, number] } : {}),
    ...(vector.fillPattern ? { fillPattern: vector.fillPattern } : {}),
    ...(vector.fill2 ? { fill2: vector.fill2 } : {}),
  };
}

/**
 * Whether a shape has an inside to fill: rectangles, ellipses and closed
 * paths.
 */
export function isClosedShape(shape: VectorShape) {
  return shape.type !== 'path' || (shape.closed && shape.nodes.length > 1);
}

/**
 * Largest corner radius a rectangle `width` x `height` pixels can draw:
 * its two corners' curves meet in the middle of its shorter side.
 */
export function maxRectangleRadius(width: number, height: number) {
  return Math.max(0, Math.floor((Math.min(width, height) - 1) / 2));
}

/**
 * The corner radius a rectangle draws: its radius, no larger than it
 * allows (see maxRectangleRadius()). 0 for square corners.
 */
export function rectangleRadius(shape: VectorRectangle) {
  const width = Math.abs(shape.to[0] - shape.from[0]) + 1;
  const height = Math.abs(shape.to[1] - shape.from[1]) + 1;
  return Math.max(0, Math.min(Math.round(shape.radius ?? 0), maxRectangleRadius(width, height)));
}

// Handle length of a quarter circle as a cubic curve, per radius.
const KAPPA = 0.5522847498;

/**
 * A rectangle's true outline as a closed path, clockwise from its top
 * edge: a straight side between each corner's curves, each rounded corner
 * a quarter circle of its radius (one cubic curve, handles on quarter
 * pixels) through the pixels where its sides start. Where the curves meet
 * (no side between) they share an anchor. Square corners are a path
 * through the four corners.
 *
 * Wide strokes are drawn along it, see bandStrokeCells(); the one pixel
 * outline and fill are its pixels, see roundedRectangleFill().
 */
export function rectanglePath(shape: VectorRectangle): VectorPath {
  const minX = Math.min(shape.from[0], shape.to[0]);
  const maxX = Math.max(shape.from[0], shape.to[0]);
  const minY = Math.min(shape.from[1], shape.to[1]);
  const maxY = Math.max(shape.from[1], shape.to[1]);
  const r = rectangleRadius(shape);
  if (r === 0) {
    const corners: VectorPoint[] = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]];
    return { type: 'path', nodes: corners.map((point) => ({ point })), closed: true };
  }
  const k = snapHandle(r * KAPPA);
  const nodes: VectorNode[] = [
    // Top: left then right.
    { point: [minX + r, minY], in: [minX + r - k, minY] },
    { point: [maxX - r, minY], out: [maxX - r + k, minY] },
    // Right: top then bottom.
    { point: [maxX, minY + r], in: [maxX, minY + r - k] },
    { point: [maxX, maxY - r], out: [maxX, maxY - r + k] },
    // Bottom: right then left.
    { point: [maxX - r, maxY], in: [maxX - r + k, maxY] },
    { point: [minX + r, maxY], out: [minX + r - k, maxY] },
    // Left: bottom then top.
    { point: [minX, maxY - r], in: [minX, maxY - r + k] },
    { point: [minX, minY + r], out: [minX, minY + r - k] },
  ];
  // A side with no length: its two anchors are one, both handles kept.
  const merged: VectorNode[] = [];
  nodes.forEach((node) => {
    const last = merged[merged.length - 1];
    if (last && samePoint(last.point, node.point)) {
      if (node.out) { last.out = node.out; }
      last.smooth = true;
      return;
    }
    merged.push(node);
  });
  return { type: 'path', nodes: merged, closed: true };
}

// A gear tooth's half width at its root and at its tip, per tooth spacing.
const GEAR_ROOT_HALF = 0.25;
const GEAR_TIP_HALF = 0.15;
// A gear's hole is drawn no larger than this, per its root radius.
const GEAR_HOLE_MAX = 0.8;

// A point `radius` from the middle, `degrees` clockwise from up (y down).
function polar(degrees: number, radius: number): VectorPoint {
  const radians = (degrees * Math.PI) / 180;
  return [Math.sin(radians) * radius, -Math.cos(radians) * radius];
}

/**
 * A polygon's, star's or gear's corners around a middle at 0, 0, its
 * points (or teeth) 1 away, turned `rotation` degrees clockwise.
 */
function unitOutline(shape: VectorParametric, rotation = shape.rotation ?? 0): VectorPoint[] {
  const points: VectorPoint[] = [];
  if (shape.type === 'polygon') {
    for (let i = 0; i < shape.sides; i++) {
      points.push(polar(rotation + (360 * i) / shape.sides, 1));
    }
  } else if (shape.type === 'star') {
    const inner = shape.inner / 100;
    for (let i = 0; i < shape.points * 2; i++) {
      points.push(polar(rotation + (180 * i) / shape.points, i % 2 ? inner : 1));
    }
  } else {
    const pitch = 360 / shape.teeth;
    const root = 1 - shape.depth / 100;
    for (let i = 0; i < shape.teeth; i++) {
      const middle = rotation + pitch * i;
      points.push(
        polar(middle - pitch * GEAR_ROOT_HALF, root),
        polar(middle - pitch * GEAR_TIP_HALF, 1),
        polar(middle + pitch * GEAR_TIP_HALF, 1),
        polar(middle + pitch * GEAR_ROOT_HALF, root),
      );
    }
  }
  return points;
}

function pointBounds(points: VectorPoint[]) {
  return {
    minX: Math.min(...points.map(([x]) => x)),
    maxX: Math.max(...points.map(([x]) => x)),
    minY: Math.min(...points.map(([, y]) => y)),
    maxY: Math.max(...points.map(([, y]) => y)),
  };
}

function boxOf(shape: VectorBox) {
  return {
    minX: Math.min(shape.from[0], shape.to[0]),
    maxX: Math.max(shape.from[0], shape.to[0]),
    minY: Math.min(shape.from[1], shape.to[1]),
    maxY: Math.max(shape.from[1], shape.to[1]),
  };
}

/**
 * How wide a polygon, star or gear is for its height when not stretched,
 * as turned. Shift keeps this while drawing.
 */
export function shapeAspect(shape: VectorParametric, rotation = shape.rotation ?? 0) {
  const bounds = pointBounds(unitOutline(shape, rotation));
  const height = bounds.maxY - bounds.minY;
  return height > EPSILON ? (bounds.maxX - bounds.minX) / height : 1;
}

/**
 * Where a polygon's, star's or gear's middle is and how far it is
 * stretched across and down (pixels per unit, see unitOutline()) to fill
 * its box.
 */
export function shapeFrame(shape: VectorParametric): { center: VectorPoint; scale: VectorPoint } {
  const unit = pointBounds(unitOutline(shape));
  const box = boxOf(shape);
  const scaleX = unit.maxX - unit.minX > EPSILON ? (box.maxX - box.minX) / (unit.maxX - unit.minX) : 0;
  const scaleY = unit.maxY - unit.minY > EPSILON ? (box.maxY - box.minY) / (unit.maxY - unit.minY) : 0;
  return {
    center: [box.minX - unit.minX * scaleX, box.minY - unit.minY * scaleY],
    scale: [scaleX, scaleY],
  };
}

/**
 * A polygon, star or gear with its box set from where its middle goes
 * and how far it is stretched (see shapeFrame()), as turned now. Corners
 * on the nearest pixels.
 */
export function placeShape<T extends VectorParametric>(shape: T, center: VectorPoint, scale: VectorPoint): T {
  const unit = pointBounds(unitOutline(shape));
  const from: VectorPoint = [snapAnchor(center[0] + unit.minX * scale[0]), snapAnchor(center[1] + unit.minY * scale[1])];
  const to: VectorPoint = [snapAnchor(center[0] + unit.maxX * scale[0]), snapAnchor(center[1] + unit.maxY * scale[1])];
  return withBox(shape, from, [Math.max(from[0], to[0]), Math.max(from[1], to[1])]);
}

// Nearest whole number, halves away from `center`, so shapes the same
// either side of their middle stay so on pixels.
function roundFrom(value: number, center: number) {
  const exact = +value.toFixed(6);
  return (exact >= center ? Math.round(exact) : -Math.round(-exact)) + 0;
}

/**
 * A polygon's, star's or gear's outline as a closed path of straight
 * lines, its corners on the pixels nearest where they fall in its box.
 * Corners landing on the same pixel are one anchor. A gear's hole is
 * apart, see gearHole().
 *
 * A polygon's, star's or gear's corner radius rounds each corner (a
 * star's inner ones and a gear's roots too): a circle's arc of that radius
 * (one cubic curve) touching both sides, see roundCorners().
 */
export function shapeOutline(shape: VectorParametric): VectorPath {
  const sharp = sharpOutline(shape);
  const radius = shape.radius ?? 0;
  if (radius <= 0 || sharp.nodes.length < 3) { return sharp; }
  const box = boxOf(shape);
  return roundCorners(sharp, radius, [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2]);
}

/**
 * A closed path of straight lines with each corner cut to a circle's arc
 * of `radius` touching both its sides: an anchor where it meets each side
 * (on the pixel nearest, halves away from `middle`), a cubic curve between
 * them. On short sides the arcs are smaller, meeting halfway at most, where
 * their anchors are one (smooth). Corners too flat to round stay.
 */
function roundCorners(path: VectorPath, radius: number, middle: VectorPoint): VectorPath {
  const corners = path.nodes.map(({ point }) => point);
  const count = corners.length;
  const place = (point: VectorPoint): VectorPoint => [roundFrom(point[0], middle[0]), roundFrom(point[1], middle[1])];
  const nodes: VectorNode[] = [];
  const push = (node: VectorNode) => {
    const last = nodes[nodes.length - 1];
    if (last && samePoint(last.point, node.point)) {
      // Arcs meeting halfway: one smooth anchor with both handles.
      if (node.out) { last.out = node.out; }
      if (last.in && last.out) { last.smooth = true; }
      return;
    }
    nodes.push(node);
  };
  corners.forEach((corner, i) => {
    const before = corners[(i + count - 1) % count];
    const after = corners[(i + 1) % count];
    const lengthBefore = distance(corner, before);
    const lengthAfter = distance(corner, after);
    const u = unit(before[0] - corner[0], before[1] - corner[1]);
    const v = unit(after[0] - corner[0], after[1] - corner[1]);
    if (!u || !v) {
      push({ point: [...corner] });
      return;
    }
    // Angle inside the corner, near 180 degrees when it's almost flat.
    const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
    const half = Math.tan(angle / 2);
    if (angle > Math.PI - 1e-3 || half < EPSILON) {
      push({ point: [...corner] });
      return;
    }
    // How far along each side the arc starts, at most halfway.
    const along = Math.min(radius / half, lengthBefore / 2, lengthAfter / 2);
    const start = place([corner[0] + u[0] * along, corner[1] + u[1] * along]);
    const end = place([corner[0] + v[0] * along, corner[1] + v[1] * along]);
    if (samePoint(start, corner) || samePoint(end, corner) || samePoint(start, end)) {
      push({ point: [...corner] });
      return;
    }
    // A circle's arc as one cubic curve: handles 4/3 tan(sweep / 4) of the
    // radius it draws, along the sides toward the corner.
    const sweep = Math.PI - angle;
    const handle = (4 / 3) * Math.tan(sweep / 4) * along * half;
    push({ point: start, out: [snapHandle(start[0] - u[0] * handle), snapHandle(start[1] - u[1] * handle)] });
    push({ point: end, in: [snapHandle(end[0] - v[0] * handle), snapHandle(end[1] - v[1] * handle)] });
  });
  // The last arc meeting the first.
  while (nodes.length > 1 && samePoint(nodes[0].point, nodes[nodes.length - 1].point)) {
    const last = nodes.pop()!;
    if (last.in) { nodes[0].in = last.in; }
    if (nodes[0].in && nodes[0].out) { nodes[0].smooth = true; }
  }
  return { type: 'path', nodes, closed: nodes.length > 1 };
}

/**
 * A path with each rounded corner (a node's `radius`) cut to a circle's
 * arc touching both its sides, as roundCorners() does for a polygon's: an
 * anchor where it meets each side, a cubic curve between. Only corner
 * anchors (no handles) between two straight sides round, each arc at most
 * halfway along them; an open path's ends stay. The path itself when no
 * corner rounds, so it's cheap to call on any path before drawing it.
 */
export function roundPath(path: VectorPath): VectorPath {
  const { nodes } = path;
  const count = nodes.length;
  const rounds = (index: number) => {
    const node = nodes[index];
    if (!node.radius || node.radius <= 0 || node.in || node.out || count < 3) { return false; }
    if (!path.closed && (index === 0 || index === count - 1)) { return false; }
    const before = nodes[(index + count - 1) % count];
    const after = nodes[(index + 1) % count];
    return !before.out && !after.in;
  };
  if (!nodes.some((_, index) => rounds(index))) { return path; }
  const xs = nodes.map(({ point }) => point[0]);
  const ys = nodes.map(({ point }) => point[1]);
  const middle: VectorPoint = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const place = (point: VectorPoint): VectorPoint => [roundFrom(point[0], middle[0]), roundFrom(point[1], middle[1])];
  const result: VectorNode[] = [];
  const push = (node: VectorNode) => {
    const last = result[result.length - 1];
    if (last && samePoint(last.point, node.point)) {
      // Arcs meeting halfway: one smooth anchor with both handles.
      if (node.out) { last.out = node.out; }
      if (last.in && last.out) { last.smooth = true; }
      return;
    }
    result.push(node);
  };
  const keep = (node: VectorNode) => {
    const copy: VectorNode = { point: [...node.point] };
    if (node.in) { copy.in = [...node.in]; }
    if (node.out) { copy.out = [...node.out]; }
    if (node.smooth) { copy.smooth = true; }
    return copy;
  };
  nodes.forEach((node, index) => {
    if (!rounds(index)) {
      push(keep(node));
      return;
    }
    const corner = node.point;
    const before = nodes[(index + count - 1) % count].point;
    const after = nodes[(index + 1) % count].point;
    const u = unit(before[0] - corner[0], before[1] - corner[1]);
    const v = unit(after[0] - corner[0], after[1] - corner[1]);
    if (!u || !v) {
      push(keep(node));
      return;
    }
    const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
    const half = Math.tan(angle / 2);
    if (angle > Math.PI - 1e-3 || half < EPSILON) {
      push(keep(node));
      return;
    }
    const along = Math.min(node.radius! / half, distance(corner, before) / 2, distance(corner, after) / 2);
    const start = place([corner[0] + u[0] * along, corner[1] + u[1] * along]);
    const end = place([corner[0] + v[0] * along, corner[1] + v[1] * along]);
    if (samePoint(start, corner) || samePoint(end, corner) || samePoint(start, end)) {
      push(keep(node));
      return;
    }
    const sweep = Math.PI - angle;
    const handle = (4 / 3) * Math.tan(sweep / 4) * along * half;
    push({ point: start, out: [snapHandle(start[0] - u[0] * handle), snapHandle(start[1] - u[1] * handle)] });
    push({ point: end, in: [snapHandle(end[0] - v[0] * handle), snapHandle(end[1] - v[1] * handle)] });
  });
  if (path.closed) {
    while (result.length > 1 && samePoint(result[0].point, result[result.length - 1].point)) {
      const last = result.pop()!;
      if (last.in) { result[0].in = last.in; }
      if (result[0].in && result[0].out) { result[0].smooth = true; }
    }
  }
  return { type: 'path', nodes: result, closed: path.closed && result.length > 1 };
}

/**
 * A polygon's, star's or gear's corners as a closed path of straight
 * lines, see shapeOutline().
 */
function sharpOutline(shape: VectorParametric): VectorPath {
  const { center, scale } = shapeFrame(shape);
  const box = boxOf(shape);
  const middleX = (box.minX + box.maxX) / 2;
  const middleY = (box.minY + box.maxY) / 2;
  const nodes: VectorNode[] = [];
  unitOutline(shape).forEach(([x, y]) => {
    const point: VectorPoint = [
      Math.max(box.minX, Math.min(box.maxX, roundFrom(center[0] + x * scale[0], middleX))),
      Math.max(box.minY, Math.min(box.maxY, roundFrom(center[1] + y * scale[1], middleY))),
    ];
    const last = nodes[nodes.length - 1];
    if (!last || !samePoint(last.point, point)) {
      nodes.push({ point });
    }
  });
  while (nodes.length > 1 && samePoint(nodes[0].point, nodes[nodes.length - 1].point)) {
    nodes.pop();
  }
  return { type: 'path', nodes, closed: nodes.length > 1 };
}

/**
 * A gear's hole: an ellipse around its middle, null for none. No larger
 * than most of the gear inside its teeth.
 */
export function gearHole(shape: VectorShape): VectorEllipse | null {
  if (shape.type !== 'gear' || shape.hole <= 0) { return null; }
  const radius = Math.min(shape.hole / 100, (1 - shape.depth / 100) * GEAR_HOLE_MAX);
  const { center, scale } = shapeFrame(shape);
  const [cx, cy] = center;
  return {
    type: 'ellipse',
    from: [roundFrom(cx - radius * scale[0], cx), roundFrom(cy - radius * scale[1], cy)],
    to: [roundFrom(cx + radius * scale[0], cx), roundFrom(cy + radius * scale[1], cy)],
  };
}

/**
 * Whether a shape is a rectangle with square corners, drawn as a box.
 */
function isSquareRectangle(shape: VectorShape): shape is VectorRectangle {
  return shape.type === 'rectangle' && rectangleRadius(shape) === 0;
}

/**
 * A rounded rectangle's pixels, by row: the first and last column each
 * covers. In a corner of radius r, a pixel is covered when its center is
 * within r of the corner's center (r pixels in from both sides), so the
 * corner's curve starts r pixels along each side, ex: r 1 leaves out the
 * corner pixel, r 2 a step of two, r 3 a step of three then one, one. Each
 * radius draws a different corner.
 */
function roundedRectangleRows(shape: VectorRectangle) {
  const minX = Math.min(shape.from[0], shape.to[0]);
  const maxX = Math.max(shape.from[0], shape.to[0]);
  const minY = Math.min(shape.from[1], shape.to[1]);
  const maxY = Math.max(shape.from[1], shape.to[1]);
  const r = rectangleRadius(shape);
  const rows = new Map<number, [number, number]>();
  for (let y = minY; y <= maxY; y++) {
    // Rows from the corner's center, in its rows.
    const fromCenter = Math.max(0, minY + r - y, y - (maxY - r));
    const inset = fromCenter === 0 ? 0 : Math.ceil(r - Math.sqrt(r * r - fromCenter * fromCenter) - EPSILON);
    rows.set(y, [minX + inset, maxX - inset]);
  }
  return rows;
}

/**
 * Pixels a rounded rectangle covers, see roundedRectangleRows().
 */
function roundedRectangleFill(shape: VectorRectangle): Cell[] {
  const cells: Cell[] = [];
  roundedRectangleRows(shape).forEach(([left, right], y) => {
    for (let x = left; x <= right; x++) {
      cells.push({ x, y });
    }
  });
  return cells;
}

/**
 * A rounded rectangle's one pixel outline: the pixels it covers beside
 * (not across a corner from) one it doesn't, so its fill stays inside it.
 */
function roundedRectangleCells(shape: VectorRectangle): Cell[] {
  const rows = roundedRectangleRows(shape);
  const covers = (x: number, y: number) => {
    const row = rows.get(y);
    return !!row && x >= row[0] && x <= row[1];
  };
  return roundedRectangleFill(shape).filter(({ x, y }) => (
    !covers(x - 1, y) || !covers(x + 1, y) || !covers(x, y - 1) || !covers(x, y + 1)
  ));
}

/**
 * A path's segments as cubic curves, from each anchor (and its out
 * handle) to the next (and its in handle). Closed paths end at the first.
 */
export function pathSegments(path: VectorPath): Segment[] {
  const shape = roundPath(path);
  const { nodes } = shape;
  const segments: Segment[] = [];
  const count = shape.closed && nodes.length > 1 ? nodes.length : nodes.length - 1;
  for (let i = 0; i < count; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    segments.push([a.point, a.out ?? a.point, b.in ?? b.point, b.point]);
  }
  return segments;
}

export function bezierPoint([p0, c1, c2, p3]: Segment, t: number): VectorPoint {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [
    a * p0[0] + b * c1[0] + c * c2[0] + d * p3[0],
    a * p0[1] + b * c1[1] + c * c2[1] + d * p3[1],
  ];
}

function distance(a: VectorPoint, b: VectorPoint) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/**
 * Whether a segment is drawn straight: both handles lie on the line
 * between its anchors (or on them), so the curve stays on that line.
 */
export function isStraightSegment([p0, c1, c2, p3]: Segment) {
  const dx = p3[0] - p0[0];
  const dy = p3[1] - p0[1];
  const length = dx * dx + dy * dy;
  const onLine = (point: VectorPoint) => {
    if (length === 0) { return samePoint(point, p0); }
    const cross = (point[0] - p0[0]) * dy - (point[1] - p0[1]) * dx;
    if (Math.abs(cross) > EPSILON) { return false; }
    const t = ((point[0] - p0[0]) * dx + (point[1] - p0[1]) * dy) / length;
    return t >= -EPSILON && t <= 1 + EPSILON;
  };
  return onLine(c1) && onLine(c2);
}

/**
 * Pixels of a straight line, the same whichever end it starts from.
 */
function lineCells(from: VectorPoint, to: VectorPoint): Cell[] {
  const flip = from[0] > to[0] || (from[0] === to[0] && from[1] > to[1]);
  const [start, end] = flip ? [to, from] : [from, to];
  const cells = getLinePixels(start[0], start[1], end[0], end[1]);
  return flip ? cells.reverse() : cells;
}

/**
 * A straight line's pixels from `from` to `to` (both on pixels), one in
 * each column (or row, when steeper) at the nearest pixel to the line.
 * Exactly halfway between two, the one nearer `middle`; on the middle,
 * the one toward the end farther from it the other way (else the lower
 * right one). Flipped or turned a quarter about the middle, a line draws
 * the same pixels flipped or turned.
 */
function symmetricLineCells(from: VectorPoint, to: VectorPoint, middle: VectorPoint): Cell[] {
  const [x0, y0] = from;
  const [x1, y1] = to;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  if (steps === 0) { return [{ x: x0, y: y0 }]; }
  // Nearest whole number on an axis (0 across, 1 down), halves toward the
  // middle.
  const nearest = (value: number, axis: 0 | 1) => {
    const exact = +value.toFixed(9);
    const floor = Math.floor(exact);
    if (exact - floor !== 0.5) { return Math.round(exact); }
    let toward = middle[axis];
    if (exact === toward) {
      // On the middle: toward the end farther from it the other way.
      const other = axis === 0 ? 1 : 0;
      const gap = Math.abs(from[other] - middle[other]) - Math.abs(to[other] - middle[other]);
      toward = gap > 0 ? from[axis] : gap < 0 ? to[axis] : Infinity;
    }
    return toward < exact ? floor : floor + 1;
  };
  const cells: Cell[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    cells.push(Math.abs(dx) >= Math.abs(dy)
      ? { x: x0 + Math.sign(dx) * i, y: nearest(y0 + dy * t, 1) + 0 }
      : { x: nearest(x0 + dx * t, 0) + 0, y: y0 + Math.sign(dy) * i });
  }
  return cells;
}

/**
 * Nearest pixel to a curve point. Exactly halfway between two (where a
 * curve only touches the middle, ex: its top at y = 1.5), it stays on the
 * pixel the curve came from, so a curve's peak doesn't grow a one pixel
 * bump on one side and not the other.
 */
function roundOnCurve(value: number, previous: number) {
  const floor = Math.floor(value);
  if (Math.abs(value - floor - 0.5) < EPSILON && (previous === floor || previous === floor + 1)) {
    return previous;
  }
  return Math.round(value);
}

// A pixel of an outline and how far its center is from the true outline.
type ChainCell = Cell & { gap: number };

/**
 * Pixels a curve passes through, its anchors included, every step to a
 * neighbor (8-connected). Sampled at most an eighth of a pixel apart, each
 * sample on its nearest pixel.
 */
function curveCells(segment: Segment): ChainCell[] {
  const [p0, c1, c2, p3] = segment;
  const length = distance(p0, c1) + distance(c1, c2) + distance(c2, p3);
  const steps = Math.max(8, Math.ceil(length * 8));
  const cells: ChainCell[] = [{ x: p0[0], y: p0[1], gap: 0 }];
  for (let i = 1; i <= steps; i++) {
    const [x, y] = i === steps ? p3 : bezierPoint(segment, i / steps);
    const last = cells[cells.length - 1];
    const cell = { x: roundOnCurve(x, last.x), y: roundOnCurve(y, last.y) };
    const gap = Math.hypot(x - cell.x, y - cell.y);
    if (cell.x === last.x && cell.y === last.y) {
      last.gap = Math.min(last.gap, gap);
      continue;
    }
    if (Math.abs(cell.x - last.x) > 1 || Math.abs(cell.y - last.y) > 1) {
      cells.push(...strokeCells(last.x, last.y, cell.x, cell.y).map((step) => ({ ...step, gap: 0.5 })));
      cells[cells.length - 1].gap = gap;
    } else {
      cells.push({ ...cell, gap });
    }
  }
  return cells;
}

/**
 * Pixels of a path's outline in drawing order: straight segments as
 * lines, curves through their nearest pixels.
 *
 * Where a curve steps around the corner of an L, the corner pixel is left
 * out so the outline stays one pixel thin (pixel perfect), never an
 * anchor's. When Ls overlap (a stair step, either pixel could go) the one
 * farther from the true curve goes, so the result doesn't depend on which
 * way the path runs and mirrored curves draw mirrored.
 *
 * With a `middle` (a polygon's, star's or gear's), a straight segment
 * passing exactly between two pixels takes the one nearer it, so shapes
 * the same either side of it draw so, see symmetricLineCells(). Else
 * lines are drawn as the pixel line tool draws them, from their left end.
 */
export function pathCells(path: VectorPath, middle?: VectorPoint): Cell[] {
  const shape = roundPath(path);
  const { nodes } = shape;
  if (nodes.length === 0) { return []; }
  if (nodes.length === 1) {
    return [{ x: nodes[0].point[0], y: nodes[0].point[1] }];
  }
  const anchors = new Set(nodes.map(({ point }) => `${point[0]},${point[1]}`));
  const isAnchor = (cell: Cell) => anchors.has(`${cell.x},${cell.y}`);
  const chain: ChainCell[] = [];
  const add = (cell: ChainCell) => {
    const last = chain[chain.length - 1];
    if (last && last.x === cell.x && last.y === cell.y) {
      last.gap = Math.min(last.gap, cell.gap);
      return;
    }
    // Back to the pixel of a step ago (a curve wobbling across a pixel
    // edge): the pixel between is a spur.
    const before = chain[chain.length - 2];
    if (before && before.x === cell.x && before.y === cell.y && !isAnchor(last)) {
      chain.pop();
      before.gap = Math.min(before.gap, cell.gap);
      return;
    }
    chain.push({ ...cell });
  };
  pathSegments(shape).forEach((segment) => {
    const line = middle ? symmetricLineCells(segment[0], segment[3], middle) : null;
    const cells = isStraightSegment(segment)
      ? (line ?? lineCells(segment[0], segment[3])).map((cell) => ({ ...cell, gap: 0 }))
      : curveCells(segment);
    cells.forEach(add);
  });
  // Drop L corners, farthest from the curve first.
  const isCorner = (index: number) => !isAnchor(chain[index])
    && isPixelPerfectCorner(chain[index - 1], chain[index], chain[index + 1]);
  for (;;) {
    let best = -1;
    for (let i = 1; i < chain.length - 1; i++) {
      if (!isCorner(i)) { continue; }
      const a = chain[i];
      const b = chain[best];
      const farther = !b
        || a.gap > b.gap + EPSILON
        || (Math.abs(a.gap - b.gap) <= EPSILON && (a.y < b.y || (a.y === b.y && a.x < b.x)));
      if (farther) {
        best = i;
      }
    }
    if (best === -1) { break; }
    chain.splice(best, 1);
  }
  return chain.map(({ x, y }) => ({ x, y }));
}

/**
 * Pixels of a shape's outline. Rectangles and ellipses are drawn like the
 * pixel tools draw them, between two corner pixels; rounded corners see
 * roundedRectangleRows().
 */
export function shapeCells(shape: VectorShape): Cell[] {
  if (shape.type === 'rectangle' && !isSquareRectangle(shape)) {
    return roundedRectangleCells(shape);
  }
  if (shape.type === 'rectangle') {
    const [x0, y0] = shape.from;
    const [x1, y1] = shape.to;
    return getRectangleOutlinePixels(x0, y0, x1, y1);
  }
  if (shape.type === 'ellipse') {
    const [x0, y0] = shape.from;
    const [x1, y1] = shape.to;
    return getEllipseOutlinePixels(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1));
  }
  if (isParametricShape(shape)) {
    const hole = gearHole(shape);
    const outline = parametricCells(shape);
    return hole ? mergeCells(outline, shapeCells(hole)) : outline;
  }
  return pathCells(shape);
}

// A polygon's, star's or gear's outline pixels, a gear's hole left out:
// see shapeOutline(), its lines even about its middle.
function parametricCells(shape: VectorParametric): Cell[] {
  const box = boxOf(shape);
  return pathCells(shapeOutline(shape), [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2]);
}

// Cells of both, each once.
function mergeCells(a: Cell[], b: Cell[]): Cell[] {
  const seen = new Set(a.map(({ x, y }) => `${x},${y}`));
  return [...a, ...b.filter(({ x, y }) => !seen.has(`${x},${y}`))];
}

// Cells of `cells` not in `remove`.
function withoutCells(cells: Cell[], remove: Cell[]): Cell[] {
  const gone = new Set(remove.map(({ x, y }) => `${x},${y}`));
  return cells.filter(({ x, y }) => !gone.has(`${x},${y}`));
}

// The pixels an outline encloses, less the outline.
function insideCells(outline: Cell[]): Cell[] {
  return withoutCells(enclosedCells(outline), outline);
}

function cellBounds(cells: Cell[]): VectorBounds | null {
  if (cells.length === 0) { return null; }
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  cells.forEach(({ x, y }) => {
    bounds.minX = Math.min(bounds.minX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.maxY = Math.max(bounds.maxY, y);
  });
  return bounds;
}

/**
 * The outline and every pixel it encloses: those a 4-way flood from
 * outside can't reach without crossing the outline.
 */
function enclosedCells(outline: Cell[]): Cell[] {
  const bounds = cellBounds(outline);
  if (!bounds) { return []; }
  // One pixel of room on every side to flood from.
  const left = bounds.minX - 1;
  const top = bounds.minY - 1;
  const width = bounds.maxX - bounds.minX + 3;
  const height = bounds.maxY - bounds.minY + 3;
  // 0 open, 1 outline, 2 reached from outside
  const grid = new Uint8Array(width * height);
  outline.forEach(({ x, y }) => {
    grid[(y - top) * width + (x - left)] = 1;
  });
  const stack = [0];
  grid[0] = 2;
  while (stack.length) {
    const index = stack.pop()!;
    const x = index % width;
    const y = (index - x) / width;
    const next = [
      x > 0 ? index - 1 : -1,
      x < width - 1 ? index + 1 : -1,
      y > 0 ? index - width : -1,
      y < height - 1 ? index + width : -1,
    ];
    next.forEach((neighbor) => {
      if (neighbor !== -1 && grid[neighbor] === 0) {
        grid[neighbor] = 2;
        stack.push(neighbor);
      }
    });
  }
  const cells: Cell[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (grid[y * width + x] !== 2) {
        cells.push({ x: x + left, y: y + top });
      }
    }
  }
  return cells;
}

/**
 * Pixels a closed shape's fill covers, its outline included. None for open
 * paths.
 */
export function shapeFillCells(shape: VectorShape): Cell[] {
  if (!isClosedShape(shape)) { return []; }
  if (shape.type === 'rectangle' && !isSquareRectangle(shape)) {
    return roundedRectangleFill(shape);
  }
  // A gear's hole cut out, its outline kept as the gear's is.
  const hole = gearHole(shape);
  if (hole && isParametricShape(shape)) {
    return withoutCells(enclosedCells(parametricCells(shape)), insideCells(shapeCells(hole)));
  }
  return enclosedCells(shapeCells(shape));
}

/**
 * Where the vector's stroke lies: its align for closed shapes, else
 * centered.
 */
export function vectorAlign(vector: Vector): VectorAlign {
  return isClosedShape(vector.shape) ? vector.align ?? 'center' : 'center';
}

/**
 * How far (right and down) the vector's outline is drawn from its points:
 * half a pixel for a centered stroke of even weight, onto the grid lines
 * so it covers whole pixels either side, else 0.
 */
export function vectorNudge(vector: Vector): number {
  const weight = vector.weight ?? 1;
  return weight > 1 && weight % 2 === 0 && vectorAlign(vector) === 'center' ? 0.5 : 0;
}

/**
 * Pixels past the one pixel outline a stroke reaches: before it (left and
 * up) and after it (right and down), outward and inward.
 */
function strokeReach(weight: number, align: VectorAlign) {
  if (align === 'inner') { return { outBefore: 0, outAfter: 0, inBefore: weight - 1, inAfter: weight - 1 }; }
  if (align === 'outer') { return { outBefore: weight - 1, outAfter: weight - 1, inBefore: 0, inAfter: 0 }; }
  // Odd weights evenly, even ones a pixel more right and down.
  const before = Math.floor((weight - 1) / 2);
  const after = weight - 1 - before;
  return { outBefore: before, outAfter: after, inBefore: after, inAfter: before };
}

/**
 * A rectangle's stroke: the box it reaches out to, less the box inside
 * it. Corners stay square.
 */
function rectangleStrokeCells(shape: VectorRectangle, weight: number, align: VectorAlign): Cell[] {
  const minX = Math.min(shape.from[0], shape.to[0]);
  const maxX = Math.max(shape.from[0], shape.to[0]);
  const minY = Math.min(shape.from[1], shape.to[1]);
  const maxY = Math.max(shape.from[1], shape.to[1]);
  const { outBefore, outAfter, inBefore, inAfter } = strokeReach(weight, align);
  const holeMinX = minX + inBefore + 1;
  const holeMaxX = maxX - inAfter - 1;
  const holeMinY = minY + inBefore + 1;
  const holeMaxY = maxY - inAfter - 1;
  const cells: Cell[] = [];
  for (let y = minY - outBefore; y <= maxY + outAfter; y++) {
    for (let x = minX - outBefore; x <= maxX + outAfter; x++) {
      if (x >= holeMinX && x <= holeMaxX && y >= holeMinY && y <= holeMaxY) { continue; }
      cells.push({ x, y });
    }
  }
  return cells;
}

function unit(dx: number, dy: number): VectorPoint | null {
  const length = Math.hypot(dx, dy);
  return length > EPSILON ? [dx / length, dy / length] : null;
}

// Direction a segment leaves its first anchor, null if it has no length.
function startTangent([p0, c1, c2, p3]: Segment) {
  for (const point of [c1, c2, p3]) {
    const direction = unit(point[0] - p0[0], point[1] - p0[1]);
    if (direction) { return direction; }
  }
  return null;
}

// Direction a segment reaches its last anchor, null if it has no length.
function endTangent([p0, c1, c2, p3]: Segment) {
  for (const point of [c2, c1, p0]) {
    const direction = unit(p3[0] - point[0], p3[1] - point[1]);
    if (direction) { return direction; }
  }
  return null;
}

/**
 * A shape's true outline as short straight pieces (curves at most a
 * quarter pixel long), its corners (anchors where the direction turns)
 * and, for open paths, its ends with the direction out of them.
 */
function strokeOutline(shape: VectorEllipse | VectorPath) {
  const points: VectorPoint[] = [];
  // index: where the corner is in points (0 for a closed path's first).
  const corners: { point: VectorPoint; before: VectorPoint; after: VectorPoint; index: number }[] = [];
  const ends: { point: VectorPoint; out: VectorPoint }[] = [];
  if (shape.type === 'ellipse') {
    const cx = (shape.from[0] + shape.to[0]) / 2;
    const cy = (shape.from[1] + shape.to[1]) / 2;
    const rx = Math.abs(shape.to[0] - shape.from[0]) / 2;
    const ry = Math.abs(shape.to[1] - shape.from[1]) / 2;
    const steps = Math.max(32, Math.ceil(2 * Math.PI * Math.max(rx, ry) * 4));
    for (let i = 0; i <= steps; i++) {
      const angle = (i / steps) * 2 * Math.PI;
      points.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]);
    }
    return { points, corners, ends };
  }
  const segments = pathSegments(shape);
  if (segments.length === 0) { return { points, corners, ends }; }
  points.push(segments[0][0]);
  const starts: number[] = [];
  segments.forEach((segment) => {
    starts.push(points.length - 1);
    if (isStraightSegment(segment)) {
      points.push(segment[3]);
      return;
    }
    const [p0, c1, c2, p3] = segment;
    const steps = Math.max(4, Math.ceil((distance(p0, c1) + distance(c1, c2) + distance(c2, p3)) * 4));
    for (let i = 1; i <= steps; i++) {
      points.push(i === steps ? p3 : bezierPoint(segment, i / steps));
    }
  });
  const closed = shape.closed && shape.nodes.length > 1;
  segments.forEach((segment, index) => {
    if (index === 0 && !closed) { return; }
    const previous = segments[(index - 1 + segments.length) % segments.length];
    const before = endTangent(previous);
    const after = startTangent(segment);
    if (before && after) {
      corners.push({ point: segment[0], before, after, index: starts[index] });
    }
  });
  if (!closed) {
    const first = startTangent(segments[0]);
    const last = endTangent(segments[segments.length - 1]);
    if (first) { ends.push({ point: segments[0][0], out: [-first[0], -first[1]] }); }
    if (last) { ends.push({ point: segments[segments.length - 1][3], out: last }); }
  }
  return { points, corners, ends };
}

// Longest miter, in half stroke widths, past which a corner is cut (SVG's
// default).
const MITER_LIMIT = 4;

/**
 * An ellipse's, path's or rounded rectangle's stroke wider than a pixel:
 * pixels whose centers are within half the weight of the true outline
 * (moved by vectorNudge(), a rounded rectangle's see rectanglePath()), or
 * for an inner or outer stroke within the weight less half a pixel and on
 * its side of the one pixel outline, which is kept. Corners are joined and
 * open ends capped as `style` says, see VectorJoin and VectorCap.
 */
function bandStrokeCells(
  shape: VectorRectangle | VectorEllipse | VectorPath,
  weight: number,
  align: VectorAlign,
  // Its one pixel outline, when not drawn as a path's, see parametricCells().
  outline: Cell[] = shapeCells(shape),
  style: { join?: VectorJoin; cap?: VectorCap } = {},
): Cell[] {
  const join = style.join ?? 'miter';
  const cap = style.cap ?? 'butt';
  const nudge = align === 'center' && weight % 2 === 0 ? 0.5 : 0;
  const reach = align === 'center' ? weight / 2 : weight - 0.5;
  const key = (x: number, y: number) => `${x},${y}`;
  const onOutline = new Set(outline.map(({ x, y }) => key(x, y)));
  const enclosed = align === 'center' ? null : new Set(enclosedCells(outline).map(({ x, y }) => key(x, y)));
  const allowed = (x: number, y: number) => {
    if (!enclosed) { return true; }
    const name = key(x, y);
    return align === 'inner' ? enclosed.has(name) : !enclosed.has(name) || onOutline.has(name);
  };
  const cells = new Map<string, Cell>();
  const add = (x: number, y: number) => {
    const name = key(x, y);
    if (!cells.has(name) && allowed(x, y)) {
      cells.set(name, { x, y });
    }
  };
  // An even centered stroke moves off the outline, else it covers it.
  if (!nudge) {
    outline.forEach(({ x, y }) => cells.set(key(x, y), { x, y }));
  }
  const { points, corners, ends } = strokeOutline(shape.type === 'rectangle' ? rectanglePath(shape) : shape);
  // Pieces this close (along the outline) to an end may reach past it.
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]));
  }
  const total = lengths[lengths.length - 1];
  // Round caps are the pieces' own round ends.
  const [start, end] = cap === 'round' ? [] : ends;
  // Ends are cut square half a pixel past the end anchor (its pixel's
  // edge), square caps half the stroke's width past it.
  const capReach = cap === 'square' ? Math.max(0.5, reach) : 0.5;
  const pastEnd = (x: number, y: number, cut: { point: VectorPoint; out: VectorPoint } | undefined) => !!cut
    && (x - cut.point[0]) * cut.out[0] + (y - cut.point[1]) * cut.out[1] > capReach + EPSILON;
  // Turning corners: where each piece meets one, see turnSide().
  const turns = corners.filter((corner) => turnSide(corner.before, corner.after) !== 0);
  // Beveled corners: the pieces either side stop square at the corner.
  const cutBefore = new Set<number>();
  const cutAfter = new Set<number>();
  if (join === 'bevel') {
    turns.forEach(({ index }) => {
      cutAfter.add(index + 1);
      cutBefore.add(index === 0 ? points.length - 1 : index);
    });
  }
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const dx = bx - ax;
    const dy = by - ay;
    const length2 = dx * dx + dy * dy;
    const nearStart = !!start && lengths[i - 1] < reach + 1;
    const nearEnd = !!end && total - lengths[i] < reach + 1;
    const first = !!start && i === 1;
    const last = !!end && i === points.length - 1;
    const cutFrom = cutAfter.has(i);
    const cutTo = cutBefore.has(i);
    const left = Math.floor(Math.min(ax, bx) + nudge - reach) - 1;
    const right = Math.ceil(Math.max(ax, bx) + nudge + reach) + 1;
    const top = Math.floor(Math.min(ay, by) + nudge - reach) - 1;
    const bottom = Math.ceil(Math.max(ay, by) + nudge + reach) + 1;
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const qx = x - nudge;
        const qy = y - nudge;
        const t = length2 ? ((qx - ax) * dx + (qy - ay) * dy) / length2 : 0;
        if (length2 && ((cutFrom && t < -EPSILON) || (cutTo && t > 1 + EPSILON))) { continue; }
        let gap: number;
        if (length2 && ((first && t < 0) || (last && t > 1))) {
          // Past an end: how far from the line, the end cut limits it.
          gap = Math.abs((qx - ax) * dy - (qy - ay) * dx) / Math.sqrt(length2);
        } else {
          const along = Math.max(0, Math.min(1, t));
          gap = Math.hypot(qx - (ax + along * dx), qy - (ay + along * dy));
        }
        if (gap > reach + EPSILON) { continue; }
        if ((nearStart && pastEnd(x, y, start)) || (nearEnd && pastEnd(x, y, end))) { continue; }
        add(x, y);
      }
    }
  }
  // Round corners are the pieces' own round ends. Mitered ones reach to
  // the point where the stroke's edges meet, outside the turn (past the
  // limit, rounded), beveled ones to the line across their two edges' ends.
  turns.forEach(({ point, before, after }) => {
    if (join === 'round') { return; }
    const side = turnSide(before, after);
    const n1: VectorPoint = [side * before[1], -side * before[0]];
    const n2: VectorPoint = [side * after[1], -side * after[0]];
    const [px, py] = point;
    let kite: VectorPoint[];
    if (join === 'bevel') {
      kite = [[px, py], [px + n1[0] * reach, py + n1[1] * reach], [px + n2[0] * reach, py + n2[1] * reach]];
    } else {
      const miter = unit(n1[0] + n2[0], n1[1] + n2[1]);
      if (!miter) { return; }
      const cosine = miter[0] * n1[0] + miter[1] * n1[1];
      if (cosine < 1 / MITER_LIMIT) { return; }
      const tip = reach / cosine;
      kite = [
        [px, py],
        [px + n1[0] * reach, py + n1[1] * reach],
        [px + miter[0] * tip, py + miter[1] * tip],
        [px + n2[0] * reach, py + n2[1] * reach],
      ];
    }
    const inKite = (qx: number, qy: number) => {
      let sign = 0;
      for (let i = 0; i < kite.length; i++) {
        const [ax, ay] = kite[i];
        const [bx, by] = kite[(i + 1) % kite.length];
        const turn = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
        if (Math.abs(turn) <= EPSILON) { continue; }
        if (sign === 0) { sign = Math.sign(turn); } else if (Math.sign(turn) !== sign) { return false; }
      }
      return true;
    };
    const xs = kite.map(([x]) => x + nudge);
    const ys = kite.map(([, y]) => y + nudge);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        if (inKite(x - nudge, y - nudge)) {
          add(x, y);
        }
      }
    }
  });
  return [...cells.values()];
}

/**
 * Which way a corner turns, 1 or -1, 0 when it goes straight on.
 */
function turnSide(before: VectorPoint, after: VectorPoint) {
  const cross = before[0] * after[1] - before[1] * after[0];
  return Math.abs(cross) < 1e-6 ? 0 : cross > 0 ? 1 : -1;
}

/**
 * Pixels the vector's stroke covers, its weight, align, join and cap
 * included.
 */
export function vectorStrokeCells(vector: Vector): Cell[] {
  const solid = solidStrokeCells(vector);
  return vector.dash ? dashCells(vector.shape, solid, vector.dash, vector.weight ?? 1) : solid;
}

function solidStrokeCells(vector: Vector): Cell[] {
  const { shape } = vector;
  const weight = vector.weight ?? 1;
  if (weight <= 1) { return shapeCells(shape); }
  const align = vectorAlign(vector);
  const style = { join: vector.join, cap: vector.cap };
  if (isSquareRectangle(shape) && (style.join ?? 'miter') === 'miter') {
    return rectangleStrokeCells(shape, weight, align);
  }
  if (isParametricShape(shape)) {
    const outline = bandStrokeCells(shapeOutline(shape), weight, align, parametricCells(shape), style);
    const hole = gearHole(shape);
    return hole ? mergeCells(outline, bandStrokeCells(hole, weight, holeAlign(align), undefined, style)) : outline;
  }
  return bandStrokeCells(shape, weight, align, undefined, style);
}

/**
 * A shape's true outline as lines, one for each part (a gear's hole
 * apart), from its first anchor or corner, see dashCells().
 */
function outlineLines(shape: VectorShape): VectorPoint[][] {
  if (shape.type === 'rectangle') {
    if (!isSquareRectangle(shape)) { return outlineLines(rectanglePath(shape)); }
    const [x0, y0] = shape.from;
    const [x1, y1] = shape.to;
    return [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
  }
  if (isParametricShape(shape)) {
    const hole = gearHole(shape);
    return [...outlineLines(shapeOutline(shape)), ...(hole ? outlineLines(hole) : [])];
  }
  const { points } = strokeOutline(shape);
  if (shape.type === 'path' && shape.closed && points.length > 1) {
    points.push(points[0]);
  }
  return points.length ? [points] : [];
}

/**
 * The stroke's `cells` in dashes: counting the shape's one pixel outline
 * along its true outline from its first anchor, `on` stroke widths drawn
 * then `off` left out, over and over. A wider stroke's pixels go with
 * the outline pixel nearest along it, so each dash is cut square across.
 */
export function dashCells(shape: VectorShape, cells: Cell[], [on, off]: [number, number], weight = 1): Cell[] {
  const lines = outlineLines(shape);
  if (lines.length === 0 || off <= 0) { return cells; }
  const lengths = lines.map((line) => {
    const along = [0];
    for (let i = 1; i < line.length; i++) {
      along.push(along[i - 1] + distance(line[i - 1], line[i]));
    }
    return along;
  });
  // The part and distance along it of the outline's nearest point.
  const place = ({ x, y }: Cell) => {
    let best = { part: 0, at: 0, gap: Infinity };
    lines.forEach((line, part) => {
      for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1];
        const [bx, by] = line[i];
        const dx = bx - ax;
        const dy = by - ay;
        const size = dx * dx + dy * dy;
        const t = size > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / size)) : 0;
        const gap = Math.hypot(ax + dx * t - x, ay + dy * t - y);
        if (gap < best.gap - EPSILON) {
          best = { part, at: lengths[part][i - 1] + Math.sqrt(size) * t, gap };
        }
      }
    });
    return best;
  };
  const step = Math.max(1, Math.round(weight));
  const period = (on + off) * step;
  // Outline pixels in order along each part.
  const outline = new Map<string, number>();
  const ranks: { at: number; rank: number }[][] = lines.map(() => []);
  const sorted = shapeCells(shape).map((cell) => ({ cell, ...place(cell) })).sort((a, b) => a.part - b.part || a.at - b.at);
  sorted.forEach(({ cell, part, at }) => {
    const key = `${cell.x},${cell.y}`;
    if (outline.has(key)) { return; }
    const rank = ranks[part].length;
    outline.set(key, rank);
    ranks[part].push({ at, rank });
  });
  const drawn = (rank: number) => rank % period < on * step;
  return cells.filter((cell) => {
    const own = outline.get(`${cell.x},${cell.y}`);
    if (own !== undefined) { return drawn(own); }
    const { part, at } = place(cell);
    const list = ranks[part];
    if (list.length === 0) { return true; }
    // Nearest outline pixel along the outline.
    let low = 0;
    let high = list.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (list[middle].at < at) { low = middle + 1; } else { high = middle; }
    }
    const nearest = low > 0 && Math.abs(list[low - 1].at - at) <= Math.abs(list[low].at - at) ? list[low - 1] : list[low];
    return drawn(nearest.rank);
  });
}

// A hole's inside is outside its shape: its stroke lies the other way.
function holeAlign(align: VectorAlign): VectorAlign {
  return align === 'inner' ? 'outer' : align === 'outer' ? 'inner' : align;
}

/**
 * Pixels the vector's fill covers, see shapeFillCells(). Under an even
 * centered stroke (moved half a pixel) it fills what that stroke encloses,
 * so no gap opens between them.
 */
export function vectorFillCells(vector: Vector): Cell[] {
  const { shape } = vector;
  if (!isClosedShape(shape)) { return []; }
  if (vector.stroke && vectorNudge(vector) && !(isSquareRectangle(shape) && (vector.join ?? 'miter') === 'miter')) {
    const hole = gearHole(shape);
    if (hole && isParametricShape(shape)) {
      const weight = vector.weight ?? 1;
      const style = { join: vector.join, cap: vector.cap };
      return withoutCells(
        enclosedCells(bandStrokeCells(shapeOutline(shape), weight, 'center', parametricCells(shape), style)),
        insideCells(bandStrokeCells(hole, weight, 'center', undefined, style)),
      );
    }
    return enclosedCells(solidStrokeCells(vector));
  }
  return shapeFillCells(shape);
}

/**
 * Color index of every cell as the vector draws it: its fill, then its
 * stroke over the outline. 0 where it draws nothing.
 */
export function renderVector(vector: Vector, width: number, height: number): number[][] {
  const grid = Array.from({ length: height }, () => new Array<number>(width).fill(0));
  const paint = (cells: Cell[], color: number) => {
    cells.forEach(({ x, y }) => {
      if (x >= 0 && y >= 0 && x < width && y < height) {
        grid[y][x] = color;
      }
    });
  };
  if (vector.fill && vector.fillPattern) {
    const second = vector.fill2 ?? 0;
    vectorFillCells(vector).forEach(({ x, y }) => {
      if (x >= 0 && y >= 0 && x < width && y < height) {
        grid[y][x] = fillPatternAt(vector.fillPattern, x, y) ? vector.fill : second;
      }
    });
  } else if (vector.fill) {
    paint(vectorFillCells(vector), vector.fill);
  }
  if (vector.stroke) {
    paint(vectorStrokeCells(vector), vector.stroke);
  }
  return grid;
}

/**
 * Pixel range a shape draws in, null for an empty path.
 */
export function shapeBounds(shape: VectorShape): VectorBounds | null {
  if (shape.type !== 'path') {
    return {
      minX: Math.min(shape.from[0], shape.to[0]),
      minY: Math.min(shape.from[1], shape.to[1]),
      maxX: Math.max(shape.from[0], shape.to[0]),
      maxY: Math.max(shape.from[1], shape.to[1]),
    };
  }
  return cellBounds(pathCells(shape));
}

/**
 * About the pixel range the vector draws in: its shape's, widened by how
 * far its stroke reaches past the outline (miters may reach further).
 * null for an empty path.
 */
export function vectorBounds(vector: Vector): VectorBounds | null {
  const bounds = shapeBounds(vector.shape);
  if (!bounds) { return null; }
  const { outBefore, outAfter } = strokeReach(vector.weight ?? 1, vectorAlign(vector));
  return {
    minX: bounds.minX - outBefore,
    minY: bounds.minY - outBefore,
    maxX: bounds.maxX + outAfter,
    maxY: bounds.maxY + outAfter,
  };
}

/**
 * Every point of a shape: corners, or anchors and their handles.
 */
export function shapePoints(shape: VectorShape): VectorPoint[] {
  if (shape.type !== 'path') { return [shape.from, shape.to]; }
  return shape.nodes.flatMap((node) => [node.point, ...(node.in ? [node.in] : []), ...(node.out ? [node.out] : [])]);
}

/**
 * The shape moved by whole pixels, its rotation origin with it.
 */
export function translateShape(shape: VectorShape, dx: number, dy: number): VectorShape {
  const moved = translateShapeOnly(shape, dx, dy);
  return withOrigin(moved, shape.origin ? [shape.origin[0] + dx, shape.origin[1] + dy] : null);
}

function translateShapeOnly(shape: VectorShape, dx: number, dy: number): VectorShape {
  const move = ([x, y]: VectorPoint): VectorPoint => [x + dx, y + dy];
  if (shape.type === 'rectangle' && shape.radius) {
    return { type: 'rectangle', from: move(shape.from), to: move(shape.to), radius: shape.radius };
  }
  if (isParametricShape(shape)) {
    return withBox(shape, move(shape.from), move(shape.to));
  }
  if (shape.type !== 'path') {
    return { type: shape.type, from: move(shape.from), to: move(shape.to) };
  }
  return {
    type: 'path',
    closed: shape.closed,
    nodes: shape.nodes.map((node) => {
      const moved: VectorNode = { point: move(node.point) };
      if (node.in) { moved.in = move(node.in); }
      if (node.out) { moved.out = move(node.out); }
      if (node.smooth) { moved.smooth = true; }
      if (node.radius) { moved.radius = node.radius; }
      return moved;
    }),
  };
}

/**
 * How far past a frame's edges, in pixels, vector points may go (see
 * vectorArea()): its longer side, at least 16. A shape past the edges
 * draws only its pixels on the frame; the limit keeps one dragged far off
 * cheap to draw.
 */
export function vectorReach(width: number, height: number) {
  return Math.max(16, width, height);
}

/**
 * Where vector anchors (and a box shape's corners) may sit on a frame of
 * `width` by `height`: past each edge by vectorReach(). Handles and a
 * rotation origin may go half a pixel further.
 */
export function vectorArea(width: number, height: number): { minX: number; minY: number; maxX: number; maxY: number } {
  const reach = vectorReach(width, height);
  return { minX: -reach, minY: -reach, maxX: width - 1 + reach, maxY: height - 1 + reach };
}

/**
 * How far (dx, dy) a shape can move and keep every point in vectorArea(),
 * the nearest to the asked move. Handles may sit up to half a pixel past
 * it. A shape already past it can always stay where it is.
 */
export function clampShapeMove(shape: VectorShape, dx: number, dy: number, width: number, height: number): VectorPoint {
  const points = shapePoints(shape);
  if (points.length === 0) { return [dx, dy]; }
  const area = vectorArea(width, height);
  const minX = Math.min(...points.map(([x]) => x));
  const maxX = Math.max(...points.map(([x]) => x));
  const minY = Math.min(...points.map(([, y]) => y));
  const maxY = Math.max(...points.map(([, y]) => y));
  const clamp = (value: number, min: number, max: number) => Math.max(Math.min(0, min), Math.min(Math.max(0, max), value)) + 0;
  return [
    clamp(dx, Math.ceil(area.minX - 0.5 - minX), Math.floor(area.maxX + 0.5 - maxX)),
    clamp(dy, Math.ceil(area.minY - 0.5 - minY), Math.floor(area.maxY + 0.5 - maxY)),
  ];
}

/**
 * Move a path's anchor, its handles with it.
 */
export function moveNode(shape: VectorPath, index: number, point: VectorPoint): VectorPath {
  const copy = cloneShape(shape) as VectorPath;
  const node = copy.nodes[index];
  if (!node) { return copy; }
  const dx = point[0] - node.point[0];
  const dy = point[1] - node.point[1];
  node.point = [node.point[0] + dx, node.point[1] + dy];
  if (node.in) { node.in = [node.in[0] + dx, node.in[1] + dy]; }
  if (node.out) { node.out = [node.out[0] + dx, node.out[1] + dy]; }
  return copy;
}

/**
 * Move some of a path's anchors by (dx, dy), each with its handles.
 */
export function moveNodes(shape: VectorPath, indexes: number[], dx: number, dy: number): VectorPath {
  const copy = cloneShape(shape) as VectorPath;
  new Set(indexes).forEach((index) => {
    const node = copy.nodes[index];
    if (!node) { return; }
    node.point = [node.point[0] + dx, node.point[1] + dy];
    if (node.in) { node.in = [node.in[0] + dx, node.in[1] + dy]; }
    if (node.out) { node.out = [node.out[0] + dx, node.out[1] + dy]; }
  });
  return copy;
}

/**
 * How far (dx, dy) some of a path's anchors can move and all stay in
 * vectorArea(), the nearest to the asked move. Anchors already past it
 * (ex: the frame was made smaller) can always stay where they are, and
 * move back in, never further out.
 */
export function clampNodesMove(shape: VectorPath, indexes: number[], dx: number, dy: number, width: number, height: number): VectorPoint {
  const points = indexes.map((index) => shape.nodes[index]?.point).filter((point): point is VectorPoint => !!point);
  if (points.length === 0) { return [0, 0]; }
  const area = vectorArea(width, height);
  const minX = Math.min(...points.map(([x]) => x));
  const maxX = Math.max(...points.map(([x]) => x));
  const minY = Math.min(...points.map(([, y]) => y));
  const maxY = Math.max(...points.map(([, y]) => y));
  const clamp = (value: number, min: number, max: number) => Math.max(Math.min(0, min), Math.min(Math.max(0, max), value)) + 0;
  return [
    clamp(dx, area.minX - minX, area.maxX - maxX),
    clamp(dy, area.minY - minY, area.maxY - maxY),
  ];
}

/**
 * Move one of a path anchor's handles. A smooth node's other handle
 * mirrors it through the anchor, unless `breakMirror`, which makes the
 * node a corner. A handle moved onto its anchor is removed.
 */
export function moveHandle(
  shape: VectorPath,
  index: number,
  side: 'in' | 'out',
  point: VectorPoint,
  breakMirror = false,
): VectorPath {
  const copy = cloneShape(shape) as VectorPath;
  const node = copy.nodes[index];
  if (!node) { return copy; }
  const other = side === 'in' ? 'out' : 'in';
  const handle: VectorPoint = [snapHandle(point[0]), snapHandle(point[1])];
  if (samePoint(handle, node.point)) {
    delete node[side];
  } else {
    node[side] = handle;
  }
  if (breakMirror) {
    delete node.smooth;
  } else if (node.smooth) {
    const mirrored: VectorPoint = [2 * node.point[0] - handle[0] + 0, 2 * node.point[1] - handle[1] + 0];
    if (samePoint(mirrored, node.point)) {
      delete node[other];
    } else {
      node[other] = mirrored;
    }
  }
  if (!node.in && !node.out) {
    delete node.smooth;
  }
  return copy;
}

/**
 * Make a path's anchor a corner (no handles) or smooth: handles along the
 * line between its neighbors, a third of the way to each.
 */
export function toggleSmooth(shape: VectorPath, index: number): VectorPath {
  const copy = cloneShape(shape) as VectorPath;
  const node = copy.nodes[index];
  if (!node) { return copy; }
  delete node.radius;
  if (node.in || node.out) {
    delete node.in;
    delete node.out;
    delete node.smooth;
    return copy;
  }
  const count = copy.nodes.length;
  const previous = copy.nodes[index - 1] ?? (copy.closed ? copy.nodes[count - 1] : undefined);
  const next = copy.nodes[index + 1] ?? (copy.closed ? copy.nodes[0] : undefined);
  const from = previous?.point ?? node.point;
  const to = next?.point ?? node.point;
  let dx = (to[0] - from[0]) / 2;
  let dy = (to[1] - from[1]) / 2;
  // Tangent through the anchor, scaled so each handle reaches a third of
  // the way to its neighbor.
  const length = Math.hypot(dx, dy);
  if (length === 0) { return copy; }
  const reach = Math.min(
    previous ? distance(previous.point, node.point) : Infinity,
    next ? distance(next.point, node.point) : Infinity,
  ) / 3;
  dx = dx / length * reach;
  dy = dy / length * reach;
  const handleIn: VectorPoint = [snapHandle(node.point[0] - dx), snapHandle(node.point[1] - dy)];
  if (samePoint(handleIn, node.point)) { return copy; }
  node.in = handleIn;
  node.out = [2 * node.point[0] - handleIn[0] + 0, 2 * node.point[1] - handleIn[1] + 0];
  node.smooth = true;
  return copy;
}

/**
 * Remove a path's anchor. A path keeps at least two; an open path of two
 * left is not closed.
 */
export function removeNode(shape: VectorPath, index: number): VectorPath {
  const copy = cloneShape(shape) as VectorPath;
  if (copy.nodes.length <= 2 || !copy.nodes[index]) { return copy; }
  copy.nodes.splice(index, 1);
  if (copy.nodes.length < 3) {
    copy.closed = false;
  }
  return copy;
}

/**
 * Remove some of a path's anchors. Nothing is removed unless two are
 * left; less than three can't stay closed.
 */
export function removeNodes(shape: VectorPath, indexes: number[]): VectorPath {
  const copy = cloneShape(shape) as VectorPath;
  const removed = new Set(indexes.filter((index) => !!copy.nodes[index]));
  if (copy.nodes.length - removed.size < 2) { return copy; }
  copy.nodes = copy.nodes.filter((_, index) => !removed.has(index));
  if (copy.nodes.length < 3) {
    copy.closed = false;
  }
  return copy;
}

/**
 * Nearest point on a path's outline to `point`: the segment, how far
 * along it (0 to 1) and how far away, in pixels.
 */
export function nearestOnPath(shape: VectorPath, point: VectorPoint) {
  let best: { segment: number; t: number; distance: number } | null = null;
  pathSegments(shape).forEach((segment, index) => {
    const [p0, c1, c2, p3] = segment;
    const length = distance(p0, c1) + distance(c1, c2) + distance(c2, p3);
    const steps = Math.max(16, Math.ceil(length * 4));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const gap = distance(bezierPoint(segment, t), point);
      if (!best || gap < best.distance) {
        best = { segment: index, t, distance: gap };
      }
    }
  });
  return best as { segment: number; t: number; distance: number } | null;
}

/**
 * Add an anchor to a path where a segment is `t` (0 to 1) along, on the
 * nearest pixel, keeping the curve's shape: the segment's handles are
 * split with it (de Casteljau).
 */
export function insertNode(shape: VectorPath, segment: number, t: number): { shape: VectorPath; index: number } {
  const copy = cloneShape(shape) as VectorPath;
  const segments = pathSegments(copy);
  const current = segments[segment];
  if (!current) { return { shape: copy, index: -1 }; }
  const [p0, c1, c2, p3] = current;
  const lerp = (a: VectorPoint, b: VectorPoint): VectorPoint => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const ab = lerp(p0, c1);
  const bc = lerp(c1, c2);
  const cd = lerp(c2, p3);
  const abc = lerp(ab, bc);
  const bcd = lerp(bc, cd);
  const middle = lerp(abc, bcd);
  const anchor: VectorPoint = [snapAnchor(middle[0]), snapAnchor(middle[1])];
  const shift = (handle: VectorPoint): VectorPoint => [
    snapHandle(handle[0] - middle[0] + anchor[0]),
    snapHandle(handle[1] - middle[1] + anchor[1]),
  ];
  const a = copy.nodes[segment];
  const b = copy.nodes[(segment + 1) % copy.nodes.length];
  const straight = isStraightSegment(current);
  const node: VectorNode = { point: anchor };
  if (!straight) {
    if (a.out) { a.out = [snapHandle(ab[0]), snapHandle(ab[1])]; }
    if (b.in) { b.in = [snapHandle(cd[0]), snapHandle(cd[1])]; }
    const handleIn = shift(abc);
    const handleOut = shift(bcd);
    if (!samePoint(handleIn, anchor)) { node.in = handleIn; }
    if (!samePoint(handleOut, anchor)) { node.out = handleOut; }
    if (node.in && node.out) { node.smooth = true; }
  }
  copy.nodes.splice(segment + 1, 0, node);
  return { shape: copy, index: segment + 1 };
}

/**
 * Lock a point to the nearest of the angles pixel art draws cleanly from
 * `anchor`: horizontal, vertical, 45° and 2:1 either way, at whole pixels.
 */
export function snapVectorAngle(anchor: VectorPoint, point: VectorPoint): VectorPoint {
  const dx = point[0] - anchor[0];
  const dy = point[1] - anchor[1];
  if (dx === 0 && dy === 0) { return [anchor[0], anchor[1]]; }
  const directions: VectorPoint[] = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1]];
  let best: VectorPoint = [anchor[0], anchor[1]];
  let bestGap = Infinity;
  directions.forEach(([ux, uy]) => {
    // Steps along the direction nearest the point, either way.
    const steps = Math.round((dx * ux + dy * uy) / (ux * ux + uy * uy));
    const x = anchor[0] + steps * ux;
    const y = anchor[1] + steps * uy;
    const gap = Math.hypot(point[0] - x, point[1] - y);
    if (gap < bestGap) {
      bestGap = gap;
      best = [x + 0, y + 0];
    }
  });
  return best;
}

/**
 * SVG path data of a shape's true outline, each point placed by `place`,
 * ex: to the canvas's pixel centers.
 */
export function shapePathData(shape: VectorShape, place: (point: VectorPoint) => VectorPoint): string {
  const format = (point: VectorPoint) => {
    const [x, y] = place(point);
    return `${+x.toFixed(3)},${+y.toFixed(3)}`;
  };
  if (shape.type === 'rectangle' && !isSquareRectangle(shape)) {
    return shapePathData(rectanglePath(shape), place);
  }
  if (isParametricShape(shape)) {
    const hole = gearHole(shape);
    return shapePathData(shapeOutline(shape), place) + (hole ? shapePathData(hole, place) : '');
  }
  if (shape.type === 'rectangle') {
    const [x0, y0] = shape.from;
    const [x1, y1] = shape.to;
    return `M${format([x0, y0])}L${format([x1, y0])}L${format([x1, y1])}L${format([x0, y1])}Z`;
  }
  if (shape.type === 'ellipse') {
    const [x0, y0] = shape.from;
    const [x1, y1] = shape.to;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const [left] = place([Math.min(x0, x1), cy]);
    const [right] = place([Math.max(x0, x1), cy]);
    const [, topY] = place([cx, Math.min(y0, y1)]);
    const [, bottomY] = place([cx, Math.max(y0, y1)]);
    const rx = +((right - left) / 2).toFixed(3);
    const ry = +((bottomY - topY) / 2).toFixed(3);
    return `M${format([Math.min(x0, x1), cy])}A${rx},${ry} 0 1 0 ${format([Math.max(x0, x1), cy])}A${rx},${ry} 0 1 0 ${format([Math.min(x0, x1), cy])}Z`;
  }
  if (shape.nodes.length === 0) { return ''; }
  const path = roundPath(shape);
  let data = `M${format(path.nodes[0].point)}`;
  pathSegments(path).forEach(([, c1, c2, p3]) => {
    data += `C${format(c1)} ${format(c2)} ${format(p3)}`;
  });
  return shape.closed && shape.nodes.length > 1 ? `${data}Z` : data;
}

/**
 * A path drawn the other way: its last anchor first, each node's handles
 * swapped.
 */
export function reversePath(shape: VectorPath): VectorPath {
  const copy = cloneShape(shape) as VectorPath;
  copy.nodes = copy.nodes.reverse().map((node) => {
    const flipped: VectorNode = { point: node.point };
    if (node.out) { flipped.in = node.out; }
    if (node.in) { flipped.out = node.in; }
    if (node.smooth) { flipped.smooth = true; }
    if (node.radius) { flipped.radius = node.radius; }
    return flipped;
  });
  return copy;
}
