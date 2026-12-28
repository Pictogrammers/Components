import { Component, Prop, Part, normalizeInt, normalizeBoolean } from '@pictogrammers/element';

import template from './inputPixelEditor.html';
import style from './inputPixelEditor.css';
import { InputMode } from './utils/inputMode';
import cloneGrid from './utils/cloneGrid';
import getEllipsePixels from './utils/getEllipsePixels';
import getEllipseOutlinePixels from './utils/getEllipseOutlinePixels';
import { WHITE, Pixel, Bounds, clipPixels } from './utils/constants';
import getLinePixels from './utils/getLinePixels';
import getRectanglePixels from './utils/getRectanglePixels';
import getLassoPixels from './utils/getLassoPixels';
import getRectangleOutlinePixels from './utils/getRectangleOutlinePixels';
import fillGrid from './utils/fillGrid';
import iterateGrid from './utils/interateGrid';
import bitmaskToPath from './utils/bitmapToMask';
import diffGrid from './utils/diffGrid';
import { getGuides } from './utils/getGuides';
import { getOutline } from './utils/getOutline';
import { getGridColorIndexes } from './utils/getGridColorIndexes';
import { getFloodFill } from './utils/getFloodFill';
import { readMetadata, textEncode, writeMetadata } from './utils/pngMetadata';
import { canvasToPngBuffer } from './utils/canvasToPngBuffer';
import { blobToImage } from './utils/blobToImage';
import { maskToBitmap } from './utils/maskToBitmap';
import { Cell, isPixelPerfectCorner, strokeCells } from './utils/pixelPerfect';
import {
  BrushShape,
  Gradient,
  GradientPoint,
  areaBounds,
  brushCells,
  fitGradientPoints,
  normalizeGradient,
  remapStops,
  renderGradient,
  snapAngle,
} from './utils/gradient';
import {
  Pattern,
  PatternPoint,
  fitPatternOffset,
  normalizePattern,
  remapTile,
  renderPattern,
} from './utils/pattern';
import {
  MAX_VECTOR_RADIUS,
  Vector,
  VectorBox,
  VectorPath,
  VectorPoint,
  VectorShape,
  clampShapeMove,
  shapeBounds,
  vectorArea,
  cloneShape,
  cloneVector,
  insertNode,
  moveHandle,
  clampNodesMove,
  moveNode,
  moveNodes,
  nearestOnPath,
  isParametricShape,
  normalizeShape,
  normalizeShapeOptions,
  normalizeVector,
  renderVector,
  reversePath,
  removeNode,
  removeNodes,
  shapeAspect,
  shapePathData,
  snapAnchor,
  snapHandle,
  snapVectorAngle,
  toggleSmooth,
  toolShape,
  translateShape,
  vectorAlign,
  vectorBounds,
  vectorNudge,
  withBox,
  VectorShapeOptions,
  defaultOrigin,
  shapeOrigin,
  snapOrigin,
  withOrigin,
} from './utils/vector';
import {
  Reference,
  ReferenceBox,
  clampReferenceBox,
  fitAxisSize,
  fitReferenceBox,
  normalizeReference,
  referenceAxes,
  renderReference,
} from './utils/reference';
import {
  RegionMap,
  RegionPoint,
  flipHorizontalMap,
  flipVerticalMap,
  getRegionBounds,
  getSymmetryPoints,
  rotateMap,
  transformGrid,
  translateMap,
} from './utils/transformRegion';
import {
  GUIDE_EDGES,
  Guide,
  GuideEdge,
  NamedLine,
  clampNamedLine,
  getGuideMax,
  getGuideOffset,
  getGuidePosition,
  getNamedLineMax,
  isHorizontalEdge,
  namedLineText,
  normalizeGuides,
  normalizeNamedLines,
  pixelToGridLine,
  stackHandles,
} from './utils/gridGuides';

export type { Guide, GuideEdge, NamedLine } from './utils/gridGuides';

export type { BrushShape, Gradient, GradientDither, GradientPoint, GradientShape, GradientStop } from './utils/gradient';

export type { Pattern, PatternPoint } from './utils/pattern';

export type { Vector, VectorAlign, VectorCap, VectorJoin, VectorNode, VectorPoint, VectorShape } from './utils/vector';

export type { Reference, ReferenceBox, ReferenceSlices } from './utils/reference';

export type Symmetry = 'none' | 'horizontal' | 'vertical' | 'both';

/**
 * A gradient layer's settings, see getLayerGradient(). Its pixels are
 * drawn from them; `area` is the cells it fills, as an SVG path like
 * getData()'s.
 */
export type GradientLayer = Gradient & { area: string };

// A gradient layer's settings as kept: the area as rows of 1 and 0, and
// whether the points follow the area (until one is moved).
type GradientState = Gradient & { area: number[][]; fit: boolean };

/**
 * A pattern layer's settings, see getLayerPattern(). Its pixels are drawn
 * from them; `area` is the cells it fills, as an SVG path like getData()'s.
 */
export type PatternLayer = Pattern & { area: string };

// A pattern layer's settings as kept, like GradientState: the offset
// follows the area until it is moved.
type PatternState = Pattern & { area: number[][]; fit: boolean };

// Layers drawn from settings over an area, edited on the canvas with their
// own tool: gradients and patterns.
type FillType = 'gradient' | 'pattern';
type FillState = GradientState | PatternState;

function isPatternState(state: FillState): state is PatternState {
  return 'tile' in state;
}

// Dragging in gradient or pattern edit mode: painting the area, drawing a
// new start to end line, or moving a point (a pattern's `offset`).
type FillDrag = {
  kind: 'area' | 'line' | 'start' | 'end' | 'offset';
  pointerId: number;
  // Removing area cells.
  erase: boolean;
  // Last cell the pointer was on, or the point dragged.
  cell: Cell;
  // Pointer offset from the dragged point's center, so grabbing a point
  // off center doesn't move it.
  grab: [number, number];
  moved: boolean;
  // Put back by Escape.
  before: { area: number[][]; points: Record<string, GradientPoint>; fit: boolean };
};

// Vector tools, see inputModeVectorPen() and the others.
type VectorTool = 'pen' | 'line' | VectorBox['type'];

// A shape a vector tool is drawing, not yet a layer.
type VectorDraft = {
  tool: VectorTool;
  shape: VectorShape;
  // The path layer the pen draws on from, else a new layer is added.
  target: Layer | null;
  // Drawn on from an end anchor clicked with the cursor, see
  // #continuePath(): that anchor and how many the path had.
  continued?: { index: number; count: number };
};

// Dragging with the vector tools: drawing a new shape (`draw`), the pen
// pulling out a new anchor's handles (`penNode`, `penClose` on the first
// one), or changing the edited layer: moving it, an anchor, a handle, a
// rectangle's or ellipse's side or corner (`box`), or where it turns
// about (`origin`).
type VectorDrag = {
  kind: 'draw' | 'penNode' | 'penClose' | 'move' | 'anchor' | 'in' | 'out' | 'box' | 'marquee' | 'origin';
  pointerId: number;
  // Pointer position when pressed, in pixels.
  start: VectorPoint;
  // Anchor, or box handle (see BOX_HANDLES).
  index: number;
  // Anchors an anchor drag moves: the picked ones. For a marquee, the ones
  // picked before it (kept with Shift or Ctrl).
  nodes: number[];
  // Marquee only: where the pointer is, and what a click there picks.
  to?: VectorPoint;
  startClient?: VectorPoint;
  click?: { color: number; index: number | null } | null;
  // Anchor only: a click (no drag) on this open path end draws on from it
  // with the pen, see #continuePath().
  penEnd?: boolean;
  // Put back by Escape.
  before: VectorShape;
  moved: boolean;
};

/**
 * Lines a vector drag snaps to, see setVectorGuides(): columns (x) and
 * rows (y) in pixels, whole on a pixel's center, half on a grid line.
 */
export type VectorGuides = { x: number[]; y: number[] };

// Resize handles of a rectangle or ellipse, clockwise from the top left:
// which sides each moves, -1 left or top, 1 right or bottom.
const BOX_HANDLES: [number, number][] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

// Dragging the edited reference layer: moving its box, or a side or corner
// (see BOX_HANDLES) resizing it.
type ReferenceDrag = {
  kind: 'move' | 'box';
  pointerId: number;
  // Pointer position when pressed, in cells (fractions included).
  start: [number, number];
  // Box handle.
  index: number;
  // Put back by Escape.
  before: ReferenceBox;
  moved: boolean;
};

/**
 * A faint image drawn under the pixels, ex: the frames before and after
 * this one in an animation. See setOnionSkins().
 */
export type OnionSkin = {
  // Color indexes, `height` rows of `width`; 0 is empty.
  grid: number[][];
  // Mixed with each pixel's color, ex: [232, 62, 62] for red.
  tint?: [number, number, number];
  // 0 to 1, default 0.3.
  opacity?: number;
};

// Most time between two clicks on a guide that make a double-click.
const GUIDE_DOUBLE_CLICK_MS = 500;

// Modes that show the cell under a hovering pointer, see #drawHover().
const HOVER_MODES = new Set<InputMode>([
  InputMode.Pixel,
  InputMode.Erase,
  InputMode.Line,
  InputMode.Rectangle,
  InputMode.RectangleOutline,
  InputMode.Ellipse,
  InputMode.EllipseOutline,
  InputMode.Fill,
  InputMode.Gradient,
  InputMode.Pattern,
]);

// Side of the canvas named line handles sit on. `auto` picks the side with
// room for them.
export type NamedLineSide = 'auto' | 'left' | 'right';

type GridTarget = { type: 'guide', index: number } | { type: 'line', name: string };
// Inclusive cell rectangle
type PreviewArea = { minX: number, minY: number, maxX: number, maxY: number };

interface GridDrag {
  target: GridTarget;
  startX: number;
  startY: number;
  // Past the 3px click threshold.
  moved: boolean;
  // Pulled out of a ruler.
  created: boolean;
  // At or past an edge: removed on release.
  removing: boolean;
  // State before the drag, restored by Escape.
  guides: Guide[];
  lines: NamedLine[];
}

interface RegionSource {
  // Whether `region` is the selection (which then moves with it).
  selected: boolean;
  region: RegionPoint[];
  // Copy of each active layer's pixels when the region was captured.
  layers: Map<number, number[][]>;
}

type Color = [number, number, number, number];

export enum HistoryType {
  Group,
  Pixel,
  ColorUpdate,
  ColorAdd,
  ColorRemove,
  LayerAdd,
  LayerRemove,
  LayerName,
  LayerLock,
  LayerUnlock,
  LayerExport,
  LayerVisible,
  LayerOpacity
}

type HistoryGroupType = {
  name: string
}

type HistoryPixelType = {
  pixels: [number, number, number][],
  layer: number
}

type HistoryColorUpdateType = {
  color: Color,
  index: number
}

type HistoryItem = {
  type: HistoryType
  data: HistoryGroupType | HistoryPixelType | HistoryColorUpdateType
}

type History = HistoryItem[];

type Layer = {
  name: string
  type: 'pixel' | 'reference' | FillType | 'vector'
  visible: boolean
  locked: boolean
  opacity: number
  export: boolean
  // Gradient layers: their pixels are drawn from it.
  gradient?: GradientState
  // Pattern layers: their pixels are drawn from it.
  pattern?: PatternState
  // Vector layers: their pixels are drawn from it.
  vector?: Vector
  // Reference layers: their pixels are drawn from it.
  reference?: Reference
  // Shown only where the nearest layer below that isn't clipped (its base)
  // has pixels, see #clipShows().
  clip?: boolean
}

interface FileOptions {
  history?: boolean
}

interface File {
  width: number
  height: number
  transparent: boolean
  colors: Color[]
  layers: Layer[]
  data: number[][][]
  undo?: History[]
  redo?: History[]
}

interface Export {
  scale?: number
  x?: number
  y?: number
  width?: number
  height?: number
}

interface AddLayerOptions {
  name: string
  type: Layer['type']
  exclude?: boolean
  locked?: boolean
  hidden?: boolean
  // Clipped to the layer below: shown only where it has pixels (that
  // layer's own base when it's clipped too), and hidden with it.
  clip?: boolean
  opacity?: number
  data?: any[]
  // Gradient layers, see setLayerGradient(). Pixels come from it, not `data`.
  gradient?: Partial<GradientLayer>
  // Pattern layers, see setLayerPattern(). Pixels come from it, not `data`.
  pattern?: Partial<PatternLayer>
  // Vector layers, see setLayerVector(). Pixels come from it, not `data`.
  vector?: Partial<Vector>
  // Reference layers, see setLayerReference(). Pixels come from it, not
  // `data`.
  reference?: Partial<Reference>
}

interface GridItem {
  value: number
  color: number
}

interface Grid {
  vertical: GridItem[]
  horizontal: GridItem[]
}

const EMPTY_COLOR: Color = [0, 0, 0, 0];

/**
 * CSS offset of a grid line, centered on it. Like gridLineToPixel() but
 * read from the wrapper's size variables, so it follows zoom without a
 * re-render.
 */
function gridLineToCss(position: number) {
  return `calc(${position} * var(--pg-total) - var(--pg-gap) / 2)`;
}

// Checkerboard tiles (data URLs) by `${size}:${gridSize}`.
const checkerTiles = new Map<string, string>();

/**
 * One cell of the transparency checkerboard, its grid line included:
 * white with two gray quarters. Tiled behind the pixels.
 */
function getCheckerTile(size: number, gridSize: number) {
  const key = `${size}:${gridSize}`;
  let tile = checkerTiles.get(key);
  if (tile) { return tile; }
  const total = size + gridSize;
  const canvas = document.createElement('canvas');
  canvas.width = total;
  canvas.height = total;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  context.fillStyle = WHITE;
  context.fillRect(0, 0, total, total);
  context.fillStyle = '#DDD';
  context.fillRect(Math.ceil(size / 2), 0, Math.floor(size / 2), Math.floor(size / 2));
  context.fillRect(0, Math.floor(size / 2), Math.ceil(size / 2), Math.ceil(size / 2));
  tile = canvas.toDataURL();
  checkerTiles.set(key, tile);
  return tile;
}

@Component({
  selector: 'pg-input-pixel-editor',
  style,
  template
})
export default class PgInputPixelEditor extends HTMLElement {
  @Prop(normalizeInt) width: number = 10;
  @Prop(normalizeInt) height: number = 10;
  @Prop(normalizeInt) size: number = 10;
  @Prop(normalizeInt) gridSize: number = 1;
  @Prop(normalizeBoolean) transparent: boolean = false;
  @Prop() placeholder: string = '';

  @Part() $wrapper: HTMLDivElement;
  @Part() $canvas: HTMLCanvasElement;
  @Part() $editBase: HTMLCanvasElement;
  @Part() $onion: HTMLCanvasElement;
  @Part() $preview: HTMLCanvasElement;
  @Part() $selection: SVGSVGElement;
  @Part() $selectionPath: SVGPathElement;
  @Part() $selectionPathPreview: SVGPathElement;
  @Part() $symmetryPath: SVGPathElement;
  @Part() $grid: HTMLDivElement;
  @Part() $fill: HTMLDivElement;
  @Part() $patternOrigin: HTMLDivElement;
  @Part() $vector: SVGSVGElement;
  @Part() $reference: SVGSVGElement;
  @Part() $patternTile: SVGPathElement;
  @Part() $gradientStart: HTMLDivElement;
  @Part() $gradientEnd: HTMLDivElement;
  @Part() $fillArea: SVGPathElement;
  @Part() $gradientLine: SVGLineElement;
  @Part() $gradientLineOutline: SVGLineElement;

  // Internal State
  #symmetry: Symmetry = 'none';
  // Grid lines, see setGuides() / setNamedLines().
  #guides: Guide[] = [];
  // The guide last clicked without moving it, to find double-clicks.
  #lastGuideClick: { guide: Guide, time: number } | null = null;
  #namedLines: NamedLine[] = [];
  #gridVisible = true;
  #gridEditing = false;
  #gridSelected: GridTarget | null = null;
  #gridDrag: GridDrag | null = null;
  #namedLineSide: NamedLineSide = 'auto';
  // Side picked by `auto`, kept while dragging.
  #autoLineSide: 'left' | 'right' = 'left';
  // Dragging the selected pixels: set on pointerdown inside the selection,
  // `active` once the pointer reaches another cell.
  #move: { startX: number, startY: number, source: RegionSource, active: boolean } | null = null;
  #inputStamp: number[][] = [];
  #inputMode: InputMode = InputMode.Pixel;
  #isPressed: boolean = false;
  #isEditing: boolean = false;
  #startColor: number = -1;
  #startX: number = -1;
  #startY: number = -1;
  #startClientX: number = -1;
  #startClientY: number = -1;
  #lassoPath: [number, number][] = [];
  #lassoOutlinePixels: Set<string> = new Set();
  #lassoOutlineList: { x: number; y: number }[] = [];
  #x: number = -1;
  #y: number = -1;
  #layer: number[] = [0];
  #layers: Layer[] = [];
  #isCtrl: boolean = false;
  #isShift: boolean = false;
  #isAlt: boolean = false;
  #data: number[][][] = [];
  #selectionPreview: number[][] = [];
  #selectionPixels = new Map<string, number[]>(); // 'x,y', [x, y]
  #selection: number[][] = [];
  #export: number[][] = [];
  #grid: Grid = { vertical: [], horizontal: [] };
  #undoHistory: History[] = [];
  #redoHistory: History[] = [];
  #context: CanvasRenderingContext2D;
  #color: number = 1;
  #colors: Color[] = [
    [0, 0, 0, 0],
    [0, 0, 0, 1],
  ];
  // The canvases hold one canvas pixel per image pixel and are scaled up
  // by CSS, so zooming never repaints them. Pixels are written to these
  // buffers and put on the canvases once per task, see #flushCells().
  #cells: ImageData;
  #editBaseContext: CanvasRenderingContext2D;
  #editBaseCells: ImageData;
  // Cells written since the last flush.
  #dirty: PreviewArea | null = null;
  // Full size canvas for shape and stamp previews, see #getPreviewContext().
  #previewContext: CanvasRenderingContext2D;
  // Set by applyGuides(), drawn under the pixels.
  #guidesCanvas: HTMLCanvasElement | null = null;
  // Listeners are on the shadow root's own elements, which stay across a
  // reconnect (ex: the editor moved in the page): wire them up once.
  #wired = false;
  // Drawn under the pixels, see setOnionSkins().
  #onionContext: CanvasRenderingContext2D;
  #onionSkins: OnionSkin[] = [];
  // Freehand strokes drop L corners, see setPixelPerfect().
  #pixelPerfect = false;
  // While a stroke is drawn: each cell's values (by layer) before it, so
  // cancelStroke() can put them back and pixel perfect can drop corners.
  #strokeOriginal: Map<string, number[]> | null = null;
  // Cells of a freehand stroke, the last few, and how often each was hit.
  #strokePath: Cell[] = [];
  #strokeHits = new Map<string, number>();
  // Cell outlined under a hovering pointer, see #drawHover().
  #hoverCell: Cell | null = null;
  // Gradient or pattern layer being edited, see editGradient() and
  // editPattern().
  #fillLayer: Layer | null = null;
  // Brush painting a fill layer's area, see setFillBrush() and
  // setFillBrushShape().
  #fillBrush = 1;
  #fillBrushShape: BrushShape = 'square';
  #fillDrag: FillDrag | null = null;
  // Left out of the pixels shown while its new look is previewed with dots.
  #fillHidden: Layer | null = null;
  // Vector layer being edited, see editVector().
  #vectorLayer: Layer | null = null;
  // Anchors picked in the edited path, the last picked last, see
  // getVectorNodes().
  #vectorNodes: number[] = [];
  // What the shape tools draw with, ex: a rectangle's corner radius, a
  // star's points, see setVectorOptions().
  #vectorOptions: VectorShapeOptions = normalizeShapeOptions(null);
  // Shape a vector tool is drawing.
  #vectorDraft: VectorDraft | null = null;
  #vectorDrag: VectorDrag | null = null;
  // Lines vector drags snap to, see setVectorGuides(), and the ones the
  // dragged shape lines up with now, drawn while dragging.
  #vectorGuides: VectorGuides | null = null;
  #vectorSnaps: VectorGuides = { x: [], y: [] };
  // Where the pen's next anchor would go, while a path is drawn.
  #vectorHover: VectorPoint | null = null;
  // Reference layer being edited, see editReference().
  #referenceLayer: Layer | null = null;
  #referenceDrag: ReferenceDrag | null = null;

  connectedCallback() {
    if (this.#wired) { return; }
    // Init
    const context = this.$canvas.getContext('2d');
    const editBaseContext = this.$editBase.getContext('2d');
    const previewContext = this.$preview.getContext('2d');
    const onionContext = this.$onion.getContext('2d');
    if (context === null || editBaseContext === null || previewContext === null || onionContext === null) { return; }
    this.#context = context;
    this.#editBaseContext = editBaseContext;
    this.#previewContext = previewContext;
    this.#onionContext = onionContext;
    this.#wired = true;
    // Wire Up Events
    this.$canvas.addEventListener(
      'contextmenu',
      this.handleContextMenu.bind(this)
    );
    this.$canvas.addEventListener(
      'doubleclick',
      this.handleDoubleClick.bind(this)
    );
    this.$canvas.addEventListener(
      'pointerdown',
      this.handlePointerDown.bind(this)
    );
    this.$canvas.addEventListener(
      'pointerenter',
      this.handlePointerEnter.bind(this)
    );
    this.$canvas.addEventListener(
      'pointerleave',
      this.handlePointerLeave.bind(this)
    );
    // The cell a hovering pen or mouse would draw on.
    this.$canvas.addEventListener('pointermove', this.#handleHover);
    this.$canvas.addEventListener('pointerleave', this.#clearHover);
    this.$wrapper.addEventListener(
      'focus',
      this.handleFocus.bind(this)
    );
    this.$wrapper.addEventListener(
      'blur',
      this.handleBlur.bind(this)
    );
    this.$wrapper.addEventListener(
      'keypress',
      this.handleKeyPress.bind(this)
    );
    this.$wrapper.addEventListener(
      'keydown',
      this.handleKeyDown.bind(this)
    );
    this.$wrapper.addEventListener(
      'keyup',
      this.handleKeyUp.bind(this)
    );
    this.$grid.addEventListener(
      'pointerdown',
      this.#handleGridPointerDown.bind(this)
    );
    // Gradient points, see editGradient().
    this.$gradientStart.addEventListener('pointerdown', (e) => this.#handleFillHandleDown(e, 'start'));
    this.$gradientEnd.addEventListener('pointerdown', (e) => this.#handleFillHandleDown(e, 'end'));
    this.$gradientStart.addEventListener('keydown', (e) => this.#handleFillHandleKey(e, 'start'));
    this.$gradientEnd.addEventListener('keydown', (e) => this.#handleFillHandleKey(e, 'end'));
    // Pattern origin, see editPattern().
    this.$patternOrigin.addEventListener('pointerdown', (e) => this.#handleFillHandleDown(e, 'offset'));
    this.$patternOrigin.addEventListener('keydown', (e) => this.#handleFillHandleKey(e, 'offset'));
    // Vector anchors, handles and corners, see editVector().
    this.$vector.addEventListener('pointerdown', this.#handleVectorHandleDown);
    this.$vector.addEventListener('dblclick', this.#handleVectorDoubleClick);
    // Reference box sides and corners, see editReference().
    this.$reference.addEventListener('pointerdown', this.#handleReferenceHandleDown);
    this.$wrapper.addEventListener('paste', async (e: any) => {
      e.preventDefault();
      const clipboardContents = await navigator.clipboard.read();
      for (const item of clipboardContents) {
        if (item.types.includes("image/png")) {
          const pngBlob = await item.getType('image/png');
          console.log('read', pngBlob.size);
          const arrayBuffer = await pngBlob.arrayBuffer();
          console.log(readMetadata(new Uint8Array(arrayBuffer)));
        }
        if (item.types.includes('web application/easel+json')) {
          const textBlob = await item.getType('web application/easel+json');
          const text = await textBlob.text();
          console.log('Text content:', text);
        }
      }
    });
  }

  disconnectedCallback() {
    this.#syncDraftHover();
    // Back on the page in grid editing: listen again.
    if (this.#gridEditing) {
      this.#cancelGridDrag();
      document.removeEventListener('keydown', this.#handleGridEscape, true);
      queueMicrotask(() => {
        if (this.isConnected && this.#gridEditing) {
          document.addEventListener('keydown', this.#handleGridEscape, true);
        }
      });
    }
  }

  render(changes) {
    if (changes.width || changes.height) {
      this.#init();
    } else if (changes.size || changes.gridSize) {
      this.#applySize();
    } else if (changes.transparent) {
      this.#applyBackground();
    }
  }

  #reset = true;
  /**
   * Size the canvases to `width` x `height` and repaint them. The data is
   * cleared instead on the first call and after reset().
   */
  #init() {
    // One canvas pixel per image pixel, see #applySize() for the scaling.
    const width = Math.max(1, this.width);
    const height = Math.max(1, this.height);
    this.$canvas.width = width;
    this.$canvas.height = height;
    this.$editBase.width = width;
    this.$editBase.height = height;
    this.$onion.width = width;
    this.$onion.height = height;
    this.#cells = this.#context.createImageData(width, height);
    this.#editBaseCells = this.#editBaseContext.createImageData(width, height);
    this.#dirty = null;
    if (this.#reset) {
      // No default layer: callers (e.g. addLayer()) are expected to build
      // up #layers/#data explicitly. A seeded "Layer 1" here used to sit
      // at index 0 unknown to callers that always addLayer() their own
      // first layer too, leaving a phantom extra layer that (combined with
      // setData's indexing) silently absorbed every layer's paint.
      this.#layer = [0];
      this.#layers = [];
      this.#data = [];
      this.#export = fillGrid(this.width, this.height);
      this.#selectionPreview = fillGrid(this.width, this.height);
      this.#selection = fillGrid(this.width, this.height);
      this.#selectionPixels.clear();
      this.#reset = false;
      this.#undoHistory = [];
      this.#redoHistory = [];
    } else {
      this.#redraw();
    }
    this.#applySize();
    this.#drawOnion();
    // Guides follow the edges they are relative to.
    this.#renderGrid();
  }

  /**
   * Apply `size` and `gridSize` (zoom). Only restyles: the pixels are
   * scaled by CSS. Overlays drawn at full size (selection outline, guides,
   * previews) are redrawn, and only when they are shown.
   */
  #applySize() {
    const total = this.size + this.gridSize;
    const style = this.$wrapper.style;
    style.setProperty('--pg-columns', `${this.width}`);
    style.setProperty('--pg-rows', `${this.height}`);
    style.setProperty('--pg-cell', `${this.size}px`);
    style.setProperty('--pg-gap', `${this.gridSize}px`);
    style.setProperty('--pg-total', `${total}px`);
    this.$selection.setAttribute('viewBox', `0 0 ${this.width * total} ${this.height * total}`);
    this.#updateSymmetryGuide();
    this.#renderSelection();
    this.#renderFillEdit();
    this.#renderVectorEdit();
    this.#renderReferenceEdit();
    if (!this.$selectionPathPreview.classList.contains('hide')) {
      this.$selectionPathPreview.setAttribute('d', this.#selectionPathData(this.#selectionPreview));
    }
    // A preview being shown is drawn again by the next pointer move.
    this.#hoverCell = null;
    this.#clearShapePreview();
    this.#clearStampPreview();
    this.#drawGuides();
    this.#applyBackground();
    // Guides and named lines are placed by CSS, except grid editing's
    // handles which measure themselves.
    if (this.#gridEditing) {
      this.#renderGrid();
    }
  }

  /**
   * Transparency checkerboard behind the pixels, `transparent` only.
   */
  #applyBackground() {
    this.$wrapper.style.backgroundImage = this.transparent
      ? `url(${getCheckerTile(this.size, this.gridSize)})`
      : '';
  }

  /**
   * Selection outline path for a selection grid, in the svg's pixels.
   */
  #selectionPathData(grid: number[][]) {
    return bitmaskToPath(grid, { scale: this.size + this.gridSize })[0] ?? '';
  }

  /**
   * Grow or clip a cached grid in place so it is exactly width x height.
   * New rows/cells are filled with 0. Each grid is resized independently
   * so multi-layer grids never drift out of sync with each other (a prior
   * version resized `#export`/`#selection`/`#selectionPreview` once per
   * layer instead of once per grid, and used a single layer's length to
   * decide whether other layers needed growing, which could leave a layer
   * short and let #redraw read past its real length).
   * @param grid 2d grid to resize in place
   * @param width target width
   * @param height target height
   */
  #resizeGrid(grid: number[][], width: number, height: number) {
    if (grid.length > height) {
      grid.length = height;
    }
    for (let y = 0; y < height; y++) {
      if (!grid[y]) {
        grid[y] = new Array(width).fill(0);
        continue;
      }
      if (grid[y].length > width) {
        grid[y].length = width;
      } else {
        for (let x = grid[y].length; x < width; x++) {
          grid[y].push(0);
        }
      }
    }
  }

  #redraw() {
    // Resize every cached grid to the current width/height so stale
    // rows/columns are dropped when shrinking and missing rows/columns are
    // backfilled with 0 when growing, before anything reads from them.
    this.#data.forEach((layer) => this.#resizeGrid(layer, this.width, this.height));
    this.#layers.forEach((layer) => {
      const state = this.#fillState(layer);
      if (state) {
        this.#resizeGrid(state.area, this.width, this.height);
      }
    });
    // Vector shapes and references past the old edges show again, those
    // past the new ones are clipped.
    this.#layers.forEach((layer, index) => {
      if ((layer.vector || layer.reference) && this.#data[index]) {
        const grid = layer.vector
          ? renderVector(layer.vector, this.width, this.height)
          : renderReference(layer.reference!, this.width, this.height);
        grid.forEach((row, y) => row.forEach((color, x) => {
          this.#data[index][y][x] = color;
        }));
      }
    });
    this.#resizeGrid(this.#export, this.width, this.height);
    this.#resizeGrid(this.#selection, this.width, this.height);
    this.#resizeGrid(this.#selectionPreview, this.width, this.height);
    // Drop selection pixels that now fall outside the canvas so the
    // selection map stays in sync with the resized #selection grid.
    this.#selectionPixels.forEach(([x, y], key) => {
      if (x >= this.width || y >= this.height) {
        this.#selectionPixels.delete(key);
      }
    });
    if (this.#selectionPixels.size === 0) {
      this.$selectionPath.classList.toggle('hide', true);
    }

    // Write every pixel to the buffers, then put them on the canvases once.
    const exportLayers = this.getExportLayerIndexes();
    let exportChanged = false;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        this.#writeCell(x, y);
        if (this.#updateExport(x, y, exportLayers)) {
          exportChanged = true;
        }
      }
    }
    if (this.width > 0 && this.height > 0) {
      this.#dirty = { minX: 0, minY: 0, maxX: this.width - 1, maxY: this.height - 1 };
      this.#flushCells();
    }
    if (exportChanged) {
      this.#delayedChange();
    }
    // Colors may have changed.
    this.#drawOnion();
  }

  #isLayerVisible(layerIndex: number) {
    // Layers without metadata (e.g. applyTemplate) are always visible.
    return this.#layers[layerIndex]?.visible !== false;
  }

  /**
   * Color index shown on screen at x, y: topmost visible non-empty layer.
   */
  #getDisplayColor(x: number, y: number) {
    const hidden = this.#fillHidden;
    for (let l = this.#data.length - 1; l >= 0; l--) {
      if (!this.#isLayerVisible(l)) { continue; }
      if (hidden && this.#layers[l] === hidden) { continue; }
      const color = this.#data[l][y][x];
      if (color !== 0 && this.#clipShows(l, x, y, (base) => this.#isLayerVisible(base))) {
        return color;
      }
    }
    return 0;
  }

  /**
   * Whether layer `l` shows at x, y as far as clipping goes: always,
   * unless it's clipped, then only where its base (the nearest layer below
   * not clipped) is `shown` and has a pixel.
   */
  #clipShows(l: number, x: number, y: number, shown: (base: number) => boolean) {
    if (!this.#layers[l]?.clip) { return true; }
    let base = l - 1;
    while (base >= 0 && this.#layers[base]?.clip) { base--; }
    return base >= 0 && shown(base) && this.#data[base][y][x] !== 0;
  }

  /**
   * Active layers can only be drawn on when they exist, are visible and
   * are not locked. Gradient, pattern, vector and reference layers draw their own
   * pixels.
   */
  #canEditActiveLayers() {
    if (this.#data.length === 0) { return false; }
    return this.#layer.every((index) => {
      if (index < 0 || index >= this.#data.length) { return false; }
      const layer = this.#layers[index];
      return !layer || (layer.visible !== false && !layer.locked
        && layer.type !== 'gradient' && layer.type !== 'pattern' && layer.type !== 'vector'
        && layer.type !== 'reference');
    });
  }

  #handleChange() {
    // Due to perf, don't compute anything here
    // use this.$input.get... methods
    this.dispatchEvent(new CustomEvent('change', {
      detail: { export: this.#export }
    }));
  };

  #delayTimerId: number = 0;
  #delayedChange() {
    clearInterval(this.#delayTimerId);
    this.#delayTimerId = window.setTimeout(this.#handleChange.bind(this), 1000);
  };

  #previousPreview: Pixel[] = [];
  #setSelectionPreview(pixels: Pixel[]) {
    // Undo previous selection
    this.#previousPreview.forEach(({x, y}) => {
      if (x < 0 || x >= this.width || y < 0 || y >= this.height) { return; }
      this.#selectionPreview[y][x] = 0;
    });
    this.#previousPreview = pixels;
    pixels.forEach(({ x, y }) => {
      if (x < 0 || x >= this.width || y < 0 || y >= this.height) { return; }
      this.#selectionPreview[y][x] = 1;
    });
    this.$selectionPathPreview.classList.toggle('hide', false);
    this.$selectionPathPreview.setAttribute('d', this.#selectionPathData(this.#selectionPreview));
  }

  #clearSelectionPreview() {
    this.$selectionPathPreview.classList.toggle('hide', true);
    this.#previousPreview.forEach(({x, y}) => {
      if (x < 0 || x >= this.width || y < 0 || y >= this.height) { return; }
      this.#selectionPreview[y][x] = 0;
    });
  }

  clearSelection() {
    this.#selectionPixels.forEach(([x, y]) => {
      this.#selection[y][x] = 0;
    });
    this.#selectionPixels.clear();
    this.$selectionPath.classList.toggle('hide', true);
  }

  hasSelection() {
    return this.#selectionPixels.size !== 0;
  }

  /**
   * Get a JSON contents of the selected region
   */
  getSelection() {

  }

  #setSelectionPixel(x: number, y: number) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) { return; }
    this.#selectionPixels.set(`${x},${y}`, [x, y]);
    this.#selection[y][x] = 1;
  }

  #setPixel(x: number, y: number, color: number, layers = this.#layer) {
    if (x >= this.width || x < 0) {
      return;
      // throw new Error(`Invalid x; ${x} > ${this.width} or ${x} < 0`);
    }
    if (y >= this.height || y < 0) {
      return;
      // throw new Error(`Invalid y; ${y} > ${this.height} or ${x} < 0`);
    }
    // Verify this is the only place setting pixel data!
    const original = this.#strokeOriginal;
    const key = `${x},${y}`;
    if (original && !original.has(key)) {
      original.set(key, this.#data.map((layer) => layer[y][x]));
    }
    layers.forEach((layer) => {
      this.#data[layer][y][x] = color;
    });
    this.#drawCell(x, y);
    this.#updateExport(x, y);
    this.#delayedChange();
  }

  /**
   * Paint a single cell with whatever the topmost visible layer holds. A
   * pixel painted on a lower (or hidden) layer therefore never covers a
   * visible pixel above it. Shown at the end of the current task, so a
   * stroke or fill touching many cells puts them on the canvas once.
   */
  #drawCell(x: number, y: number) {
    this.#writeCell(x, y);
    const dirty = this.#dirty;
    if (dirty) {
      dirty.minX = Math.min(dirty.minX, x);
      dirty.maxX = Math.max(dirty.maxX, x);
      dirty.minY = Math.min(dirty.minY, y);
      dirty.maxY = Math.max(dirty.maxY, y);
    } else {
      this.#dirty = { minX: x, maxX: x, minY: y, maxY: y };
      queueMicrotask(() => this.#flushCells());
    }
  }

  /**
   * Write the color shown at x, y to the pixel buffers: the color itself,
   * and opaque white under it for the hovered look.
   */
  #writeCell(x: number, y: number) {
    const [r, g, b, a] = this.#colors[this.#getDisplayColor(x, y)] ?? EMPTY_COLOR;
    const alpha = Math.round(a * 255);
    const i = (y * this.#cells.width + x) * 4;
    const cells = this.#cells.data;
    cells[i] = r;
    cells[i + 1] = g;
    cells[i + 2] = b;
    cells[i + 3] = alpha;
    const editBase = this.#editBaseCells.data;
    editBase[i] = 255;
    editBase[i + 1] = 255;
    editBase[i + 2] = 255;
    editBase[i + 3] = alpha === 0 ? 0 : 255;
  }

  /**
   * Put the cells written since the last flush on the canvases.
   */
  #flushCells() {
    const dirty = this.#dirty;
    if (!dirty) { return; }
    this.#dirty = null;
    const { minX, minY, maxX, maxY } = dirty;
    const width = maxX - minX + 1;
    const height = maxY - minY + 1;
    this.#context.putImageData(this.#cells, 0, 0, minX, minY, width, height);
    this.#editBaseContext.putImageData(this.#editBaseCells, 0, 0, minX, minY, width, height);
  }

  #setPixelAll() {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        this.#setPixel(x, y, this.#data[this.#layer[0]][y][x]);
      }
    }
  }

  /**
   * Indexes of layers included in the export: flagged for export
   * (not `exclude`) and currently visible (not `hidden`).
   */
  getExportLayerIndexes() {
    return this.#layers.reduce((arr: any, layer: any, index: number) => {
      if (layer.export && layer.visible !== false) {
        arr.push(index);
      }
      return arr;
    }, []);
  }

  /**
   * Update cached export grid for performance.
   * @param x X
   * @param y Y
   * @param layers Export layer indexes, pass them when updating many cells
   * @returns true when the cached export color changed
   */
  #updateExport(x: number, y: number, layers: number[] = this.getExportLayerIndexes()) {
    let color = 0;
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      if (this.#data[layer][y][x] !== 0 && this.#clipShows(layer, x, y, (base) => layers.includes(base))) {
        color = this.#data[layer][y][x];
        break;
      }
    }
    const changed = this.#export[y][x] !== color;
    this.#export[y][x] = color;
    return changed;
  }

  // Cells covered by the shape preview dots, null when none are shown.
  #previousShapePreview: PreviewArea | null = null;

  /**
   * Show the shape preview dots.
   * @param pixels Shape pixels on the canvas (mirrors are added here)
   */
  #setPreview(pixels: Pixel[]) {
    pixels = this.#withSymmetry(pixels);
    const area = this.#getArea(pixels);
    this.#previousShapePreview = area;
    if (!area) {
      this.#releasePreview();
      return;
    }
    const totalSize = this.size + this.gridSize;
    const context = this.#getPreviewContext();
    context.clearRect(0, 0, this.$preview.width, this.$preview.height);
    const center = this.size / 2;
    const outerRadius = Math.max(1, this.size * 0.3);
    const innerRadius = Math.max(0.5, outerRadius - 1);
    pixels.forEach(({ x, y }) => {
      context.fillStyle = WHITE;
      context.beginPath();
      context.arc(x * totalSize + center, y * totalSize + center, outerRadius, 0, 2 * Math.PI);
      context.closePath();
      context.fill();
      context.fillStyle = '#1B79C8';
      context.beginPath();
      context.arc(x * totalSize + center, y * totalSize + center, innerRadius, 0, 2 * Math.PI);
      context.closePath();
      context.fill();
    });
    this.#dispatchDebug(area);
  }

  /**
   * Remove the shape preview dots, if any.
   */
  #clearShapePreview() {
    if (!this.#previousShapePreview) { return; }
    this.#previousShapePreview = null;
    this.#releasePreview();
  }

  /**
   * Cells spanned by pixels, null for none.
   */
  #getArea(pixels: Pixel[]): PreviewArea | null {
    let area: PreviewArea | null = null;
    for (const { x, y } of pixels) {
      area = area
        ? {
          minX: Math.min(area.minX, x),
          maxX: Math.max(area.maxX, x),
          minY: Math.min(area.minY, y),
          maxY: Math.max(area.maxY, y),
        }
        : { minX: x, maxX: x, minY: y, maxY: y };
    }
    return area;
  }

  /**
   * The preview canvas, sized to the editor at the current zoom. Only
   * sized while a preview is shown, so idle editors hold no full size
   * canvas.
   */
  #getPreviewContext() {
    const totalSize = this.size + this.gridSize;
    const width = Math.max(0, this.width * totalSize - this.gridSize);
    const height = Math.max(0, this.height * totalSize - this.gridSize);
    if (this.$preview.width !== width || this.$preview.height !== height) {
      this.$preview.width = width;
      this.$preview.height = height;
    }
    return this.#previewContext;
  }

  /**
   * Clear the preview canvas and free its memory.
   */
  #releasePreview() {
    if (this.$preview.width !== 0 || this.$preview.height !== 0) {
      this.$preview.width = 0;
      this.$preview.height = 0;
    }
  }

  #dispatchDebug({ minX, minY, maxX, maxY }: PreviewArea) {
    const totalSize = this.size + this.gridSize;
    this.dispatchEvent(new CustomEvent('debug', {
      detail: {
        x: minX * totalSize,
        y: minY * totalSize,
        width: (maxX - minX + 1) * totalSize,
        height: (maxY - minY + 1) * totalSize,
        canvas: this.$canvas,
        context: this.#context,
        editBase: this.$editBase,
        previewLayer: this.$preview,
      }
    }));
  }

  #clearStampPreview() {
    // Coming back to the same cell draws it again.
    this.#moveX = -1;
    this.#moveY = -1;
    if (!this.#previousShapePreview) {
      this.#releasePreview();
    }
  }

  #setStampPreview(pixels: Pixel[]) {
    const area = this.#getArea(pixels);
    if (!area) { return; }
    const totalSize = this.size + this.gridSize;
    const context = this.#getPreviewContext();
    context.clearRect(0, 0, this.$preview.width, this.$preview.height);
    context.fillStyle = '#1B79C8';
    pixels.forEach(({ x, y }) => {
      context.fillRect(x * totalSize + 2, y * totalSize + 2, this.size - 4, this.size - 4);
    });
    this.#dispatchDebug(area);
  }

  async copyPngToClipboard(blob, data) {
    try {
      // Ensure the blob is of type image/png if necessary
      // In many cases, the fetched blob's type is already correct
      if (blob.type !== "image/png") {
          console.error("Fetched resource is not a PNG image.");
          // Optional: convert to PNG using a canvas if needed
          // For conversion logic, see Stack Overflow links
          return;
      }

      // 3. Create a new ClipboardItem with the Blob
      const clipboardItem = new ClipboardItem({
        [blob.type]: blob,
        'web application/easel+json': new Blob([JSON.stringify(data)], { type: 'web application/easel+json' }),
      });

      // 4. Write the ClipboardItem to the clipboard
      await navigator.clipboard.write([clipboardItem]);

    } catch (err) {
      console.error('Failed to copy image: ', err.name, err.message);
    }
  }

  handleFocus() {
    if(!this.$wrapper.matches(':focus-visible')) {
      this.$wrapper.classList.toggle('ignore', true);
    }
  }

  handleBlur() {
    this.$wrapper.classList.toggle('ignore', false);
  }

  handleKeyPress(event: KeyboardEvent) {
    if (event.key === 'Delete') {
      event.preventDefault();
    }
  }

  async handleKeyDown(event: KeyboardEvent) {
    if (this.#handleGridKey(event)) { return; }
    if (this.#handleVectorKey(event)) { return; }
    if (this.#handleReferenceKey(event)) { return; }
    this.#isShift = true;
    switch (event.key) {
      case ' ':
        // stop page scroll
        event.preventDefault();
        break;
      case 'Escape':
        // Puts back a gradient or pattern drag, then stops editing it.
        if (this.#fillDrag) {
          this.#finishFillDrag(true);
          event.preventDefault();
          break;
        }
        if (this.#fillLayer && !event.defaultPrevented) {
          const type = this.#fillLayer.type;
          this.#editFill(null);
          this.dispatchEvent(new CustomEvent(`${type}edit`, { detail: { index: null } }));
          event.preventDefault();
          break;
        }
        // Not when it just ended grid editing. Handled, so the host
        // doesn't act on the same press (ex: change tools).
        if (!event.defaultPrevented && this.hasSelection()) {
          this.clearSelection();
          event.preventDefault();
        }
        break;
      case 'Delete':
        if (!this.#canEditActiveLayers()) { break; }
        this.#selectionPixels.forEach(([x, y]) => {
          this.#setPixel(x, y, 0);
        });
        this.clearSelection();
        break;
      case 'ArrowLeft':
        if (this.hasSelection()) {
          this.moveSelection(event.shiftKey ? -10 : -1, 0);
          event.preventDefault();
        }
        break;
      case 'ArrowRight':
        if (this.hasSelection()) {
          this.moveSelection(event.shiftKey ? 10 : 1, 0);
          event.preventDefault();
        }
        break;
      case 'ArrowUp':
        if (this.hasSelection()) {
          this.moveSelection(0, event.shiftKey ? -10 : -1);
          event.preventDefault();
        }
        break;
      case 'ArrowDown':
        if (this.hasSelection()) {
          this.moveSelection(0, event.shiftKey ? 10 : 1);
          event.preventDefault();
        }
        break;
    }
    if (event.ctrlKey) {
      switch (event.key) {
        case 'c':
          if (this.hasSelection()) {
            const image = await this.getSelectionPng();
            this.copyPngToClipboard(image, { x: 2, y: 2 });
          } else {
            const image = await this.getExportPng();
            this.copyPngToClipboard(image, {});
          }
          break;
        case 'z':
          if (event.shiftKey) {
            // modern redo keybinding
            this.redo();
          } else {
            this.undo();
          }
          break;
        case 'y':
          // legacy redo keybinding
          this.redo();
          break;
      }
    }
  }

  handleKeyUp(event: KeyboardEvent) {
    this.#isShift = false;
  }

  handleContextMenu(event: MouseEvent) {
    event?.preventDefault();
  }

  handleDoubleClick(event: MouseEvent) {
    event?.preventDefault();
  }

  #handlePointerMoveCache;
  #handlePointerUpCache;
  // Pointer drawing the current stroke; others (ex: a second finger) are ignored.
  #pointerId = -1;
  // Decided on pointerdown: `buttons` no longer has the eraser on pointerup.
  #isErasing = false;

  handlePointerDown(event: PointerEvent) {
    // A stroke that never got its pointerup (ex: missed outside the window)
    // is dropped, otherwise its document listeners would leak.
    if (this.#isPressed) {
      this.#cancelPointer();
    }
    // Grid editing never draws; clicking the canvas deselects a line.
    if (this.#gridEditing) {
      if (this.#gridSelected) {
        this.#gridSelected = null;
        this.#renderGrid();
      }
      return;
    }
    // A pen's side (barrel) button picks the color under the tip.
    if (event.pointerType === 'pen' && (event.buttons & 2) && !(event.buttons & 32)) {
      const [pickX, pickY] = this.#getCell(event);
      this.#pickColor(pickX, pickY);
      event.preventDefault();
      return;
    }
    if (event.buttons !== 1 && event.buttons !== 32) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (this.#data.length === 0) { return; }
    // The reference tool, and the cursor tool on reference layers.
    if (this.#handleReferenceDown(event)) { return; }
    // Vector tools, and the cursor tool on vector layers.
    if (this.#handleVectorDown(event)) { return; }
    // Locked or hidden layers can still be selected from, never drawn on.
    const isSelectMode = this.#inputMode === InputMode.Cursor
      || this.#inputMode === InputMode.SelectRectangle
      || this.#inputMode === InputMode.SelectEllipse
      || this.#inputMode === InputMode.SelectLasso
      || this.#inputMode === InputMode.SelectMagicWand;
    // Eyedropper, or Alt+click with a drawing tool.
    if (this.#inputMode === InputMode.Eyedropper || (event.altKey && !isSelectMode)) {
      const [pickX, pickY] = this.#getCell(event);
      this.#pickColor(pickX, pickY);
      event.preventDefault();
      return;
    }
    if (this.#fillTypeOf(this.#inputMode)) {
      this.#handleFillDown(event);
      return;
    }
    if (!isSelectMode && !this.#canEditActiveLayers()) {
      return;
    }
    // Update Modifiers
    this.#isAlt = event.altKey;
    this.#isCtrl = event.ctrlKey;
    this.#isShift = event.shiftKey;
    // Drawing
    const rect = this.$canvas.getBoundingClientRect();
    const totalSize = this.size + this.gridSize;
    let newX = Math.floor((event.clientX - rect.left) / totalSize);
    let newY = Math.floor((event.clientY - rect.top) / totalSize);
    // On the canvas the last row and column end at its edge (the grid gap
    // past them); a press from outside keeps its cell.
    if (!this.#outsidePress) {
      if (newX >= this.width) { newX = this.width - 1; }
      if (newY >= this.height) { newY = this.height - 1; }
    }
    // Before it counts as pressed, so the outline drawn where the pointer
    // hovered goes too: once pressed the preview is left alone, and the
    // outline would stay on the stroke's first pixel.
    this.#clearHover();
    this.#isPressed = true;
    // Every pixel the stroke changes, see cancelStroke().
    this.#strokeOriginal = new Map();
    this.#strokePath = [];
    this.#strokeHits.clear();
    this.#pointerId = event.pointerId;
    this.#isErasing = this.#inputMode === InputMode.Erase || event.buttons === 32;
    this.#startColor = this.#data[this.#layer[0]]?.[newY]?.[newX] ?? 0;
    this.#startX = newX;
    this.#startY = newY;
    this.#startClientX = event.clientX;
    this.#startClientY = event.clientY;
    this.#x = newX;
    this.#y = newY;
    this.#previousShapePreview = null;
    // Dragging from inside the selection moves its pixels; a click without
    // dragging still acts like the select tool.
    this.#move = null;
    if (isSelectMode
      && this.#inputMode !== InputMode.Cursor
      && !event.shiftKey
      && newX >= 0 && newY >= 0
      && this.#selection[newY]?.[newX] === 1
      && this.#canEditActiveLayers()) {
      this.#move = {
        startX: newX,
        startY: newY,
        source: this.#captureRegion(true),
        active: false,
      };
    }
    // Is Eraser (either the dedicated Erase tool, or a stylus's physical eraser tip)
    const color = this.#isErasing ? 0 : this.#color;
    switch (this.#inputMode) {
      case InputMode.Cursor:
        const currentColor = this.getColorAt(newX, newY);
        const index = this.getLayerAt(newX, newY);
        this.dispatchEvent(new CustomEvent('selectlayer', {
          detail: {
            color: currentColor,
            index
          }
        }));
        break;
      case InputMode.SelectLasso:
        this.#lassoPath = [[newX, newY]];
        this.#lassoOutlinePixels = new Set();
        this.#lassoOutlineList = [];
        break;
      case InputMode.Pixel:
      case InputMode.Erase:
        this.#strokeTo(newX, newY, color);
        break;
      case InputMode.Stamp:
        this.#inputStamp.forEach((point) => {
          this.#paint(newX + point[0], newY + point[1], color);
        });
        break;
      case InputMode.Fill:
        // Mirrored points are filled too; one already filled is a no-op.
        getSymmetryPoints(newX, newY, this.width, this.height, this.#symmetry).forEach(([fillX, fillY]) => {
          this.fill(fillX, fillY, color);
        });
        break;
    }
    // track movement
    this.#handlePointerMoveCache = this.handlePointerMove.bind(this);
    document.addEventListener('pointermove', this.#handlePointerMoveCache);
    // pointer outside
    this.#handlePointerUpCache = this.handlePointerUp.bind(this);
    document.addEventListener('pointerup', this.#handlePointerUpCache);
    // Interrupted by the browser or OS (ex: a system gesture)
    document.addEventListener('pointercancel', this.#handlePointerCancel);
  }

  // Set while handling a press from outside the canvas, see pointerDown().
  #outsidePress = false;

  /**
   * Handle a press the host got outside the canvas (ex: on the space
   * around it) as if it was on the canvas, its x, y past the edge: drawing
   * then starts there and comes onto the canvas as it is dragged. True
   * when taken; false leaves it to the host (ex: to deselect).
   *
   * Taken by the vector tools, the cursor on (or next to) the edited
   * vector, the freehand and shape tools, and the box and lasso select
   * tools. Never by tools that need a pixel (fill, eyedropper, magic wand).
   */
  pointerDown(event: PointerEvent): boolean {
    if (!this.#takesOutsidePress(event)) { return false; }
    this.#outsidePress = true;
    try {
      this.handlePointerDown(event);
    } finally {
      this.#outsidePress = false;
    }
    return true;
  }

  /**
   * Whether pointerDown() would take a press from outside the canvas at
   * `event`'s position, its buttons left out (ex: hovering there). Changes
   * nothing.
   */
  takesPointerDown(event: PointerEvent): boolean {
    return this.#takesOutsidePress(event, true);
  }

  // The stamp shown from outside the canvas, see pointerHover().
  #outsideHover = false;

  /**
   * The pointer over the space around the canvas, not pressed, passed on
   * by the host; `null` once it is gone (ex: over another editor). The
   * stamp shows the part of it that would land on the canvas. True when a
   * press there would be taken (see takesPointerDown()), ex: for the
   * host's cursor.
   */
  pointerHover(event: PointerEvent | null): boolean {
    const shown = this.#outsideHover;
    this.#outsideHover = false;
    if (event && this.#inputMode === InputMode.Stamp && !this.#isPressed && this.#wired) {
      const [x, y] = this.#getCell(event, false);
      const cells = this.#inputStamp
        .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
        .filter((cell) => cell.x >= 0 && cell.y >= 0 && cell.x < this.width && cell.y < this.height);
      if (cells.length) {
        this.#setStampPreview(cells);
        this.#outsideHover = true;
      }
    }
    if (shown && !this.#outsideHover) {
      this.#clearStampPreview();
    }
    return !!event && this.#takesOutsidePress(event, true);
  }

  /**
   * Whether pointerDown() takes a press from outside the canvas; `hover`:
   * whatever buttons are down.
   */
  #takesOutsidePress(event: PointerEvent, hover = false) {
    if (!this.#wired || this.#gridEditing || this.#data.length === 0) { return false; }
    if (!hover && event.buttons !== 1 && event.buttons !== 32) { return false; }
    if (this.#vectorToolOf(this.#inputMode)) { return true; }
    switch (this.#inputMode) {
      case InputMode.Cursor:
        return !this.#editedReference() && this.#canEditVector()
          && this.#isOnVector(this.#vectorPointAt(event));
      case InputMode.Pixel:
      case InputMode.Erase:
      case InputMode.Stamp:
      case InputMode.Line:
      case InputMode.Rectangle:
      case InputMode.RectangleOutline:
      case InputMode.Ellipse:
      case InputMode.EllipseOutline:
        // Alt picks a color, which needs a pixel.
        return !event.altKey && this.#canEditActiveLayers();
      case InputMode.SelectRectangle:
      case InputMode.SelectEllipse:
      case InputMode.SelectLasso:
        return true;
    }
    return false;
  }

  /**
   * Whether a freehand stroke (pencil, eraser, stamp) is being drawn: the
   * host can end it with endStroke() and go on in another editor.
   */
  isStroking() {
    return this.#isPressed && !this.#move && (this.#inputMode === InputMode.Pixel
      || this.#inputMode === InputMode.Erase
      || this.#inputMode === InputMode.Stamp);
  }

  /**
   * Whether a line, rectangle or ellipse of pixels is being dragged out:
   * another editor the host shows next to this one can draw its part of
   * it too (pointerDown() with the press that started it).
   */
  isDrawingShape() {
    return this.#isPressed && !this.#move && (this.#inputMode === InputMode.Line
      || this.#inputMode === InputMode.Rectangle
      || this.#inputMode === InputMode.RectangleOutline
      || this.#inputMode === InputMode.Ellipse
      || this.#inputMode === InputMode.EllipseOutline);
  }

  /**
   * Whether the pen is drawing a path: its next anchor can be put past the
   * canvas edge, so the host passes it presses from outside first.
   */
  isDrawingPath() {
    return this.#vectorDraft?.tool === 'pen';
  }

  /**
   * End the freehand stroke being drawn, keeping what it painted, as if
   * the pointer was released (ex: it went on to draw in another editor).
   */
  endStroke() {
    if (!this.isStroking()) { return; }
    this.#endPointer();
  }

  #pointerOutside = false;

  cleanupPointerGlobal() {
    document.removeEventListener('pointermove', this.#handlePointerMoveCache);
    document.removeEventListener('pointerup', this.#handlePointerUpCache);
    document.removeEventListener('pointercancel', this.#handlePointerCancel);
  }

  #handlePointerCancel = (event: PointerEvent) => {
    if (event.pointerId !== this.#pointerId) { return; }
    this.#cancelPointer();
  };

  /**
   * End the stroke without committing it: shapes and selections are
   * dropped and dragged pixels go back. Pixels already painted stay.
   */
  #cancelPointer() {
    const move = this.#move;
    this.#move = null;
    if (move?.active) {
      this.#applyRegion(move.source, translateMap(0, 0));
    }
    if (this.#inputMode === InputMode.SelectRectangle
      || this.#inputMode === InputMode.SelectEllipse
      || this.#inputMode === InputMode.SelectLasso) {
      this.#clearSelectionPreview();
    }
    this.#endPointer();
  }

  handlePointerUp(event: PointerEvent) {
    if (!this.#isPressed || event.pointerId !== this.#pointerId) { return; }
    const [rawX, rawY] = this.#getCell(event, false);
    // Shapes and drag selections use the unclamped cell, like their pointer
    // move preview, so releasing past the edge keeps the previewed shape
    // instead of squashing it against the canvas edge. Click actions need a
    // cell on the canvas.
    const isUnclamped = this.#inputMode === InputMode.Line
      || this.#inputMode === InputMode.Rectangle
      || this.#inputMode === InputMode.RectangleOutline
      || this.#inputMode === InputMode.Ellipse
      || this.#inputMode === InputMode.EllipseOutline
      || this.#inputMode === InputMode.SelectRectangle
      || this.#inputMode === InputMode.SelectEllipse;
    const [newX, newY] = isUnclamped ? [rawX, rawY] : this.#getCell(event);
    // Selected pixels were dragged. Uses the unclamped cell, like pointer
    // moves, so releasing past the edge drops what left the canvas.
    const move = this.#move;
    this.#move = null;
    if (move) {
      if (move.active || rawX !== move.startX || rawY !== move.startY) {
        this.#applyRegion(move.source, translateMap(rawX - move.startX, rawY - move.startY));
        this.#endPointer();
        return;
      }
    }
    const isDragSelect = this.#inputMode === InputMode.SelectRectangle
      || this.#inputMode === InputMode.SelectEllipse
      || this.#inputMode === InputMode.SelectLasso;
    // Is Eraser (either the dedicated Erase tool, or a stylus's physical eraser tip)
    const activeColor = this.#isErasing ? 0 : this.#color;
    // Shapes are only computed where they land on the canvas.
    const bounds = this.#getBounds();
    // Select tools moving less than 3px act as a click to deselect,
    // shift keeps the current selection
    if (isDragSelect
      && Math.abs(event.clientX - this.#startClientX) < 3
      && Math.abs(event.clientY - this.#startClientY) < 3) {
      this.#clearSelectionPreview();
      if (!event.shiftKey) {
        this.clearSelection();
      }
    } else if (newX === this.#startX && newY === this.#startY) {
      switch (this.#inputMode) {
        case InputMode.SelectMagicWand:
          if (!event.shiftKey) {
            this.clearSelection();
          }
          const color = this.#data[this.#layer[0]][newY][newX];
          const pixels = getFloodFill(this.#data[this.#layer[0]], newX, newY, [color]);
          pixels.forEach(([x, y]) => {
            this.#setSelectionPixel(x, y);
          });
          this.$selectionPathPreview.classList.toggle('hide', true);
          this.$selectionPath.classList.toggle('hide', false);
          this.$selectionPath.setAttribute('d', this.#selectionPathData(this.#selection));
          break;
        case InputMode.Pixel:
          // Same as current color
          if (this.#startColor === this.#color) {
            this.#paint(newX, newY, 0);
          }
          break;
        case InputMode.Stamp:
          // Same as current color
          if (this.#startColor === this.#color) {
            this.#inputStamp.forEach((point) => {
              this.#paint(newX + point[0], newY + point[1], 0);
            });
          }
          break;
      }
    } else {
      switch (this.#inputMode) {
        case InputMode.SelectRectangle:
          this.#clearSelectionPreview();
          if (!event.shiftKey) {
            this.clearSelection();
          }
          getRectanglePixels(this.#startX, this.#startY, newX, newY, bounds).forEach(({ x, y }) => {
            this.#setSelectionPixel(x, y);
          });
          this.$selectionPathPreview.classList.toggle('hide', true);
          this.$selectionPath.classList.toggle('hide', false);
          this.$selectionPath.setAttribute('d', this.#selectionPathData(this.#selection));
          break;
        case InputMode.SelectEllipse:
          this.#clearSelectionPreview();
          if (!event.shiftKey) {
            this.clearSelection();
          }
          getEllipsePixels(this.#startX, this.#startY, newX, newY, bounds).forEach(({ x, y }) => {
            this.#setSelectionPixel(x, y);
          });
          this.$selectionPathPreview.classList.toggle('hide', true);
          this.$selectionPath.classList.toggle('hide', false);
          this.$selectionPath.setAttribute('d', this.#selectionPathData(this.#selection));
          break;
        case InputMode.SelectLasso:
          this.#clearSelectionPreview();
          if (!event.shiftKey) {
            this.clearSelection();
          }
          getLassoPixels(this.#lassoPath, bounds).forEach(({ x, y }) => {
            this.#setSelectionPixel(x, y);
          });
          this.$selectionPathPreview.classList.toggle('hide', true);
          this.$selectionPath.classList.toggle('hide', false);
          this.$selectionPath.setAttribute('d', this.#selectionPathData(this.#selection));
          break;
        case InputMode.Line:
        case InputMode.Rectangle:
        case InputMode.RectangleOutline:
        case InputMode.Ellipse:
        case InputMode.EllipseOutline:
          this.#getShapePixels(this.#startX, this.#startY, newX, newY).forEach(({ x, y }) => {
            this.#paint(x, y, activeColor);
          });
          break;
      }
    }
    this.#endPointer();
  }

  /**
   * Canvas area for the shape utils. Shapes dragged past the edge are only
   * computed where they land on the canvas, so far drags stay cheap.
   */
  #getBounds(): Bounds {
    return { width: this.width, height: this.height };
  }

  /**
   * Pixels of the Line / Rectangle / Ellipse tools between two cells, only
   * those on the canvas. Shared by the preview and the final paint so they
   * always match.
   */
  #getShapePixels(x0: number, y0: number, x1: number, y1: number): Pixel[] {
    const bounds = this.#getBounds();
    switch (this.#inputMode) {
      case InputMode.Line:
        return clipPixels(getLinePixels(x0, y0, x1, y1), bounds);
      case InputMode.Rectangle:
        return getRectanglePixels(x0, y0, x1, y1, bounds);
      case InputMode.RectangleOutline:
        return clipPixels(getRectangleOutlinePixels(x0, y0, x1, y1), bounds);
      case InputMode.Ellipse:
        return getEllipsePixels(x0, y0, x1, y1, bounds);
      case InputMode.EllipseOutline:
        return getEllipseOutlinePixels(x0, y0, x1, y1, bounds);
    }
    return [];
  }

  #endPointer() {
    this.#x = -1;
    this.#y = -1;
    this.#pointerId = -1;
    this.#isPressed = false;
    this.#strokeOriginal = null;
    this.#strokePath = [];
    this.#strokeHits.clear();
    this.cleanupPointerGlobal();
    // A preview not covered by the painted shape (ex: released on the start
    // cell after dragging away) would otherwise stay on screen.
    this.#clearShapePreview();
    if (this.#pointerOutside) {
      this.#setEditing(false);
    }
  }

  /**
   * Hovered (editing) look: painted pixels get a white edge. Only toggles
   * styles, see `.active` in the css.
   */
  #setEditing(editing: boolean) {
    this.#isEditing = editing;
    this.$wrapper.classList.toggle('active', editing);
  }

  handlePointerMove(event: PointerEvent) {
    const canvas = this.$canvas;
    if (this.#isPressed) {
      if (event.pointerId !== this.#pointerId) { return; }
      // Released without a pointerup reaching us (ex: outside the window).
      if (event.buttons === 0) {
        this.#cancelPointer();
        return;
      }
      this.#isAlt = event.altKey;
      this.#isCtrl = event.ctrlKey;
      this.#isShift = event.shiftKey;
      const data = this.#data;
      const rect = canvas.getBoundingClientRect();
      const totalSize = this.size + this.gridSize;
      const points: [number, number][] = [];
      const startX = this.#startX;
      const startY = this.#startY;
      const x = this.#x;
      const y = this.#y;
      // If supported get all the inbetween points
      // really noticable for pen support + pencil tool
      if (typeof event.getCoalescedEvents === 'function') {
        // Can be empty (ex: synthetic events); then use the event itself.
        const coalesced = event.getCoalescedEvents();
        const events = coalesced.length ? coalesced : [event];
        for (const evt of events) {
          let tX = Math.floor((evt.clientX - rect.left) / totalSize);
          let tY = Math.floor((evt.clientY - rect.top) / totalSize);
          if (tX === x && tY === y) {
            continue;
          }
          points.push([tX, tY]);
        }
      } else {
        let newX = Math.floor((event.clientX - rect.left) / totalSize);
        let newY = Math.floor((event.clientY - rect.top) / totalSize);
        if (newX === x && newY === y) { return; }
        points.push([newX, newY]);
      }
      // Is Eraser (either the dedicated Erase tool, or a stylus's physical eraser tip)
      const color = this.#inputMode === InputMode.Erase || event.buttons === 32 ? 0 : this.#color;
      // Shape tools only care about the last point
      if (points.length === 0) { return; }
      const [lastX, lastY] = points.at(-1) as [number, number];
      // This is not ideal, but might be good enough,
      // really it should be finding the point furthest absolute
      // point from startX/startY.
      this.#x = lastX;
      this.#y = lastY;
      const move = this.#move;
      if (move) {
        if (lastX !== move.startX || lastY !== move.startY) {
          move.active = true;
        }
        if (move.active) {
          this.#clearSelectionPreview();
          this.#applyRegion(move.source, translateMap(lastX - move.startX, lastY - move.startY));
        }
        return;
      }
      switch (this.#inputMode) {
        case InputMode.SelectRectangle:
          this.#setSelectionPreview(getRectanglePixels(startX, startY, lastX, lastY, this.#getBounds()));
          break;
        case InputMode.SelectEllipse:
          this.#setSelectionPreview(getEllipsePixels(startX, startY, lastX, lastY, this.#getBounds()));
          break;
        case InputMode.SelectLasso: {
          const [sx, sy] = this.#lassoPath[0];
          for (const [px, py] of points) {
            const [prevX, prevY] = this.#lassoPath.at(-1)!;
            for (const { x: lx, y: ly } of getLinePixels(prevX, prevY, px, py)) {
              const key = `${lx},${ly}`;
              if (!this.#lassoOutlinePixels.has(key)) {
                this.#lassoOutlinePixels.add(key);
                this.#lassoOutlineList.push({ x: lx, y: ly });
              }
            }
            this.#lassoPath.push([px, py]);
          }
          const [cx, cy] = this.#lassoPath.at(-1)!;
          const closing = getLinePixels(cx, cy, sx, sy)
            .filter(({ x: lx, y: ly }) => !this.#lassoOutlinePixels.has(`${lx},${ly}`));
          this.#setSelectionPreview([...this.#lassoOutlineList, ...closing]);
          break;
        }
        // Every cell between pointer positions, so fast strokes leave
        // no gaps.
        case InputMode.Pixel:
        case InputMode.Erase: {
          let from: [number, number] = [x, y];
          for (const point of points) {
            strokeCells(from[0], from[1], point[0], point[1]).forEach((cell) => {
              this.#strokeTo(cell.x, cell.y, color);
            });
            from = point;
          }
          break;
        }
        case InputMode.Stamp: {
          let from: [number, number] = [x, y];
          for (const point of points) {
            strokeCells(from[0], from[1], point[0], point[1]).forEach((cell) => {
              this.#inputStamp.forEach((arr) => {
                this.#paint(cell.x + arr[0], cell.y + arr[1], color);
              });
            });
            from = point;
          }
          break;
        }
        case InputMode.Line:
        case InputMode.Rectangle:
        case InputMode.RectangleOutline:
        case InputMode.Ellipse:
        case InputMode.EllipseOutline:
          this.#setPreview(this.#getShapePixels(startX, startY, lastX, lastY));
          break;
      }
    }
  }

  handlePointerEnter(event: MouseEvent) {
    // Nothing is drawn while grid editing, so hovering changes nothing.
    if (this.#gridEditing) { return; }
    if (!this.#isPressed && !this.#isEditing) {
      this.#setEditing(true);
    }
    // Track pointer movement, also when back from dragging outside (leaving
    // removed the tracking).
    if (this.#inputMode === InputMode.Stamp) {
      this.#attachStampPreview();
    }
    this.#pointerOutside = false;
  }

  #attachStampPreview() {
    // Never twice, each bind is a new listener.
    this.$canvas.removeEventListener('pointermove', this.#handlePointerMovePreviewCache);
    this.$canvas.removeEventListener('pointerleave', this.#handlePointerLeavePreviewCache);
    this.#handlePointerMovePreviewCache = this.handlePointerMovePreview.bind(this);
    this.$canvas.addEventListener('pointermove', this.#handlePointerMovePreviewCache);
    this.#handlePointerLeavePreviewCache = this.handlePointerLeavePreview.bind(this);
    this.$canvas.addEventListener('pointerleave', this.#handlePointerLeavePreviewCache);
  }

  #moveX = -1;
  #moveY = -1;
  #handlePointerMovePreviewCache;
  handlePointerMovePreview(event: MouseEvent) {
    const rect = this.$canvas.getBoundingClientRect();
    const totalSize = this.size + this.gridSize;
    let newX = Math.floor((event.clientX - rect.left) / totalSize);
    let newY = Math.floor((event.clientY - rect.top) / totalSize);
    if (newX === this.#moveX && newY === this.#moveY) { return; }
    if (newX < 0 || newY < 0) { return; }
    this.#setStampPreview(this.#inputStamp.map(arr => ({ x: arr[0] + newX, y: arr[1] + newY })));
    this.#moveX = newX;
    this.#moveY = newY;
  }

  #handlePointerLeavePreviewCache;
  handlePointerLeavePreview() {
    this.#clearStampPreview();
    this.$canvas.removeEventListener('pointermove', this.#handlePointerMovePreviewCache);
    this.$canvas.removeEventListener('pointerleave', this.#handlePointerLeavePreviewCache);
  }

  handlePointerLeave(event: MouseEvent) {
    if (this.#gridEditing) { return; }
    if (!this.#isPressed) {
      this.#setEditing(false);
      // remove preview tracking
      this.$canvas.removeEventListener('pointermove', this.#handlePointerMovePreviewCache);
    } else if (this.#isEditing) {
      this.#pointerOutside = true;
    }
  }

  mergeColor(fromIndex: number, toIndex: number) {
    // ToDo: Code this
  }

  /**
   * ToDo: Delete this method
   */
  clear() {
    const gridEmpty = fillGrid(this.width, this.height);
    const diff = diffGrid(this.#data[this.#layer[0]], gridEmpty);
    this.#data = [fillGrid(this.width, this.height)];
    this.#export = fillGrid(this.width, this.height);
    this.#selectionPreview = fillGrid(this.width, this.height);
    this.#selection = fillGrid(this.width, this.height);
    this.#selectionPixels.clear();
    this.$selectionPath.classList.toggle('hide', true);
    // Repaint from the cleared data (the old pixels used to stay on screen).
    this.#redraw();
  }

  reset() {
    this.#reset = true;
    this.#init();
  }

  clearHistory() {
    this.#undoHistory = [];
    this.#redoHistory = [];
  }

  getHistory() {
    return this.#undoHistory;
  }

  applyTemplate(template: number[][]) {
    this.#data = [template];
    this.#setPixelAll();
  }

  /**
   * Pixels to transform (the selection, otherwise every pixel) and a copy
   * of each active layer to transform from.
   * @param useSelection Use the selection when there is one
   */
  #captureRegion(useSelection = true): RegionSource {
    const selected = useSelection && this.hasSelection();
    const region: RegionPoint[] = [];
    if (selected) {
      this.#selectionPixels.forEach(([x, y]) => region.push([x, y]));
    } else {
      for (let y = 0; y < this.height; y++) {
        for (let x = 0; x < this.width; x++) {
          region.push([x, y]);
        }
      }
    }
    const layers = new Map<number, number[][]>();
    this.#layer.forEach((index) => {
      if (this.#data[index]) {
        layers.set(index, cloneGrid(this.#data[index]));
      }
    });
    return { selected, region, layers };
  }

  /**
   * Move a captured region's pixels on its layers, repainting only cells
   * that change. A captured selection moves with its pixels.
   */
  #applyRegion(source: RegionSource, map: RegionMap) {
    source.layers.forEach((original, layerIndex) => {
      const next = transformGrid(original, source.region, map);
      const current = this.#data[layerIndex];
      if (!current) { return; }
      for (let y = 0; y < this.height; y++) {
        for (let x = 0; x < this.width; x++) {
          if (current[y][x] !== next[y][x]) {
            this.#setPixel(x, y, next[y][x], [layerIndex]);
          }
        }
      }
    });
    if (source.selected) {
      this.clearSelection();
      source.region.forEach(([x, y]) => {
        const [newX, newY] = map(x, y);
        this.#setSelectionPixel(newX, newY);
      });
      this.#renderSelection();
    }
  }

  /**
   * Transform the selection, or the whole active layer without one.
   * @returns false when the active layer is locked or hidden
   */
  #transform(getMap: (bounds: ReturnType<typeof getRegionBounds>) => RegionMap, useSelection = true) {
    if (!this.#canEditActiveLayers()) { return false; }
    const source = this.#captureRegion(useSelection);
    if (!source.region.length) { return false; }
    this.#applyRegion(source, getMap(getRegionBounds(source.region)));
    return true;
  }

  #renderSelection() {
    const empty = this.#selectionPixels.size === 0;
    this.$selectionPath.classList.toggle('hide', empty);
    if (!empty) {
      this.$selectionPath.setAttribute('d', this.#selectionPathData(this.#selection));
    }
  }

  /**
   * Flip the selection (or active layer) left to right.
   * @returns false when the active layer can't be edited
   */
  flipHorizontal() {
    return this.#transform(flipHorizontalMap);
  }

  /**
   * Flip the selection (or active layer) top to bottom.
   * @returns false when the active layer can't be edited
   */
  flipVertical() {
    return this.#transform(flipVerticalMap);
  }

  /**
   * Translate the whole active layer. Pixels moved off the canvas are lost.
   */
  move(translateX: number, translateY: number) {
    return this.#transform(() => translateMap(translateX, translateY), false);
  }

  invert() {
    // Only works with 2 colors
    if (this.getActiveColors().length > 2) {
      return;
    }
    iterateGrid(this.#data[this.#layer[0]], (x, y) => {
      this.#data[this.#layer[0]][y][x] = this.#data[this.#layer[0]][y][x] === 0 ? 1 : 0;
    });
    this.#setPixelAll();
  }

  /**
   * Show the grid and shape guides (ex: circle and square keylines for
   * 22x22) under the pixels.
   */
  applyGuides() {
    if (!this.#guidesCanvas) {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('part', 'guides');
      // Under the pixels, above the checkerboard.
      this.$wrapper.insertBefore(canvas, this.$editBase);
      this.#guidesCanvas = canvas;
    }
    this.#drawGuides();
  }

  clearGuides() {
    this.#guidesCanvas?.remove();
    this.#guidesCanvas = null;
  }

  /**
   * Draw the guides at the current size, if applied.
   */
  #drawGuides() {
    const canvas = this.#guidesCanvas;
    if (!canvas) { return; }
    const guides = getGuides(this.width, this.height, this.size, this.gridSize) as HTMLCanvasElement;
    canvas.width = guides.width;
    canvas.height = guides.height;
    canvas.getContext('2d')?.drawImage(guides, 0, 0);
  }

  undo() {
    // ToDo: Rewrite to use new history api
    const historyItems = this.#undoHistory.pop();
    if (!historyItems) { return; }
    this.#redoHistory.push(historyItems);
    historyItems.forEach((historyItem) => {
      switch (historyItem.type) {
        case HistoryType.Pixel:
          (historyItem.data as HistoryPixelType).pixels.forEach((item) => {
            const [x, y] = item;
            this.#data[this.#layer[0]][y][x] = item[2];
            // redraw canvas
          });
          break;
      }
    });
  }

  redo() {
    // ToDo: Rewrite to use new history api
    /*const revert = this.#redoHistory.pop();
    if (!revert) { return; }
    this.#undoHistory.push(revert);
    revert?.forEach((item) => {
      const [x, y] = item;
      this.#data[y][x] = item[2];
      // redraw canvas
    });*/
  }

  /**
   * Rotate the selection (or active layer) 90° clockwise around its
   * center. On a non-square canvas, pixels turned past the edge are lost.
   * @returns false when the active layer can't be edited
   */
  rotateClockwise() {
    return this.#transform((bounds) => rotateMap(bounds, false));
  }

  /**
   * Rotate the selection (or active layer) 90° counter-clockwise.
   * @returns false when the active layer can't be edited
   */
  rotateCounterclockwise() {
    return this.#transform((bounds) => rotateMap(bounds, true));
  }

  /**
   * Mirror drawing across the canvas center while painting.
   * @param mode `none`, `horizontal` (left/right), `vertical` (top/bottom)
   * or `both`
   */
  setSymmetry(mode: Symmetry) {
    this.#symmetry = mode;
    this.#updateSymmetryGuide();
  }

  getSymmetry() {
    return this.#symmetry;
  }

  #updateSymmetryGuide() {
    // Visible area, without the trailing grid line.
    const total = this.size + this.gridSize;
    const width = this.width * total - this.gridSize;
    const height = this.height * total - this.gridSize;
    const parts: string[] = [];
    if (this.#symmetry === 'horizontal' || this.#symmetry === 'both') {
      parts.push(`M${width / 2},0V${height}`);
    }
    if (this.#symmetry === 'vertical' || this.#symmetry === 'both') {
      parts.push(`M0,${height / 2}H${width}`);
    }
    this.$symmetryPath.setAttribute('d', parts.join(''));
    this.$symmetryPath.classList.toggle('hide', parts.length === 0);
  }

  /**
   * Draw a pixel and its mirrored copies.
   */
  #paint(x: number, y: number, color: number) {
    getSymmetryPoints(x, y, this.width, this.height, this.#symmetry).forEach(([px, py]) => {
      this.#setPixel(px, py, color);
    });
  }

  /**
   * Draw the next cell of a freehand stroke (pencil, eraser). Pixel
   * perfect puts back the corner of any L the last three cells make.
   */
  #strokeTo(x: number, y: number, color: number) {
    this.#paint(x, y, color);
    const hits = this.#strokeHits;
    const key = `${x},${y}`;
    hits.set(key, (hits.get(key) ?? 0) + 1);
    const path = this.#strokePath;
    path.push({ x, y });
    if (this.#pixelPerfect && path.length >= 3) {
      const [a, b, c] = path.slice(-3);
      if (isPixelPerfectCorner(a, b, c)) {
        const cornerKey = `${b.x},${b.y}`;
        const left = (hits.get(cornerKey) ?? 1) - 1;
        hits.set(cornerKey, left);
        // Drawn again elsewhere in the stroke: kept.
        if (left === 0) {
          getSymmetryPoints(b.x, b.y, this.width, this.height, this.#symmetry).forEach(([px, py]) => {
            // A mirror that is a cell of the stroke itself stays.
            if (px !== b.x || py !== b.y) {
              if ((hits.get(`${px},${py}`) ?? 0) > 0) { return; }
            }
            this.#restoreCell(px, py);
          });
        }
        path.splice(path.length - 2, 1);
      }
    }
    if (path.length > 3) {
      path.splice(0, path.length - 3);
    }
  }

  /**
   * Put back a cell's pixels from before the stroke being drawn.
   */
  #restoreCell(x: number, y: number) {
    const original = this.#strokeOriginal;
    const key = `${x},${y}`;
    const values = original?.get(key);
    if (!original || !values) { return; }
    original.delete(key);
    values.forEach((value, layer) => {
      if (this.#data[layer]) {
        this.#data[layer][y][x] = value;
      }
    });
    this.#drawCell(x, y);
    this.#updateExport(x, y);
    this.#delayedChange();
  }

  /**
   * Stop the stroke being drawn, if any, and put back every pixel it
   * changed. Ex: a second finger turning a touch into a pinch.
   */
  cancelStroke() {
    if (!this.#isPressed) { return; }
    const original = this.#strokeOriginal;
    if (original) {
      [...original.keys()].forEach((key) => {
        const [x, y] = key.split(',').map(Number);
        this.#restoreCell(x, y);
      });
    }
    this.#cancelPointer();
  }

  /**
   * Pixel perfect pencil and eraser strokes: the corner of each L a
   * freehand line makes is left out, so it stays one pixel wide.
   */
  setPixelPerfect(pixelPerfect: boolean) {
    this.#pixelPerfect = pixelPerfect;
  }

  getPixelPerfect() {
    return this.#pixelPerfect;
  }

  /**
   * Show faint images under the pixels, ex: the frames before and after
   * this one in an animation, in the editor's colors. Later skins are
   * drawn over earlier ones; grids of another size are left out. Pass []
   * to remove them.
   */
  setOnionSkins(skins: OnionSkin[]) {
    this.#onionSkins = skins;
    this.#drawOnion();
  }

  #drawOnion() {
    const context = this.#onionContext;
    if (!context) { return; }
    const { width, height } = this.$onion;
    const skins = this.#onionSkins.filter(({ grid }) => grid.length === this.height
      && grid.every((row) => row.length === this.width));
    if (!skins.length) {
      context.clearRect(0, 0, width, height);
      return;
    }
    const image = context.createImageData(width, height);
    const data = image.data;
    skins.forEach(({ grid, tint, opacity = 0.3 }) => {
      grid.forEach((row, y) => {
        row.forEach((index, x) => {
          if (index === 0) { return; }
          const [r, g, b, a] = this.#colors[index] ?? EMPTY_COLOR;
          const alpha = a * opacity;
          if (alpha === 0) { return; }
          const color = tint
            ? [(r + tint[0]) / 2, (g + tint[1]) / 2, (b + tint[2]) / 2]
            : [r, g, b];
          // Over what earlier skins drew.
          const i = (y * width + x) * 4;
          const below = data[i + 3] / 255;
          const out = alpha + below * (1 - alpha);
          for (let c = 0; c < 3; c++) {
            data[i + c] = Math.round((color[c] * alpha + data[i + c] * below * (1 - alpha)) / out);
          }
          data[i + 3] = Math.round(out * 255);
        });
      });
    });
    context.putImageData(image, 0, 0);
  }

  /**
   * Outline the cell (and its mirrors) a hovering pen or mouse would draw
   * on, for the drawing tools.
   */
  #handleHover = (event: PointerEvent) => {
    if (this.#draftHover && this.#vectorDraft?.tool !== 'pen') {
      this.#syncDraftHover();
    }
    if (this.#isPressed || this.#fillDrag || this.#vectorDrag || this.#referenceDrag) { return; }
    // Over the edited reference's box: it can be dragged.
    if (this.#referenceLayer) {
      const [cellX, cellY] = this.#getCell(event, false);
      this.$wrapper.classList.toggle('reference-hover', this.#isOnReference(cellX, cellY));
    }
    // The pen's next segment follows the pointer.
    const draft = this.#vectorDraft;
    if (draft?.tool === 'pen' && draft.shape.type === 'path' && event.buttons === 0) {
      const point = this.#vectorPointAt(event);
      const last = draft.shape.nodes[draft.shape.nodes.length - 1];
      const hover = this.#clampAnchor(event.shiftKey && last ? snapVectorAngle(last.point, point) : point);
      if (hover[0] !== this.#vectorHover?.[0] || hover[1] !== this.#vectorHover?.[1]) {
        this.#vectorHover = hover;
        this.#renderVectorEdit();
      }
    }
    if (this.#gridEditing || event.buttons !== 0 || event.pointerType === 'touch'
      || !HOVER_MODES.has(this.#inputMode) || this.#data.length === 0) {
      this.#clearHover();
      return;
    }
    const [x, y] = this.#getCell(event, false);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
      this.#clearHover();
      return;
    }
    if (this.#hoverCell?.x === x && this.#hoverCell?.y === y) { return; }
    this.#drawHover(x, y);
  };

  #drawHover(x: number, y: number) {
    this.#hoverCell = { x, y };
    const totalSize = this.size + this.gridSize;
    const context = this.#getPreviewContext();
    context.clearRect(0, 0, this.$preview.width, this.$preview.height);
    context.lineWidth = 1;
    if (this.#drawBrushHover(context, x, y)) { return; }
    getSymmetryPoints(x, y, this.width, this.height, this.#symmetry).forEach(([px, py]) => {
      const left = px * totalSize;
      const top = py * totalSize;
      // Dark then light, seen on any color.
      context.strokeStyle = '#1B79C8';
      context.strokeRect(left + 0.5, top + 0.5, this.size - 1, this.size - 1);
      if (this.size >= 5) {
        context.strokeStyle = WHITE;
        context.strokeRect(left + 1.5, top + 1.5, this.size - 3, this.size - 3);
      }
    });
  }

  #clearHover = () => {
    if (!this.#hoverCell) { return; }
    this.#hoverCell = null;
    if (!this.#isPressed && !this.#previousShapePreview) {
      this.#releasePreview();
    }
  };

  /**
   * Outline of the gradient and pattern tools' brush around x, y,
   * instead of the cell outline. False when the brush isn't used (another
   * tool, or a press would use the selection as the area).
   */
  #drawBrushHover(context: CanvasRenderingContext2D, x: number, y: number) {
    if (!this.#fillTypeOf(this.#inputMode)) { return false; }
    if (!this.#fillLayer && this.hasSelection()) { return false; }
    const cells = brushCells(this.#fillBrush, this.#fillBrushShape);
    const shift = Math.floor((this.#fillBrush - 1) / 2);
    const size = Math.max(1, Math.round(this.#fillBrush));
    const grid = fillGrid(size, size);
    cells.forEach(([dx, dy]) => {
      grid[dy + shift][dx + shift] = 1;
    });
    const totalSize = this.size + this.gridSize;
    const path = new Path2D(bitmaskToPath(grid, { scale: totalSize })[0] ?? '');
    context.save();
    context.translate((x - shift) * totalSize, (y - shift) * totalSize);
    context.strokeStyle = WHITE;
    context.lineWidth = 3;
    context.stroke(path);
    context.strokeStyle = '#1B79C8';
    context.lineWidth = 1;
    context.stroke(path);
    context.restore();
    return true;
  }

  /**
   * Fill layer type a tool edits: the gradient tool gradients, the pattern
   * tool patterns. Null for other tools.
   */
  #fillTypeOf(mode: InputMode): FillType | null {
    if (mode === InputMode.Gradient) { return 'gradient'; }
    if (mode === InputMode.Pattern) { return 'pattern'; }
    return null;
  }

  #setInputMode(mode: InputMode) {
    const changed = this.#inputMode !== mode;
    this.#inputMode = mode;
    // A fill layer's points and area are edited with its own tool.
    if (this.#fillLayer && this.#fillLayer.type !== this.#fillTypeOf(mode)) {
      this.#editFill(null);
    }
    // Another tool finishes the path being drawn.
    if (changed && this.#vectorDraft) {
      this.#finishVectorDraft();
    }
    // Vector layers are edited with the cursor and vector tools.
    if (this.#vectorLayer && mode !== InputMode.Cursor && !this.#vectorToolOf(mode)) {
      this.#editVectorLayer(null);
    }
    // Reference layers with the cursor and reference tools.
    if (this.#referenceLayer && mode !== InputMode.Cursor && mode !== InputMode.Reference) {
      this.#editReferenceLayer(null);
    }
  }

  // Gradient layers

  /**
   * A gradient layer's settings, null for other layers. Its pixels (see
   * getData()) are drawn from them.
   */
  getLayerGradient(index: number): GradientLayer | null {
    const state = this.#layers[index]?.gradient;
    if (!state) { return null; }
    return {
      shape: state.shape,
      start: [...state.start],
      end: [...state.end],
      stops: state.stops.map((stop) => ({ ...stop })),
      dither: state.dither,
      area: bitmaskToPath(state.area, { scale: 1 })[0] ?? '',
    };
  }

  /**
   * Change a gradient layer's settings and redraw its pixels. Points left
   * out follow the area until they are first moved.
   * @param index Layer index
   * @param gradient Settings to change, ex: `{ shape: 'radial' }`
   */
  setLayerGradient(index: number, gradient: Partial<GradientLayer>) {
    const state = this.#layers[index]?.gradient;
    if (!state) { return; }
    const { area, ...rest } = gradient;
    if (typeof area === 'string') {
      state.area = this.#areaFromPath(area);
    }
    Object.assign(state, normalizeGradient({ ...state, ...rest }));
    if (rest.start || rest.end) {
      state.fit = false;
    } else if (state.fit) {
      this.#fitFill(state);
    }
    this.#renderFill(index);
    this.#renderFillEdit();
  }

  /**
   * Edit a gradient layer on the canvas (with the gradient tool): drag its
   * start and end points, paint its area (Ctrl or a pen's eraser removes),
   * Shift+drag a new start to end line. Shift held while a line or point
   * is dragged locks it to horizontal, vertical, 45° or 2:1 (26.57°). Also
   * makes it the active layer.
   * null stops editing, a pattern too.
   */
  editGradient(index: number | null) {
    const layer = index === null ? null : this.#layers[index] ?? null;
    if (layer && !layer.gradient) { return; }
    this.#editFill(layer);
  }

  /**
   * Index of the gradient layer being edited, null when none is.
   */
  getGradientEditing() {
    return this.#fillEditing('gradient');
  }

  // Pattern layers

  /**
   * A pattern layer's settings, null for other layers. Its pixels (see
   * getData()) are drawn from them.
   */
  getLayerPattern(index: number): PatternLayer | null {
    const state = this.#layers[index]?.pattern;
    if (!state) { return null; }
    return {
      tile: state.tile.map((row) => [...row]),
      offset: [...state.offset],
      source: state.source,
      area: bitmaskToPath(state.area, { scale: 1 })[0] ?? '',
    };
  }

  /**
   * Change a pattern layer's settings and redraw its pixels, ex: a new
   * `tile` when what it was made from changed. The offset follows the area
   * until it is first moved; `offset: null` makes it follow again.
   * @param index Layer index
   * @param pattern Settings to change, ex: `{ tile: [[1, 0], [0, 1]] }`
   */
  setLayerPattern(index: number, pattern: Partial<Omit<PatternLayer, 'offset'>> & { offset?: PatternPoint | null }) {
    const state = this.#layers[index]?.pattern;
    if (!state) { return; }
    const { area, offset, tile, source } = pattern;
    if (typeof area === 'string') {
      state.area = this.#areaFromPath(area);
    }
    Object.assign(state, normalizePattern({
      tile: tile ?? state.tile,
      offset: offset ?? state.offset,
      source: source ?? state.source,
    }));
    if (offset) {
      state.fit = false;
    } else if (offset === null || state.fit) {
      state.fit = true;
      this.#fitFill(state);
    }
    this.#renderFill(index);
    this.#renderFillEdit();
  }

  /**
   * Edit a pattern layer on the canvas (with the pattern tool): drag its
   * origin, where a tile's top left corner sits, paint its area (Ctrl or a
   * pen's eraser removes), Shift+click or drag to move the origin there.
   * Also makes it the active layer.
   * null stops editing, a gradient too.
   */
  editPattern(index: number | null) {
    const layer = index === null ? null : this.#layers[index] ?? null;
    if (layer && !layer.pattern) { return; }
    this.#editFill(layer);
  }

  /**
   * Index of the pattern layer being edited, null when none is.
   */
  getPatternEditing() {
    return this.#fillEditing('pattern');
  }

  // Fill layers: gradients and patterns

  /**
   * Size of the brush painting a gradient's or pattern's area, 1 (one
   * cell) to 64 cells across.
   */
  setFillBrush(size: number) {
    this.#fillBrush = Math.max(1, Math.min(64, Math.round(size) || 1));
    this.#redrawHover();
  }

  getFillBrush() {
    return this.#fillBrush;
  }

  /**
   * Shape of the brush painting a gradient's or pattern's area: 'square'
   * (default) or 'circle'.
   */
  setFillBrushShape(shape: BrushShape) {
    this.#fillBrushShape = shape === 'circle' ? 'circle' : 'square';
    this.#redrawHover();
  }

  // The brush changed: its outline where the pointer is, drawn again, not
  // left as it was until the pointer moves.
  #redrawHover() {
    const cell = this.#hoverCell;
    if (cell && !this.#isPressed) {
      this.#drawHover(cell.x, cell.y);
    }
  }

  getFillBrushShape(): BrushShape {
    return this.#fillBrushShape;
  }

  /**
   * Turn a gradient, pattern or vector layer into a pixel layer keeping its
   * pixels, ex: for an animation's keyframes.
   */
  rasterizeLayer(index: number) {
    const layer = this.#layers[index];
    if (!layer || (!this.#fillState(layer) && !layer.vector && !layer.reference)) { return; }
    if (this.#referenceLayer === layer) {
      this.#editReferenceLayer(null);
    }
    if (this.#fillLayer === layer) {
      this.#editFill(null);
    }
    if (this.#vectorLayer === layer) {
      this.#editVectorLayer(null);
    }
    if (this.#vectorDraft?.target === layer) {
      this.#vectorDraft = null;
      this.#clearShapePreview();
    }
    layer.type = 'pixel';
    delete layer.gradient;
    delete layer.pattern;
    delete layer.vector;
    delete layer.reference;
  }

  #fillState(layer: Layer | null | undefined): FillState | undefined {
    return layer?.gradient ?? layer?.pattern;
  }

  #fillEditing(type: FillType) {
    const layer = this.#fillLayer;
    const index = layer?.type === type ? this.#layers.indexOf(layer) : -1;
    return index === -1 ? null : index;
  }

  /**
   * Edit a fill layer's points and area on the canvas, see editGradient()
   * and editPattern(). null stops editing.
   */
  #editFill(layer: Layer | null) {
    if (this.#fillDrag) {
      this.#finishFillDrag(true);
    }
    this.#fillLayer = layer;
    const index = layer ? this.#layers.indexOf(layer) : -1;
    if (index !== -1) {
      this.#layer = [index];
    }
    // Drawn again by the next pointer move, for this layer.
    this.#clearHover();
    this.#renderFillEdit();
  }

  #areaFromPath(path: string) {
    return path ? maskToBitmap(path, this.width, this.height) : fillGrid(this.width, this.height);
  }

  #toGradientState(value?: Partial<GradientLayer>): GradientState {
    const area = this.#areaFromPath(typeof value?.area === 'string' ? value.area : '');
    const state: GradientState = { ...normalizeGradient(value ?? {}), area, fit: !value?.start && !value?.end };
    if (state.fit) {
      this.#fitFill(state);
    }
    return state;
  }

  #toPatternState(value?: Partial<PatternLayer>): PatternState {
    const area = this.#areaFromPath(typeof value?.area === 'string' ? value.area : '');
    const state: PatternState = { ...normalizePattern(value ?? {}), area, fit: !value?.offset };
    if (state.fit) {
      this.#fitFill(state);
    }
    return state;
  }

  /**
   * Points that follow the area: a gradient's start and end across it, a
   * pattern's origin at its top left.
   */
  #fitFill(state: FillState) {
    if (isPatternState(state)) {
      const offset = fitPatternOffset(state.area);
      if (offset) {
        state.offset = offset;
      }
      return;
    }
    const points = fitGradientPoints(state.shape, state.area);
    if (points) {
      state.start = points.start;
      state.end = points.end;
    }
  }

  /**
   * Color index of every cell as a fill layer draws it.
   */
  #fillGrid(state: FillState) {
    return isPatternState(state)
      ? renderPattern(state, state.area, this.width, this.height)
      : renderGradient(state, state.area, this.width, this.height);
  }

  /**
   * A fill layer's points by name: a gradient's `start` and `end`, a
   * pattern's `offset`. The state's own arrays.
   */
  #fillPoints(state: FillState): Record<string, GradientPoint> {
    return isPatternState(state) ? { offset: state.offset } : { start: state.start, end: state.end };
  }

  /**
   * Draw a fill layer's pixels from its settings, only cells that change.
   */
  #renderFill(index: number) {
    const state = this.#fillState(this.#layers[index]);
    const data = this.#data[index];
    if (!state || !data) { return; }
    const grid = this.#fillGrid(state);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (data[y][x] !== grid[y][x]) {
          this.#setPixel(x, y, grid[y][x], [index]);
        }
      }
    }
  }

  /**
   * Show the fill layer being edited: its area outlined, and a gradient's
   * points and the line between them, or a pattern's origin and the tile
   * there.
   */
  #renderFillEdit() {
    const layer = this.#fillLayer;
    const state = layer && this.#layers.includes(layer) ? this.#fillState(layer) : undefined;
    const pattern = state && isPatternState(state) ? state : null;
    const gradient = state && !isPatternState(state) ? state : null;
    this.$fill.classList.toggle('hide', !state);
    this.$fillArea.classList.toggle('hide', !state);
    for (const element of [this.$gradientStart, this.$gradientEnd, this.$gradientLine, this.$gradientLineOutline]) {
      element.classList.toggle('hide', !gradient);
    }
    this.$patternOrigin.classList.toggle('hide', !pattern);
    this.$patternTile.classList.toggle('hide', !pattern?.tile.length);
    this.$wrapper.classList.toggle('fill-editing', !!state);
    if (!state) { return; }
    const totalSize = this.size + this.gridSize;
    // Points sit on grid line crossings, the middle of the grid lines.
    const line = (value: number) => `${value * totalSize - this.gridSize / 2}`;
    const place = (handle: HTMLDivElement, [x, y]: GradientPoint) => {
      handle.style.left = gridLineToCss(x);
      handle.style.top = gridLineToCss(y);
    };
    this.$fillArea.setAttribute('d', this.#selectionPathData(state.area));
    if (pattern) {
      const [x, y] = pattern.offset;
      const width = (pattern.tile[0]?.length ?? 0) * totalSize;
      const height = pattern.tile.length * totalSize;
      this.$patternTile.setAttribute('d', `M${line(x)},${line(y)}h${width}v${height}h${-width}Z`);
      place(this.$patternOrigin, pattern.offset);
      this.$patternOrigin.setAttribute('aria-label', `Pattern origin ${x}, ${y}`);
      this.$patternOrigin.title = 'Origin, where a tile starts (drag, or arrow keys)';
      return;
    }
    if (!gradient) { return; }
    for (const element of [this.$gradientLineOutline, this.$gradientLine]) {
      element.setAttribute('x1', line(gradient.start[0]));
      element.setAttribute('y1', line(gradient.start[1]));
      element.setAttribute('x2', line(gradient.end[0]));
      element.setAttribute('y2', line(gradient.end[1]));
    }
    place(this.$gradientStart, gradient.start);
    place(this.$gradientEnd, gradient.end);
    const shape = gradient.shape === 'radial' ? 'Center' : 'Start';
    this.$gradientStart.setAttribute('aria-label', `Gradient ${shape.toLowerCase()} ${gradient.start[0]}, ${gradient.start[1]}`);
    this.$gradientStart.title = `${shape} (drag, or arrow keys)`;
    this.$gradientEnd.setAttribute('aria-label', `Gradient end ${gradient.end[0]}, ${gradient.end[1]}`);
    this.$gradientEnd.title = 'End (drag, or arrow keys)';
  }

  /**
   * Show a fill layer's pixels as the preview dots, each in its color. The
   * layer's own pixels are left out meanwhile, see #fillHidden.
   */
  #previewFill(layer: Layer) {
    const state = this.#fillState(layer);
    if (!state) { return; }
    if (this.#fillHidden !== layer) {
      this.#fillHidden = layer;
      this.#drawArea(state.area);
    }
    this.#previewGrid(this.#fillGrid(state));
    this.#renderFillEdit();
  }

  /**
   * Show each cell of a grid of color indexes as a preview dot in its
   * color, the shape tools' preview. 0 and clear colors show nothing.
   */
  #previewGrid(grid: number[][]) {
    const pixels: Pixel[] = [];
    grid.forEach((row, y) => row.forEach((color, x) => {
      if (color !== 0 && (this.#colors[color]?.[3] ?? 0) > 0) {
        pixels.push({ x, y });
      }
    }));
    const area = this.#getArea(pixels);
    this.#previousShapePreview = area;
    if (!area) {
      this.#releasePreview();
    } else {
      const totalSize = this.size + this.gridSize;
      const context = this.#getPreviewContext();
      context.clearRect(0, 0, this.$preview.width, this.$preview.height);
      const center = this.size / 2;
      const outerRadius = Math.max(1, this.size * 0.3);
      const innerRadius = Math.max(0.5, outerRadius - 1);
      pixels.forEach(({ x, y }) => {
        const [r, g, b, a] = this.#colors[grid[y][x]];
        context.fillStyle = WHITE;
        context.beginPath();
        context.arc(x * totalSize + center, y * totalSize + center, outerRadius, 0, 2 * Math.PI);
        context.fill();
        context.fillStyle = `rgba(${r}, ${g}, ${b}, ${a})`;
        context.beginPath();
        context.arc(x * totalSize + center, y * totalSize + center, innerRadius, 0, 2 * Math.PI);
        context.fill();
      });
    }
  }

  /**
   * Show the cells set in `area` again, ex: after the layer showing there
   * was hidden or shown.
   */
  #drawArea(area: number[][]) {
    area.forEach((row, y) => row.forEach((value, x) => {
      if (value && y < this.height && x < this.width) {
        this.#drawCell(x, y);
      }
    }));
  }

  /**
   * Add (or with `erase` remove) the brush around each cell to the area
   * of the fill layer being edited.
   */
  #paintFillArea(cells: Cell[], erase: boolean) {
    const layer = this.#fillLayer;
    const state = this.#fillState(layer);
    if (!layer || !state) { return; }
    const brush = brushCells(this.#fillBrush, this.#fillBrushShape);
    const value = erase ? 0 : 1;
    let changed = false;
    cells.forEach(({ x, y }) => {
      brush.forEach(([dx, dy]) => {
        const cellX = x + dx;
        const cellY = y + dy;
        if (cellX < 0 || cellY < 0 || cellX >= this.width || cellY >= this.height) { return; }
        if (state.area[cellY][cellX] !== value) {
          state.area[cellY][cellX] = value;
          changed = true;
        }
      });
    });
    if (!changed) { return; }
    if (state.fit) {
      this.#fitFill(state);
    }
    this.#renderFill(this.#layers.indexOf(layer));
    this.#renderFillEdit();
  }

  #handleFillDown(event: PointerEvent) {
    const type = this.#fillTypeOf(this.#inputMode);
    if (!type) { return; }
    const [x, y] = this.#getCell(event, false);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) { return; }
    let fromSelection = false;
    if (!this.#fillLayer) {
      const selection = this.hasSelection() ? cloneGrid(this.#selection) : null;
      // The host adds the layer (and calls editGradient() or
      // editPattern()), or cancels.
      const start = new CustomEvent(`${type}start`, {
        cancelable: true,
        detail: { x, y, selection: selection !== null },
      });
      this.dispatchEvent(start);
      if (!start.defaultPrevented) {
        if (type === 'gradient') {
          this.addLayer({ name: 'Gradient', type, gradient: { stops: [{ offset: 0, color: this.#color }, { offset: 1, color: 0 }] } });
        } else {
          this.addLayer({ name: 'Pattern', type });
        }
        this.#editFill(this.#layers[this.#layers.length - 1]);
      }
      // Set by the handler above, which TypeScript can't see.
      const created = this.#fillLayer as Layer | null;
      const state = this.#fillState(created);
      if (!created || !state) { return; }
      // A selection is the new layer's area.
      if (selection && !areaBounds(state.area)) {
        state.area = selection;
        state.fit = true;
        this.#fitFill(state);
        this.#renderFill(this.#layers.indexOf(created));
        this.clearSelection();
        this.#renderFillEdit();
        fromSelection = true;
      }
    }
    const layer = this.#fillLayer!;
    const state = this.#fillState(layer);
    if (!state || layer.type !== type || layer.locked || layer.visible === false) { return; }
    event.preventDefault();
    this.#clearHover();
    if (fromSelection || event.shiftKey) {
      // A gradient's new line, or a pattern's origin, starts on the grid
      // line crossing nearest the press.
      const point = this.#fillPointAt(event, [0, 0]);
      if (isPatternState(state)) {
        this.#startFillDrag(event, 'offset', { x: point[0], y: point[1] });
        // A click moves the origin too.
        this.#fillDrag!.moved = point[0] !== state.offset[0] || point[1] !== state.offset[1];
        state.offset = point;
        state.fit = false;
      } else {
        this.#startFillDrag(event, 'line', { x: point[0], y: point[1] });
        state.start = point;
        state.end = [...point];
      }
      this.#previewFill(layer);
      return;
    }
    this.#startFillDrag(event, 'area', { x, y });
    this.#paintFillArea([{ x, y }], this.#fillDrag!.erase);
  }

  #handleFillHandleDown(event: PointerEvent, kind: 'start' | 'end' | 'offset') {
    const layer = this.#fillLayer;
    const state = this.#fillState(layer);
    const point = state ? this.#fillPoints(state)[kind] : undefined;
    if (!state || !point || layer!.locked || event.button !== 0) { return; }
    // preventDefault keeps text from selecting, but also keeps the point
    // from taking focus, so focus it: arrow keys then move it.
    event.preventDefault();
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    this.#clearHover();
    const [x, y] = point;
    const rect = this.$canvas.getBoundingClientRect();
    const totalSize = this.size + this.gridSize;
    const grab: [number, number] = [
      event.clientX - (rect.left + x * totalSize - this.gridSize / 2),
      event.clientY - (rect.top + y * totalSize - this.gridSize / 2),
    ];
    this.#startFillDrag(event, kind, { x, y }, grab);
  }

  #startFillDrag(event: PointerEvent, kind: FillDrag['kind'], cell: Cell, grab: [number, number] = [0, 0]) {
    const state = this.#fillState(this.#fillLayer)!;
    const points = Object.fromEntries(Object.entries(this.#fillPoints(state))
      .map(([name, point]) => [name, [point[0], point[1]] as GradientPoint]));
    this.#fillDrag = {
      kind,
      pointerId: event.pointerId,
      erase: event.ctrlKey || event.metaKey || (event.buttons & 32) !== 0,
      cell,
      grab,
      moved: false,
      before: {
        area: cloneGrid(state.area),
        points,
        fit: state.fit,
      },
    };
    document.addEventListener('pointermove', this.#handleFillMove);
    document.addEventListener('pointerup', this.#handleFillUp);
    document.addEventListener('pointercancel', this.#handleFillCancel);
  }

  /**
   * The grid line crossing nearest a pointer, less the offset it was
   * grabbed at. Crossings run 0..width and 0..height.
   */
  #fillPointAt(event: PointerEvent, grab: [number, number], clamp = true): GradientPoint {
    const rect = this.$canvas.getBoundingClientRect();
    const totalSize = this.size + this.gridSize;
    const point: GradientPoint = [
      Math.round((event.clientX - grab[0] - rect.left + this.gridSize / 2) / totalSize),
      Math.round((event.clientY - grab[1] - rect.top + this.gridSize / 2) / totalSize),
    ];
    return clamp ? this.#clampFillPoint(point) : point;
  }

  #clampFillPoint([x, y]: GradientPoint): GradientPoint {
    return [Math.max(0, Math.min(this.width, x)), Math.max(0, Math.min(this.height, y))];
  }

  #handleFillMove = (event: PointerEvent) => {
    const drag = this.#fillDrag;
    const layer = this.#fillLayer;
    const state = this.#fillState(layer);
    if (!drag || !layer || !state || event.pointerId !== drag.pointerId) { return; }
    // Released without a pointerup reaching us (ex: outside the window).
    if (event.buttons === 0) {
      this.#finishFillDrag(false);
      return;
    }
    let x: number;
    let y: number;
    if (drag.kind === 'area') {
      const rect = this.$canvas.getBoundingClientRect();
      const totalSize = this.size + this.gridSize;
      x = Math.floor((event.clientX - rect.left) / totalSize);
      y = Math.floor((event.clientY - rect.top) / totalSize);
    } else if (isPatternState(state)) {
      [x, y] = this.#fillPointAt(event, drag.grab);
    } else {
      // Shift locks the line to horizontal, 2:1, 45°, 1:2 or vertical, the
      // angles pixel art draws cleanly.
      const anchor = drag.kind === 'start' ? state.end : state.start;
      const point = this.#fillPointAt(event, drag.grab, false);
      [x, y] = event.shiftKey
        ? snapAngle(anchor, point, this.width, this.height)
        : this.#clampFillPoint(point);
    }
    if (x === drag.cell.x && y === drag.cell.y) { return; }
    const from = drag.cell;
    drag.cell = { x, y };
    drag.moved = true;
    if (drag.kind === 'area') {
      this.#paintFillArea(strokeCells(from.x, from.y, x, y), drag.erase);
      return;
    }
    if (isPatternState(state)) {
      state.offset = [x, y];
    } else if (drag.kind === 'start') {
      state.start = [x, y];
    } else {
      state.end = [x, y];
    }
    state.fit = false;
    this.#previewFill(layer);
  };

  #handleFillUp = (event: PointerEvent) => {
    if (event.pointerId !== this.#fillDrag?.pointerId) { return; }
    this.#finishFillDrag(false);
  };

  #handleFillCancel = (event: PointerEvent) => {
    if (event.pointerId !== this.#fillDrag?.pointerId) { return; }
    this.#finishFillDrag(true);
  };

  /**
   * End a fill drag: draw the layer, or with `cancel` put back what the
   * drag changed. A line or point that never moved changes nothing.
   */
  #finishFillDrag(cancel: boolean) {
    const drag = this.#fillDrag;
    if (!drag) { return; }
    this.#fillDrag = null;
    document.removeEventListener('pointermove', this.#handleFillMove);
    document.removeEventListener('pointerup', this.#handleFillUp);
    document.removeEventListener('pointercancel', this.#handleFillCancel);
    const layer = this.#fillLayer;
    const state = this.#fillState(layer);
    const hidden = this.#fillHidden;
    this.#fillHidden = null;
    this.#clearShapePreview();
    if (!layer || !state) { return; }
    const index = this.#layers.indexOf(layer);
    const unchanged = drag.kind !== 'area' && !drag.moved;
    if (cancel || unchanged) {
      if (cancel) {
        state.area = drag.before.area;
      }
      Object.assign(state, drag.before.points);
      state.fit = drag.before.fit;
    }
    this.#renderFill(index);
    if (hidden) {
      this.#drawArea(state.area);
    }
    this.#renderFillEdit();
    if (!cancel && !unchanged) {
      this.#dispatchFillChange(index);
    }
  }

  /**
   * Arrow keys move a focused point a cell, Shift ten.
   */
  #handleFillHandleKey(event: KeyboardEvent, kind: 'start' | 'end' | 'offset') {
    const layer = this.#fillLayer;
    const state = this.#fillState(layer);
    const current = state ? this.#fillPoints(state)[kind] : undefined;
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const step = steps[event.key];
    if (!state || !current || !step || layer!.locked) { return; }
    event.preventDefault();
    event.stopPropagation();
    const distance = event.shiftKey ? 10 : 1;
    const [x, y] = current;
    const point = this.#clampFillPoint([x + step[0] * distance, y + step[1] * distance]);
    if (point[0] === x && point[1] === y) { return; }
    Object.assign(state, { [kind]: point });
    state.fit = false;
    const index = this.#layers.indexOf(layer!);
    this.#renderFill(index);
    this.#renderFillEdit();
    this.#dispatchFillChange(index);
  }

  /**
   * Report a change made on the canvas: `gradientchange` or
   * `patternchange`.
   */
  #dispatchFillChange(index: number) {
    if (this.#layers[index]?.pattern) {
      this.dispatchEvent(new CustomEvent('patternchange', {
        detail: { index, pattern: this.getLayerPattern(index) },
      }));
      return;
    }
    this.dispatchEvent(new CustomEvent('gradientchange', {
      detail: { index, gradient: this.getLayerGradient(index) },
    }));
  }

  // Vector layers

  /**
   * A vector layer's settings, null for other layers. Its pixels (see
   * getData()) are drawn from them, see renderVector().
   */
  getLayerVector(index: number): Vector | null {
    const vector = this.#layers[index]?.vector;
    return vector ? cloneVector(vector) : null;
  }

  /**
   * Change a vector layer's settings and redraw its pixels, ex:
   * `{ fill: 3 }`. Points are snapped: anchors to pixels, handles to
   * quarter pixels.
   * @param index Layer index
   * @param vector Settings to change
   */
  setLayerVector(index: number, vector: Partial<Vector>) {
    const layer = this.#layers[index];
    if (!layer?.vector) { return; }
    layer.vector = normalizeVector({ ...layer.vector, ...vector });
    const shape = layer.vector.shape;
    if (this.#vectorLayer === layer) {
      this.#vectorNodes = shape.type === 'path' ? this.#vectorNodes.filter((node) => node < shape.nodes.length) : [];
    }
    this.#renderVector(index);
    this.#renderVectorEdit();
  }

  /**
   * Edit a vector layer on the canvas: drag its anchors, curve handles or
   * corners, drag inside it to move it (with the cursor tool), arrow keys
   * nudge it or the picked anchors. Shift or Ctrl (Cmd) + click picks more
   * anchors, or unpicks one; dragging past a path (not on another shape)
   * picks its anchors in a box. Also makes it the active layer. null stops
   * editing.
   */
  editVector(index: number | null) {
    const layer = index === null ? null : this.#layers[index] ?? null;
    if (layer && !layer.vector) { return; }
    this.#editVectorLayer(layer);
  }

  /**
   * Index of the vector layer being edited, null when none is.
   */
  getVectorEditing() {
    const index = this.#vectorLayer ? this.#layers.indexOf(this.#vectorLayer) : -1;
    return index === -1 ? null : index;
  }

  /**
   * Anchor last picked in the edited path, null for none, see
   * getVectorNodes().
   */
  getVectorNode() {
    return this.#vectorNodes[this.#vectorNodes.length - 1] ?? null;
  }

  /**
   * Anchors picked in the edited path (dragging one, arrow keys and Delete
   * act on them all), the last picked last.
   */
  getVectorNodes() {
    return [...this.#vectorNodes];
  }

  /**
   * Pick anchors of the edited path, ex: all of them. Others are left out.
   */
  setVectorNodes(indexes: number[]) {
    const shape = this.#vectorLayer?.vector?.shape;
    const count = shape?.type === 'path' ? shape.nodes.length : 0;
    this.#vectorNodes = [...new Set(indexes)].filter((index) => Number.isInteger(index) && index >= 0 && index < count);
    this.#renderVectorEdit();
  }

  /**
   * Corner radius, in whole pixels, of the rectangles the rectangle tool
   * draws from now on; 0 for square corners.
   */
  setVectorRadius(radius: number) {
    this.#vectorOptions.radius = Number.isFinite(radius) ? Math.max(0, Math.min(MAX_VECTOR_RADIUS, Math.round(radius))) : 0;
  }

  getVectorRadius() {
    return this.#vectorOptions.radius;
  }

  /**
   * What the shape tools draw from now on, ex: `{ points: 6 }`: a
   * rectangle's corner `radius`, a polygon's `sides`, a star's `points`
   * and `inner` radius (percent of its points'), a gear's `teeth`, their
   * `depth` and its `hole` (percent of its radius). Others are kept.
   */
  setVectorOptions(options: Partial<VectorShapeOptions>) {
    this.#vectorOptions = normalizeShapeOptions({ ...this.#vectorOptions, ...options });
  }

  getVectorOptions(): VectorShapeOptions {
    return { ...this.#vectorOptions };
  }

  /**
   * Finish the path being drawn with the pen, as Enter does. Open unless
   * it was closed on its first anchor.
   */
  finishVectorPath() {
    this.#finishVectorDraft();
  }

  #vectorToolOf(mode: InputMode): VectorTool | null {
    switch (mode) {
      case InputMode.VectorPen: return 'pen';
      case InputMode.VectorLine: return 'line';
      case InputMode.VectorRectangle: return 'rectangle';
      case InputMode.VectorEllipse: return 'ellipse';
      case InputMode.VectorPolygon: return 'polygon';
      case InputMode.VectorStar: return 'star';
      case InputMode.VectorGear: return 'gear';
      default: return null;
    }
  }

  #editVectorLayer(layer: Layer | null) {
    if (this.#vectorDrag) {
      this.#finishVectorDrag(true);
    }
    if (layer !== this.#vectorLayer) {
      this.#vectorNodes = [];
    }
    this.#vectorLayer = layer;
    const index = layer ? this.#layers.indexOf(layer) : -1;
    if (index !== -1) {
      this.#layer = [index];
    }
    this.#renderVectorEdit();
  }

  /**
   * Whether the edited vector layer can change: visible and unlocked.
   */
  #canEditVector() {
    const layer = this.#vectorLayer;
    return !!layer?.vector && this.#layers.includes(layer) && !layer.locked && layer.visible !== false;
  }

  /**
   * Draw a vector layer's pixels from its settings, only cells that change.
   */
  #renderVector(index: number) {
    const vector = this.#layers[index]?.vector;
    const data = this.#data[index];
    if (!vector || !data) { return; }
    const grid = renderVector(vector, this.width, this.height);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (data[y][x] !== grid[y][x]) {
          this.#setPixel(x, y, grid[y][x], [index]);
        }
      }
    }
  }

  /**
   * A pointer's position in pixels, whole numbers on pixel centers, less
   * how far `vector`'s outline is drawn from its points (see
   * vectorNudge()), by default the vector the pointer acts on.
   */
  #vectorPointAt(event: PointerEvent, vector: Vector | null = this.#pointerVector()): VectorPoint {
    const rect = this.$canvas.getBoundingClientRect();
    const totalSize = this.size + this.gridSize;
    const nudge = vector ? vectorNudge(vector) : 0;
    return [
      (event.clientX - rect.left - this.size / 2) / totalSize - nudge,
      (event.clientY - rect.top - this.size / 2) / totalSize - nudge,
    ];
  }

  /**
   * The vector the pointer acts on: the one the pen draws on from, none
   * for a new shape being drawn, else the edited one.
   */
  #pointerVector(): Vector | null {
    const draft = this.#vectorDraft;
    if (draft) { return draft.target?.vector ?? null; }
    return this.#vectorLayer?.vector ?? null;
  }

  /**
   * Where dragged points may go: vectorArea() grown by `margin`, and to
   * take in `kept`, points already past it (ex: the canvas was made
   * smaller), so dragging one moves it back in but never jumps it.
   */
  #pointArea(margin: number, kept: (VectorPoint | null | undefined)[] = []) {
    const area = vectorArea(this.width, this.height);
    let minX = area.minX - margin;
    let minY = area.minY - margin;
    let maxX = area.maxX + margin;
    let maxY = area.maxY + margin;
    kept.forEach((point) => {
      if (!point) { return; }
      minX = Math.min(minX, point[0]);
      maxX = Math.max(maxX, point[0]);
      minY = Math.min(minY, point[1]);
      maxY = Math.max(maxY, point[1]);
    });
    return { minX, minY, maxX, maxY };
  }

  /**
   * Nearest pixel, within reach of the canvas (see vectorArea()), for
   * anchors and corners. Points past the edge are kept, only the part on
   * the canvas is drawn. `kept`: see #pointArea().
   */
  #clampAnchor([x, y]: VectorPoint, kept: (VectorPoint | null | undefined)[] = []): VectorPoint {
    const area = this.#pointArea(0, kept);
    return [
      Math.max(area.minX, Math.min(area.maxX, snapAnchor(x))),
      Math.max(area.minY, Math.min(area.maxY, snapAnchor(y))),
    ];
  }

  /**
   * Nearest quarter pixel, at most half a pixel past the anchors' reach,
   * for curve handles. `kept`: see #pointArea().
   */
  #clampHandle([x, y]: VectorPoint, kept: (VectorPoint | null | undefined)[] = []): VectorPoint {
    const area = this.#pointArea(0.5, kept);
    return [
      Math.max(area.minX, Math.min(area.maxX, snapHandle(x))),
      Math.max(area.minY, Math.min(area.maxY, snapHandle(y))),
    ];
  }

  /**
   * Whether a point is on the edited vector layer: inside its bounds, or
   * a little past them.
   */
  #isOnVector(point: VectorPoint, layer = this.#vectorLayer) {
    const bounds = layer?.vector ? vectorBounds(layer.vector) : null;
    if (!bounds) { return false; }
    const slack = Math.max(0.5, 4 / (this.size + this.gridSize));
    return point[0] >= bounds.minX - slack && point[0] <= bounds.maxX + slack
      && point[1] >= bounds.minY - slack && point[1] <= bounds.maxY + slack;
  }

  /**
   * A press on the canvas for the vector tools, and for the cursor tool
   * on a vector layer. True when handled.
   */
  #handleVectorDown(event: PointerEvent) {
    const tool = this.#vectorToolOf(this.#inputMode);
    const point = this.#vectorPointAt(event);
    if (tool === 'pen') {
      this.#handlePenDown(event, point);
      return true;
    }
    if (tool) {
      event.preventDefault();
      this.$wrapper.focus({ preventScroll: true });
      // A new shape, its points where they are drawn.
      const anchor = this.#clampAnchor(this.#vectorPointAt(event, null));
      this.#vectorDraft = {
        tool,
        target: null,
        shape: tool === 'line'
          ? { type: 'path', nodes: [{ point: anchor }, { point: [...anchor] }], closed: false }
          : toolShape(tool, anchor, anchor, this.#vectorOptions),
      };
      this.#startVectorDrag(event, 'draw', point, -1, this.#vectorDraft.shape);
      this.#previewVectorDraft();
      return true;
    }
    if (this.#inputMode !== InputMode.Cursor) { return false; }
    // Pressed on a vector layer that isn't edited: pick it (the host then
    // edits it), and the same press can drag it.
    let picked = false;
    if (!this.#isOnVector(point)) {
      const [x, y] = this.#getCell(event);
      const index = this.getLayerAt(x, y);
      const layer = index === null ? null : this.#layers[index];
      // Past the edited path, not on another shape: dragging picks its
      // anchors in a box (Shift or Ctrl add to them), a click acts as it
      // would without it.
      if (!layer?.vector && this.#vectorLayer?.vector?.shape.type === 'path' && this.#canEditVector()) {
        const additive = event.shiftKey || event.ctrlKey || event.metaKey;
        this.#startMarquee(event, point, additive ? null : { color: this.getColorAt(x, y), index });
        return true;
      }
      if (!layer?.vector || layer === this.#vectorLayer) { return false; }
      this.dispatchEvent(new CustomEvent('selectlayer', {
        detail: { color: this.getColorAt(x, y), index },
      }));
      if (this.#vectorLayer !== layer) { return true; }
      picked = true;
    }
    if (!this.#canEditVector()) { return !!this.#vectorLayer && this.#isOnVector(point); }
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    // A path being edited is dragged by its outline: elsewhere in its box a
    // drag picks its anchors in a box, as past it. A click there drops the
    // anchors picked, or picks a layer drawn there below it. The press
    // that picks a path can drag it from anywhere on it.
    if (!picked && !this.#isNearOutline(point)) {
      const [x, y] = this.#getCell(event);
      const index = this.getLayerAt(x, y);
      const below = index !== null && this.#layers[index] !== this.#vectorLayer;
      if (!additive) { this.#vectorNodes = []; }
      this.#startMarquee(event, point, !additive && below ? { color: this.getColorAt(x, y), index } : null);
      this.#renderVectorEdit();
      return true;
    }
    event.preventDefault();
    this.$wrapper.focus({ preventScroll: true });
    // Shift or Ctrl keep the anchors picked, as they add to it on anchors.
    if (!additive) {
      this.#vectorNodes = [];
    }
    this.#startVectorDrag(event, 'move', point, -1, this.#vectorLayer!.vector!.shape);
    this.#renderVectorEdit();
    return true;
  }

  /**
   * Start picking the edited path's anchors in a box from `point`, adding
   * to those picked with Shift or Ctrl. `click` is the `selectlayer` a
   * click (no drag) makes, if any.
   */
  #startMarquee(event: PointerEvent, point: VectorPoint, click: { color: number; index: number | null } | null) {
    event.preventDefault();
    this.$wrapper.focus({ preventScroll: true });
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    this.#startVectorDrag(event, 'marquee', point, -1, this.#vectorLayer!.vector!.shape);
    const drag = this.#vectorDrag!;
    drag.nodes = additive ? [...this.#vectorNodes] : [];
    drag.to = point;
    drag.startClient = [event.clientX, event.clientY];
    drag.click = click;
  }

  /**
   * Whether a point is close enough to the edited vector's outline to drag
   * it by: on its stroke, or a few screen pixels from its path. Always for
   * rectangles and ellipses, which have no anchors to pick in a box.
   */
  #isNearOutline(point: VectorPoint) {
    const vector = this.#vectorLayer?.vector;
    if (!vector) { return false; }
    const { shape } = vector;
    if (shape.type !== 'path') { return true; }
    const weight = vector.stroke ? vector.weight ?? 1 : 1;
    const stroke = vectorAlign(vector) === 'center' ? weight / 2 : weight - 0.5;
    const reach = Math.max(1, 6 / (this.size + this.gridSize), stroke + 0.5);
    if (shape.nodes.length === 1) {
      const [x, y] = shape.nodes[0].point;
      return Math.hypot(point[0] - x, point[1] - y) <= reach;
    }
    const nearest = nearestOnPath(shape, point);
    return !!nearest && nearest.distance <= reach;
  }

  /**
   * The pen: each click adds an anchor, dragging pulls out its curve
   * handles (Alt moves only the one ahead). Clicking the first anchor
   * closes the path, Enter or Escape leaves it open. Without a path being
   * drawn, clicking the edited path's outline adds an anchor there.
   */
  #handlePenDown(event: PointerEvent, point: VectorPoint) {
    event.preventDefault();
    this.$wrapper.focus({ preventScroll: true });
    const draft = this.#vectorDraft;
    if (draft?.tool === 'pen' && draft.shape.type === 'path') {
      const { nodes } = draft.shape;
      const last = nodes[nodes.length - 1];
      let anchor = this.#clampAnchor(point);
      if (event.shiftKey && last) {
        anchor = this.#clampAnchor(snapVectorAngle(last.point, point));
      }
      if (nodes.length >= 2 && anchor[0] === nodes[0].point[0] && anchor[1] === nodes[0].point[1]) {
        draft.shape.closed = true;
        this.#startVectorDrag(event, 'penClose', point, 0, draft.shape);
        this.#previewVectorDraft();
        return;
      }
      if (!last || anchor[0] !== last.point[0] || anchor[1] !== last.point[1]) {
        nodes.push({ point: anchor });
      }
      this.#startVectorDrag(event, 'penNode', point, nodes.length - 1, draft.shape);
      this.#previewVectorDraft();
      return;
    }
    const layer = this.#vectorLayer;
    const shape = layer?.vector?.shape;
    if (shape?.type === 'path' && shape.nodes.length >= 2 && this.#canEditVector()) {
      const nearest = nearestOnPath(shape, point);
      const reach = Math.max(0.5, 6 / (this.size + this.gridSize));
      if (nearest && nearest.distance <= reach && nearest.t > 0 && nearest.t < 1) {
        const inserted = insertNode(shape, nearest.segment, nearest.t);
        if (inserted.index !== -1) {
          layer!.vector!.shape = inserted.shape;
          this.#vectorNodes = [inserted.index];
          const index = this.#layers.indexOf(layer!);
          this.#renderVector(index);
          this.#renderVectorEdit();
          this.#dispatchVectorChange(index);
        }
        return;
      }
    }
    const anchor = this.#clampAnchor(this.#vectorPointAt(event, null));
    this.#vectorDraft = {
      tool: 'pen',
      target: null,
      shape: { type: 'path', nodes: [{ point: anchor }], closed: false },
    };
    this.#startVectorDrag(event, 'penNode', point, 0, this.#vectorDraft.shape);
    this.#previewVectorDraft();
  }

  /**
   * A press on the edited vector's anchors, curve handles or corners.
   */
  #handleVectorHandleDown = (event: PointerEvent) => {
    const target = (event.target as Element).closest?.('[data-kind]') as SVGElement | null;
    const layer = this.#vectorLayer;
    const shape = layer?.vector?.shape;
    if (!target || !shape || event.button !== 0) { return; }
    event.preventDefault();
    event.stopPropagation();
    this.$wrapper.focus({ preventScroll: true });
    if (!this.#canEditVector()) { return; }
    const kind = target.dataset.kind as 'anchor' | 'in' | 'out' | 'box' | 'origin';
    const index = Number(target.dataset.index);
    const point = this.#vectorPointAt(event);
    if (kind === 'anchor' && shape.type === 'path') {
      // The pen on an open path's end: draw on from it.
      const end = index === 0 || index === shape.nodes.length - 1;
      if (this.#inputMode === InputMode.VectorPen && !this.#vectorDraft && !shape.closed && end && !event.altKey) {
        this.#vectorDraft = {
          tool: 'pen',
          target: layer,
          shape: index === 0 ? reversePath(shape) : cloneShape(shape),
        };
        this.#vectorNodes = [];
        this.#previewVectorDraft();
        return;
      }
      // Alt+click: a corner becomes smooth, a smooth anchor a corner.
      if (event.altKey) {
        layer!.vector!.shape = toggleSmooth(shape, index);
        this.#vectorNodes = [index];
        const layerIndex = this.#layers.indexOf(layer!);
        this.#renderVector(layerIndex);
        this.#renderVectorEdit();
        this.#dispatchVectorChange(layerIndex);
        return;
      }
      const picked = this.#vectorNodes;
      if (event.shiftKey || event.ctrlKey || event.metaKey) {
        // Shift or Ctrl (Cmd): picked too, or unpicked (then not dragged).
        if (picked.includes(index)) {
          this.#vectorNodes = picked.filter((node) => node !== index);
          this.#renderVectorEdit();
          return;
        }
        this.#vectorNodes = [...picked, index];
      } else if (picked.includes(index)) {
        // On a picked anchor: they all move, this one last picked.
        this.#vectorNodes = [...picked.filter((node) => node !== index), index];
      } else {
        this.#vectorNodes = [index];
      }
      this.#startVectorDrag(event, kind, point, index, shape);
      // The cursor on an open path's end: a click draws on with the pen.
      const modifier = event.shiftKey || event.ctrlKey || event.metaKey;
      if (this.#inputMode === InputMode.Cursor && !shape.closed && end && !modifier) {
        this.#vectorDrag!.penEnd = true;
      }
      this.#renderVectorEdit();
      return;
    }
    this.#startVectorDrag(event, kind, point, index, shape);
    this.#renderVectorEdit();
  };

  /**
   * Draw on from the edited open path's first or last anchor with the pen:
   * the editor takes the pen tool and `inputmodechange` tells the host,
   * which should pick its pen tool too (calling inputModeVectorPen()
   * keeps the path being drawn).
   */
  #continuePath(index: number) {
    const layer = this.#vectorLayer;
    const shape = layer?.vector?.shape;
    if (!layer || !shape || shape.type !== 'path' || shape.closed) { return; }
    this.#setInputMode(InputMode.VectorPen);
    this.#vectorDraft = {
      tool: 'pen',
      target: layer,
      shape: index === 0 ? reversePath(shape) : cloneShape(shape),
      continued: { index, count: shape.nodes.length },
    };
    this.#vectorNodes = [];
    this.#previewVectorDraft();
    this.dispatchEvent(new CustomEvent('inputmodechange', { detail: { mode: 'vectorPen' } }));
  }

  /**
   * Enter or Escape: finish the path being drawn. One drawn on from an
   * end anchor clicked with the cursor, with nothing added, goes back to
   * the cursor with that anchor picked (`inputmodechange` tells the host).
   */
  #endVectorDraft() {
    const draft = this.#vectorDraft;
    const continued = draft?.continued;
    const unchanged = !!draft && !!continued && draft.shape.type === 'path' && !draft.shape.closed
      && draft.shape.nodes.length === continued.count && this.#vectorLayer === draft.target;
    if (!unchanged) {
      this.#finishVectorDraft();
      return;
    }
    this.#vectorDraft = null;
    this.#vectorHover = null;
    this.#clearShapePreview();
    this.#setInputMode(InputMode.Cursor);
    this.#vectorNodes = [continued!.index];
    this.#renderVectorEdit();
    this.dispatchEvent(new CustomEvent('inputmodechange', { detail: { mode: 'cursor' } }));
  }

  /**
   * A double-click on the edited vector's origin puts it back in the
   * middle of its box, following its points again.
   */
  #handleVectorDoubleClick = (event: MouseEvent) => {
    const target = (event.target as Element).closest?.('[data-kind="origin"]');
    const layer = this.#vectorLayer;
    const shape = layer?.vector?.shape;
    if (!target || !layer || !shape?.origin || !this.#canEditVector()) { return; }
    event.preventDefault();
    event.stopPropagation();
    layer.vector!.shape = withOrigin(shape, null);
    this.#renderVectorEdit();
    this.#dispatchVectorChange(this.#layers.indexOf(layer));
  };

  #startVectorDrag(event: PointerEvent, kind: VectorDrag['kind'], start: VectorPoint, index: number, shape: VectorShape) {
    this.#clearHover();
    this.#vectorDrag = {
      kind,
      pointerId: event.pointerId,
      start,
      index,
      nodes: kind === 'anchor' ? [...this.#vectorNodes] : [],
      before: cloneShape(shape),
      moved: false,
    };
    document.addEventListener('pointermove', this.#handleVectorMove);
    document.addEventListener('pointerup', this.#handleVectorUp);
    document.addEventListener('pointercancel', this.#handleVectorCancel);
  }

  #handleVectorMove = (event: PointerEvent) => {
    const drag = this.#vectorDrag;
    if (!drag || event.pointerId !== drag.pointerId) { return; }
    // Released without a pointerup reaching us (ex: outside the window).
    if (event.buttons === 0) {
      this.#finishVectorDrag(false);
      return;
    }
    const point = this.#vectorPointAt(event);
    if (drag.kind === 'marquee') {
      this.#dragMarquee(drag, point, event);
      return;
    }
    const shape = this.#draggedShape(drag, point, event);
    if (!shape) { return; }
    const draft = this.#vectorDraft;
    if (drag.kind === 'draw' || drag.kind === 'penNode' || drag.kind === 'penClose') {
      if (!draft) { return; }
      this.#vectorSnaps = this.#snapsOf(drag, shape);
      if (JSON.stringify(shape) === JSON.stringify(draft.shape)) { return; }
      draft.shape = shape;
      drag.moved = true;
      this.#previewVectorDraft();
      return;
    }
    const layer = this.#vectorLayer;
    if (!layer?.vector) { return; }
    this.#vectorSnaps = this.#snapsOf(drag, shape);
    if (JSON.stringify(shape) === JSON.stringify(layer.vector.shape)) { return; }
    layer.vector.shape = shape;
    drag.moved = true;
    this.#renderVector(this.#layers.indexOf(layer));
    this.#renderVectorEdit();
  };

  /**
   * Lines vector drags snap to, ex: other shapes' sides and middles, the
   * frame's middle: `{ x: [columns], y: [rows] }` in pixels, whole on a
   * pixel's center, half on a grid line. Moving a shape snaps its sides
   * and middle to them, drawing a shape, resizing it or dragging an anchor
   * snaps the pointer, when within a few screen pixels; Ctrl while
   * dragging doesn't snap. The ones lined up with are drawn. null for none.
   */
  setVectorGuides(guides: Partial<VectorGuides> | null) {
    const list = (values: unknown) => (Array.isArray(values) ? values : [])
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
      .map((value) => Math.round(value * 2) / 2);
    this.#vectorGuides = guides ? { x: [...new Set(list(guides.x))], y: [...new Set(list(guides.y))] } : null;
  }

  getVectorGuides(): VectorGuides | null {
    const guides = this.#vectorGuides;
    return guides ? { x: [...guides.x], y: [...guides.y] } : null;
  }

  // How near, in pixels, the pointer snaps: a few screen pixels.
  #snapReach() {
    return 6 / (this.size + this.gridSize);
  }

  /**
   * A move of `raw` pixels along one axis, whole: the one lining up a side
   * (`edges`) or the middle with a guide if near enough, else rounded.
   */
  #snapMove(raw: number, edges: number[], axis: 'x' | 'y', event: PointerEvent) {
    const guides = this.#vectorGuides?.[axis];
    if (!guides?.length || !edges.length || event.ctrlKey || event.metaKey) { return Math.round(raw); }
    const points = [...edges, (Math.min(...edges) + Math.max(...edges)) / 2];
    const reach = this.#snapReach();
    let best: { move: number; gap: number } | null = null;
    points.forEach((point) => guides.forEach((guide) => {
      const move = guide - point;
      const gap = Math.abs(move - raw);
      if (Number.isInteger(move) && gap <= reach && (!best || gap < best.gap)) {
        best = { move, gap };
      }
    }));
    return best ? (best as { move: number }).move : Math.round(raw);
  }

  // The pointer at `point`, on the guide (on a pixel) it's near.
  #snapPoint(point: VectorPoint, event: PointerEvent): VectorPoint {
    const guides = this.#vectorGuides;
    if (!guides || event.ctrlKey || event.metaKey) { return point; }
    const reach = this.#snapReach();
    const snap = (value: number, list: number[]) => {
      let best = value;
      let gap = Infinity;
      list.forEach((guide) => {
        const distance = Math.abs(guide - value);
        if (Number.isInteger(guide) && distance <= reach && distance < gap) {
          best = guide;
          gap = distance;
        }
      });
      return best;
    };
    return [snap(point[0], guides.x), snap(point[1], guides.y)];
  }

  // The guides the dragged shape lines up with: its sides and middle, or
  // the dragged anchor.
  #snapsOf(drag: VectorDrag, shape: VectorShape): VectorGuides {
    const guides = this.#vectorGuides;
    if (!guides) { return { x: [], y: [] }; }
    let xs: number[] = [];
    let ys: number[] = [];
    if (drag.kind === 'anchor' && shape.type === 'path') {
      const node = shape.nodes[drag.index];
      if (node) {
        xs = [node.point[0]];
        ys = [node.point[1]];
      }
    } else if (drag.kind === 'move' || drag.kind === 'box' || drag.kind === 'draw') {
      const bounds = shapeBounds(shape);
      if (bounds) {
        xs = [bounds.minX, bounds.maxX, (bounds.minX + bounds.maxX) / 2];
        ys = [bounds.minY, bounds.maxY, (bounds.minY + bounds.maxY) / 2];
      }
    }
    return {
      x: guides.x.filter((guide) => xs.includes(guide)),
      y: guides.y.filter((guide) => ys.includes(guide)),
    };
  }

  /**
   * The shape as a drag leaves it with the pointer at `point`: Shift locks
   * lines and handles to the angles pixel art draws cleanly, rectangles
   * and ellipses to squares and circles, polygons, stars and gears to
   * their own proportions (not stretched); Alt draws or resizes them from
   * the center.
   */
  #draggedShape(drag: VectorDrag, point: VectorPoint, event: PointerEvent): VectorShape | null {
    const before = drag.before;
    switch (drag.kind) {
      case 'draw': {
        if (before.type === 'path') {
          const from = before.nodes[0].point;
          const to = this.#clampAnchor(event.shiftKey ? snapVectorAngle(from, point) : this.#snapPoint(point, event));
          return { type: 'path', nodes: [{ point: [...from] }, { point: to }], closed: false };
        }
        const origin = before.from;
        let [x, y] = this.#clampAnchor(this.#snapPoint(point, event));
        if (event.shiftKey) {
          // Wide for its height as the shape is, ex: 1 for a square.
          const aspect = isParametricShape(before) ? shapeAspect(before) : 1;
          const scale = Math.max(Math.abs(x - origin[0]) / aspect, Math.abs(y - origin[1]));
          x = origin[0] + (x < origin[0] ? -1 : 1) * Math.round(scale * aspect);
          y = origin[1] + (y < origin[1] ? -1 : 1) * Math.round(scale);
        }
        const from: VectorPoint = event.altKey ? [2 * origin[0] - x, 2 * origin[1] - y] : [...origin];
        return withBox(before, this.#clampAnchor(from), this.#clampAnchor([x, y]));
      }
      case 'move': {
        const bounds = shapeBounds(before);
        let dx = this.#snapMove(point[0] - drag.start[0], bounds ? [bounds.minX, bounds.maxX] : [], 'x', event);
        let dy = this.#snapMove(point[1] - drag.start[1], bounds ? [bounds.minY, bounds.maxY] : [], 'y', event);
        if (event.shiftKey) {
          if (Math.abs(dx) >= Math.abs(dy)) { dy = 0; } else { dx = 0; }
        }
        [dx, dy] = clampShapeMove(before, dx, dy, this.width, this.height);
        return translateShape(before, dx, dy);
      }
      case 'anchor': {
        if (before.type !== 'path') { return null; }
        const { nodes } = before;
        const node = nodes[drag.index];
        if (!node) { return null; }
        // Shift: locked from the anchor before it (or after, for the first).
        const neighbor = nodes[drag.index - 1] ?? (before.closed ? nodes[nodes.length - 1] : nodes[drag.index + 1]);
        const offset = this.#snapPoint([point[0] - drag.start[0] + node.point[0], point[1] - drag.start[1] + node.point[1]], event);
        const target = event.shiftKey && neighbor && neighbor !== node
          ? snapVectorAngle(neighbor.point, offset)
          : offset;
        const to = this.#clampAnchor(target, [node.point]);
        if (drag.nodes.length <= 1) {
          return moveNode(before, drag.index, to);
        }
        // The other picked anchors move as far, as long as all stay on.
        const [dx, dy] = clampNodesMove(before, drag.nodes, to[0] - node.point[0], to[1] - node.point[1], this.width, this.height);
        return moveNodes(before, drag.nodes, dx, dy);
      }
      case 'origin': {
        // On a pixel's center or a grid line, within the anchors' reach.
        // Back on (or next to) the middle of its box: none, following its
        // points.
        const area = this.#pointArea(0.5, [before.origin]);
        const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
        const point_: VectorPoint = [
          snapOrigin(clamp(point[0], area.minX, area.maxX)),
          snapOrigin(clamp(point[1], area.minY, area.maxY)),
        ];
        const middle = defaultOrigin(before);
        const atMiddle = !!middle && Math.abs(point_[0] - middle[0]) <= 0.5 && Math.abs(point_[1] - middle[1]) <= 0.5;
        return withOrigin(before, atMiddle ? null : point_);
      }
      case 'in':
      case 'out': {
        if (before.type !== 'path') { return null; }
        const node = before.nodes[drag.index];
        if (!node) { return null; }
        const handle = this.#clampHandle(event.shiftKey ? snapVectorAngle(node.point, point) : point, [node[drag.kind]]);
        return moveHandle(before, drag.index, drag.kind, handle, event.altKey);
      }
      case 'box': {
        if (before.type === 'path') { return null; }
        // Handles 0 to 7 clockwise from the top left corner.
        const [sideX, sideY] = BOX_HANDLES[drag.index];
        let minX = Math.min(before.from[0], before.to[0]);
        let maxX = Math.max(before.from[0], before.to[0]);
        let minY = Math.min(before.from[1], before.to[1]);
        let maxY = Math.max(before.from[1], before.to[1]);
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        const corners = [before.from, before.to];
        let [x, y] = this.#clampAnchor(this.#snapPoint(point, event), corners);
        // Shift on a corner keeps the shape's proportions.
        if (event.shiftKey && sideX !== 0 && sideY !== 0) {
          const width = Math.max(1, maxX - minX);
          const height = Math.max(1, maxY - minY);
          const fixedX = sideX < 0 ? maxX : minX;
          const fixedY = sideY < 0 ? maxY : minY;
          const scale = Math.max(Math.abs(x - fixedX) / width, Math.abs(y - fixedY) / height);
          x = fixedX + Math.sign(x - fixedX || sideX) * Math.round(width * scale);
          y = fixedY + Math.sign(y - fixedY || sideY) * Math.round(height * scale);
        }
        if (sideX < 0) { minX = x; }
        if (sideX > 0) { maxX = x; }
        if (sideY < 0) { minY = y; }
        if (sideY > 0) { maxY = y; }
        // Alt mirrors the opposite side through the center.
        if (event.altKey) {
          if (sideX < 0) { maxX = 2 * centerX - x; }
          if (sideX > 0) { minX = 2 * centerX - x; }
          if (sideY < 0) { maxY = 2 * centerY - y; }
          if (sideY > 0) { minY = 2 * centerY - y; }
        }
        return withBox(
          before,
          this.#clampAnchor([Math.min(minX, maxX), Math.min(minY, maxY)], corners),
          this.#clampAnchor([Math.max(minX, maxX), Math.max(minY, maxY)], corners),
        );
      }
      case 'penNode':
      case 'penClose': {
        if (before.type !== 'path') { return null; }
        const shape = cloneShape(before) as VectorPath;
        const node = shape.nodes[drag.index];
        if (!node) { return null; }
        // Within a pixel of the anchor: still a corner.
        const pulled = Math.hypot(point[0] - node.point[0], point[1] - node.point[1]) >= 0.5;
        if (!pulled && !drag.moved) { return shape; }
        const out = this.#clampHandle(event.shiftKey ? snapVectorAngle(node.point, point) : point);
        const mirrored = this.#clampHandle([2 * node.point[0] - out[0], 2 * node.point[1] - out[1]]);
        node.out = out;
        if (!event.altKey) {
          node.in = mirrored;
        }
        node.smooth = !event.altKey;
        return normalizeShape(shape);
      }
    }
    return null;
  }

  /**
   * A marquee dragged to `point`: the edited path's anchors in it are
   * picked, with those picked before it when it started with Shift or
   * Ctrl. A few screen pixels from the press it is a drag, not a click.
   */
  #dragMarquee(drag: VectorDrag, point: VectorPoint, event: PointerEvent) {
    const shape = this.#vectorLayer?.vector?.shape;
    if (shape?.type !== 'path') { return; }
    const [startX, startY] = drag.startClient ?? [event.clientX, event.clientY];
    if (!drag.moved && Math.hypot(event.clientX - startX, event.clientY - startY) < 3) { return; }
    drag.moved = true;
    drag.to = point;
    const minX = Math.min(drag.start[0], point[0]);
    const maxX = Math.max(drag.start[0], point[0]);
    const minY = Math.min(drag.start[1], point[1]);
    const maxY = Math.max(drag.start[1], point[1]);
    const inside = shape.nodes
      .map((node, index) => ({ node, index }))
      .filter(({ node }) => node.point[0] >= minX && node.point[0] <= maxX && node.point[1] >= minY && node.point[1] <= maxY)
      .map(({ index }) => index);
    this.#vectorNodes = [...new Set([...drag.nodes, ...inside])];
    this.#renderVectorEdit();
  }

  #handleVectorUp = (event: PointerEvent) => {
    if (event.pointerId !== this.#vectorDrag?.pointerId) { return; }
    this.#finishVectorDrag(false);
  };

  #handleVectorCancel = (event: PointerEvent) => {
    if (event.pointerId !== this.#vectorDrag?.pointerId) { return; }
    this.#finishVectorDrag(true);
  };

  /**
   * End a vector drag: a new rectangle, ellipse or line is added, a moved
   * point is kept. With `cancel` what the drag changed is put back.
   */
  #finishVectorDrag(cancel: boolean) {
    const drag = this.#vectorDrag;
    if (!drag) { return; }
    this.#vectorDrag = null;
    this.#vectorSnaps = { x: [], y: [] };
    document.removeEventListener('pointermove', this.#handleVectorMove);
    document.removeEventListener('pointerup', this.#handleVectorUp);
    document.removeEventListener('pointercancel', this.#handleVectorCancel);
    if (drag.kind === 'marquee') {
      if (cancel) {
        this.#vectorNodes = drag.nodes;
      } else if (!drag.moved && drag.click) {
        // A click: as the cursor tool does past a vector.
        this.dispatchEvent(new CustomEvent('selectlayer', { detail: drag.click }));
      }
      this.#renderVectorEdit();
      return;
    }
    const draft = this.#vectorDraft;
    if (drag.kind === 'draw') {
      if (cancel || !drag.moved || !draft) {
        this.#vectorDraft = null;
        this.#clearShapePreview();
        this.#renderVectorEdit();
        return;
      }
      this.#finishVectorDraft();
      return;
    }
    if (drag.kind === 'penNode' || drag.kind === 'penClose') {
      if (!draft) { return; }
      if (cancel) {
        draft.shape = drag.before;
      }
      if (drag.kind === 'penClose' && !cancel) {
        this.#finishVectorDraft();
        return;
      }
      if (cancel && drag.kind === 'penClose' && draft.shape.type === 'path') {
        draft.shape.closed = false;
      }
      this.#previewVectorDraft();
      return;
    }
    const layer = this.#vectorLayer;
    if (!layer?.vector) { return; }
    const index = this.#layers.indexOf(layer);
    if (cancel) {
      layer.vector.shape = drag.before;
      this.#renderVector(index);
    }
    if (drag.kind === 'anchor' && drag.penEnd && !cancel && !drag.moved) {
      this.#continuePath(drag.index);
      return;
    }
    this.#renderVectorEdit();
    if (!cancel && drag.moved) {
      this.#dispatchVectorChange(index);
    }
  }

  /**
   * Add what the vector tools drew: `vectoradd` lets the host add the
   * layer (it should then call editVector()), else the editor adds it on
   * top. A path drawn on from an existing one changes that layer instead.
   */
  #finishVectorDraft() {
    const draft = this.#vectorDraft;
    if (!draft) { return; }
    if (this.#vectorDrag) {
      this.#finishVectorDrag(true);
    }
    this.#vectorDraft = null;
    this.#vectorHover = null;
    this.#clearShapePreview();
    const shape = normalizeShape(draft.shape);
    const usable = shape.type !== 'path' || shape.nodes.length >= 2;
    if (!usable) {
      this.#renderVectorEdit();
      return;
    }
    const target = draft.target;
    if (target) {
      const index = this.#layers.indexOf(target);
      if (index !== -1 && target.vector) {
        target.vector.shape = shape;
        this.#renderVector(index);
        this.#dispatchVectorChange(index);
      }
      this.#renderVectorEdit();
      return;
    }
    const names: Record<VectorTool, string> = {
      pen: 'Path',
      line: 'Line',
      rectangle: 'Rectangle',
      ellipse: 'Ellipse',
      polygon: 'Polygon',
      star: 'Star',
      gear: 'Gear',
    };
    const vector: Vector = { shape, stroke: this.#color, fill: 0 };
    const add = new CustomEvent('vectoradd', {
      cancelable: true,
      detail: { vector: cloneVector(vector), name: names[draft.tool], tool: draft.tool },
    });
    this.dispatchEvent(add);
    if (!add.defaultPrevented) {
      this.addLayer({ name: names[draft.tool], type: 'vector', vector });
      this.#editVectorLayer(this.#layers[this.#layers.length - 1]);
    }
    this.#renderVectorEdit();
  }

  /**
   * Show what the vector tool is drawing as the preview dots.
   */
  #previewVectorDraft() {
    const draft = this.#vectorDraft;
    this.#syncDraftHover();
    if (!draft) { return; }
    // Drawing on from a path: as wide as it.
    const target = draft.target?.vector;
    const grid = renderVector({
      shape: draft.shape,
      stroke: this.#color,
      fill: 0,
      weight: target?.weight,
      align: target?.align,
      join: target?.join,
      cap: target?.cap,
      dash: target?.dash,
    }, this.width, this.height);
    this.#previewGrid(grid);
    this.#renderVectorEdit();
  }

  /**
   * Arrow keys nudge the picked anchors or the whole shape a pixel, Shift
   * ten. Delete removes the picked anchors, else (or when less than two
   * would be left) asks the host to remove the layer (`vectordelete`).
   * Ctrl (Cmd) + A picks every anchor of a path. Enter finishes a path
   * being drawn, Escape too, then unpicks the anchors, then stops editing.
   * Backspace while drawing removes the last anchor. True when handled.
   */
  #handleVectorKey(event: KeyboardEvent) {
    const draft = this.#vectorDraft;
    const layer = this.#vectorLayer && this.#layers.includes(this.#vectorLayer) ? this.#vectorLayer : null;
    const vector = layer?.vector;
    if (!draft && !vector) { return false; }
    const steps: Record<string, VectorPoint> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        if (this.#vectorDrag) {
          this.#finishVectorDrag(true);
          return true;
        }
        if (draft) {
          this.#endVectorDraft();
          return true;
        }
        if (this.#vectorNodes.length) {
          this.#vectorNodes = [];
          this.#renderVectorEdit();
          return true;
        }
        this.#editVectorLayer(null);
        this.dispatchEvent(new CustomEvent('vectoredit', { detail: { index: null } }));
        return true;
      case 'Enter':
        if (!draft) { return false; }
        event.preventDefault();
        this.#endVectorDraft();
        return true;
      case 'Backspace':
      case 'Delete': {
        event.preventDefault();
        if (draft) {
          if (this.#vectorDrag || draft.shape.type !== 'path') { return true; }
          draft.shape.nodes.pop();
          draft.shape.closed = false;
          if (draft.shape.nodes.length === 0 || (draft.target && draft.shape.nodes.length < 2)) {
            this.#vectorDraft = null;
            this.#clearShapePreview();
            this.#renderVectorEdit();
          } else {
            this.#previewVectorDraft();
          }
          return true;
        }
        if (!this.#canEditVector()) { return true; }
        const index = this.#layers.indexOf(layer!);
        const shape = vector!.shape;
        const nodes = this.#vectorNodes;
        if (shape.type === 'path' && nodes.length && shape.nodes.length - nodes.length >= 2) {
          vector!.shape = nodes.length === 1 ? removeNode(shape, nodes[0]) : removeNodes(shape, nodes);
          this.#vectorNodes = [];
          this.#renderVector(index);
          this.#renderVectorEdit();
          this.#dispatchVectorChange(index);
          return true;
        }
        this.dispatchEvent(new CustomEvent('vectordelete', { detail: { index } }));
        return true;
      }
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'a') {
      const shape = vector?.shape;
      if (draft || this.#vectorDrag || shape?.type !== 'path') { return false; }
      event.preventDefault();
      this.#vectorNodes = shape.nodes.map((_, index) => index);
      this.#renderVectorEdit();
      return true;
    }
    const step = steps[event.key];
    if (!step || draft || this.#vectorDrag) { return false; }
    event.preventDefault();
    if (!this.#canEditVector()) { return true; }
    const distance = event.shiftKey ? 10 : 1;
    const index = this.#layers.indexOf(layer!);
    const shape = vector!.shape;
    const nodes = this.#vectorNodes;
    let next: VectorShape;
    if (shape.type === 'path' && nodes.length) {
      // As far as all of them stay on the canvas.
      const [dx, dy] = clampNodesMove(shape, nodes, step[0] * distance, step[1] * distance, this.width, this.height);
      next = moveNodes(shape, nodes, dx, dy);
    } else {
      const [dx, dy] = clampShapeMove(shape, step[0] * distance, step[1] * distance, this.width, this.height);
      next = translateShape(shape, dx, dy);
    }
    if (JSON.stringify(next) === JSON.stringify(shape)) { return true; }
    vector!.shape = next;
    this.#renderVector(index);
    this.#renderVectorEdit();
    this.#dispatchVectorChange(index);
    return true;
  }

  /**
   * Report a change made on the canvas: `vectorchange`.
   */
  #dispatchVectorChange(index: number) {
    this.dispatchEvent(new CustomEvent('vectorchange', {
      detail: { index, vector: this.getLayerVector(index) },
    }));
  }

  /**
   * Show the edited vector layer: its true outline, its anchors (the
   * picked one's curve handles and those beside it) or its corners, and
   * what the vector tools are drawing.
   */
  // Hover followed on the whole page, see #syncDraftHover().
  #draftHover = false;

  /**
   * While the pen draws a path its next segment follows the pointer past
   * the canvas too, where the next anchor can be put (see pointerDown()).
   */
  #syncDraftHover() {
    const on = this.isConnected && this.#vectorDraft?.tool === 'pen';
    if (on === this.#draftHover) { return; }
    this.#draftHover = on;
    if (on) {
      document.addEventListener('pointermove', this.#handleHover);
    } else {
      document.removeEventListener('pointermove', this.#handleHover);
    }
  }

  #renderVectorEdit() {
    this.#syncDraftHover();
    const layer = this.#vectorLayer && this.#layers.includes(this.#vectorLayer) ? this.#vectorLayer : null;
    const vector = layer?.vector;
    const draft = this.#vectorDraft;
    const shown = !!(vector || draft);
    // For the host: its anchors and handles can be past the canvas edge,
    // ex: to show them over what is around it.
    this.toggleAttribute('vector-editing', shown);
    this.$vector.classList.toggle('hide', !shown);
    this.$wrapper.classList.toggle('vector-editing', !!vector);
    if (!shown) {
      this.$vector.replaceChildren();
      return;
    }
    const totalSize = this.size + this.gridSize;
    this.$vector.setAttribute('viewBox', `0 0 ${this.width * totalSize} ${this.height * totalSize}`);
    // Points are drawn moved like their vector's outline, see vectorNudge().
    let nudge = 0;
    const place = ([x, y]: VectorPoint): VectorPoint => [
      (x + nudge) * totalSize + this.size / 2,
      (y + nudge) * totalSize + this.size / 2,
    ];
    const number = (value: number) => +value.toFixed(2);
    const parts: string[] = [];
    const outline = (shape: VectorShape, className: string) => {
      const data = shapePathData(shape, place);
      if (!data) { return; }
      parts.push(`<path class="halo" d="${data}"/>`, `<path class="${className}" d="${data}"/>`);
    };
    const line = (from: VectorPoint, to: VectorPoint) => {
      const [x1, y1] = place(from);
      const [x2, y2] = place(to);
      parts.push(`<line class="handle-line" x1="${number(x1)}" y1="${number(y1)}" x2="${number(x2)}" y2="${number(y2)}"/>`);
    };
    const square = (point: VectorPoint, attributes: string, className: string) => {
      const [x, y] = place(point);
      parts.push(`<rect class="${className}" ${attributes} x="${number(x - 4)}" y="${number(y - 4)}" width="8" height="8"/>`);
    };
    const circle = (point: VectorPoint, attributes: string) => {
      const [x, y] = place(point);
      parts.push(`<circle class="curve-handle" ${attributes} cx="${number(x)}" cy="${number(y)}" r="4"/>`);
    };
    // Where the shape turns about: a ring with a cross, filled once moved
    // from the middle of its box. The edited vector's can be dragged.
    const origin = (shape: VectorShape, attributes: string, className: string) => {
      const point = shapeOrigin(shape);
      if (!point) { return; }
      const [x, y] = place(point);
      const at = (dx: number, dy: number) => `${number(x + dx)}`.concat(' ', `${number(y + dy)}`);
      parts.push(
        `<g class="${className}${shape.origin ? ' custom' : ''}" ${attributes}>`,
        `<circle cx="${number(x)}" cy="${number(y)}" r="5"/>`,
        `<path d="M${at(-8, 0)}H${number(x + 8)}M${at(0, -8)}V${number(y + 8)}"/>`,
        '</g>',
      );
    };
    const editing = vector && !(draft && draft.target === layer);
    if (editing) {
      const shape = vector.shape;
      nudge = vectorNudge(vector);
      outline(shape, 'outline');
      // Under the anchors, which win where they meet.
      origin(shape, 'data-kind="origin" data-index="0"', 'origin');
      const marquee = this.#vectorDrag?.kind === 'marquee' && this.#vectorDrag.moved ? this.#vectorDrag : null;
      if (marquee?.to) {
        const [x1, y1] = place(marquee.start);
        const [x2, y2] = place(marquee.to);
        parts.push(`<rect class="marquee" x="${number(Math.min(x1, x2))}" y="${number(Math.min(y1, y2))}" width="${number(Math.abs(x2 - x1))}" height="${number(Math.abs(y2 - y1))}"/>`);
      }
      if (shape.type === 'path') {
        const picked = new Set(this.#vectorNodes.filter((index) => shape.nodes[index]));
        const count = shape.nodes.length;
        // Handles of the picked anchors and the ones beside them facing them.
        const shownHandles = new Set<string>();
        const handles: [number, 'in' | 'out'][] = [];
        const show = (index: number, side: 'in' | 'out') => {
          if (index === -1 || shownHandles.has(`${index}${side}`)) { return; }
          shownHandles.add(`${index}${side}`);
          handles.push([index, side]);
        };
        picked.forEach((index) => {
          show(index, 'in');
          show(index, 'out');
          show(index > 0 ? index - 1 : shape.closed ? count - 1 : -1, 'out');
          show(index < count - 1 ? index + 1 : shape.closed ? 0 : -1, 'in');
        });
        handles.forEach(([index, side]) => {
          const node = shape.nodes[index];
          const handle = node[side];
          if (!handle) { return; }
          line(node.point, handle);
        });
        handles.forEach(([index, side]) => {
          const handle = shape.nodes[index][side];
          if (handle) {
            circle(handle, `data-kind="${side}" data-index="${index}"`);
          }
        });
        shape.nodes.forEach((node, index) => {
          square(node.point, `data-kind="anchor" data-index="${index}"`, picked.has(index) ? 'anchor picked' : 'anchor');
        });
      } else {
        const minX = Math.min(shape.from[0], shape.to[0]);
        const maxX = Math.max(shape.from[0], shape.to[0]);
        const minY = Math.min(shape.from[1], shape.to[1]);
        const maxY = Math.max(shape.from[1], shape.to[1]);
        // Shapes not reaching their box's corners show it.
        if (shape.type !== 'rectangle') {
          outline({ type: 'rectangle', from: [minX, minY], to: [maxX, maxY] }, 'bounds');
        }
        BOX_HANDLES.forEach(([sideX, sideY], index) => {
          const x = sideX < 0 ? minX : sideX > 0 ? maxX : (minX + maxX) / 2;
          const y = sideY < 0 ? minY : sideY > 0 ? maxY : (minY + maxY) / 2;
          // Side handles only where there is room between the corners.
          if ((sideX === 0 && maxX - minX < 2) || (sideY === 0 && maxY - minY < 2)) { return; }
          square([x, y], `data-kind="box" data-index="${index}" data-side="${sideX},${sideY}"`, 'corner');
        });
      }
    }
    if (draft) {
      const shape = draft.shape;
      nudge = draft.target?.vector ? vectorNudge(draft.target.vector) : 0;
      outline(shape, 'outline draft');
      // Following the points added, unless moved before.
      if (shape.type !== 'path' || shape.nodes.length > 1) {
        origin(shape, '', 'origin draft');
      }
      if (shape.type === 'path') {
        const last = shape.nodes[shape.nodes.length - 1];
        // The pen's next segment, to the pointer.
        const hover = this.#vectorHover;
        if (draft.tool === 'pen' && last && hover && !this.#vectorDrag && !shape.closed) {
          const preview: VectorPath = {
            type: 'path',
            closed: false,
            nodes: [{ point: last.point, ...(last.out ? { out: last.out } : {}) }, { point: hover }],
          };
          parts.push(`<path class="outline draft rubber" d="${shapePathData(preview, place)}"/>`);
        }
        if (last?.out) { line(last.point, last.out); }
        if (last?.in) { line(last.point, last.in); }
        if (last?.out) { circle(last.out, ''); }
        if (last?.in) { circle(last.in, ''); }
        shape.nodes.forEach((node, index) => {
          square(node.point, '', index === 0 && shape.nodes.length > 1 ? 'anchor first' : 'anchor');
        });
      }
    }
    // Guides the dragged shape lines up with, across the frame.
    const edge = (value: number) => number(value * totalSize + this.size / 2);
    const snaps = this.#vectorDrag ? this.#vectorSnaps : { x: [], y: [] };
    snaps.x.forEach((x) => {
      parts.unshift(`<line class="snap-guide" x1="${edge(x)}" y1="0" x2="${edge(x)}" y2="${this.height * totalSize}"/>`);
    });
    snaps.y.forEach((y) => {
      parts.unshift(`<line class="snap-guide" x1="0" y1="${edge(y)}" x2="${this.width * totalSize}" y2="${edge(y)}"/>`);
    });
    this.$vector.innerHTML = parts.join('');
  }

  // Reference layers

  /**
   * A reference layer's settings, null for other layers. Its pixels (see
   * getData()) are drawn from them.
   */
  getLayerReference(index: number): Reference | null {
    const reference = this.#layers[index]?.reference;
    if (!reference) { return null; }
    return {
      ...reference,
      tile: reference.tile.map((row) => [...row]),
      slices: { x: [...reference.slices.x], y: [...reference.slices.y] },
    };
  }

  /**
   * Change a reference layer's settings and redraw its pixels, ex: a new
   * `tile` and `slices` when the canvas it shows changed, or its box. Its
   * size is fitted to the tile: kept along axes without slices, at least
   * the fixed parts along the others.
   * @param index Layer index
   * @param reference Settings to change, ex: `{ x: 2, y: 4 }`
   */
  setLayerReference(index: number, reference: Partial<Reference>) {
    const layer = this.#layers[index];
    if (!layer?.reference) { return; }
    layer.reference = normalizeReference({ ...layer.reference, ...reference });
    this.#renderReference(index);
    this.#renderReferenceEdit();
  }

  /**
   * Edit a reference layer on the canvas (with the cursor or reference
   * tool): drag its box to move it, its sides and corners to resize it,
   * arrow keys nudge it. Also makes it the active layer. null stops
   * editing.
   */
  editReference(index: number | null) {
    const layer = index === null ? null : this.#layers[index] ?? null;
    if (layer && !layer.reference) { return; }
    this.#editReferenceLayer(layer);
  }

  /**
   * Index of the reference layer being edited, null when none is.
   */
  getReferenceEditing() {
    const index = this.#referenceLayer ? this.#layers.indexOf(this.#referenceLayer) : -1;
    return index === -1 ? null : index;
  }

  /**
   * Cell under a point of the page, ex: where something was dropped. Not
   * clamped: it can be off the canvas.
   */
  getCellAt(clientX: number, clientY: number): [number, number] {
    const rect = this.$canvas.getBoundingClientRect();
    const totalSize = this.size + this.gridSize;
    return [
      Math.floor((clientX - rect.left) / totalSize),
      Math.floor((clientY - rect.top) / totalSize),
    ];
  }

  #editReferenceLayer(layer: Layer | null) {
    if (this.#referenceDrag) {
      this.#finishReferenceDrag(true);
    }
    this.#referenceLayer = layer;
    const index = layer ? this.#layers.indexOf(layer) : -1;
    if (index !== -1) {
      this.#layer = [index];
    }
    this.$wrapper.classList.toggle('reference-hover', false);
    this.#renderReferenceEdit();
  }

  /**
   * The edited reference layer, if it is still a layer.
   */
  #editedReference() {
    const layer = this.#referenceLayer;
    return layer?.reference && this.#layers.includes(layer) ? layer : null;
  }

  /**
   * Whether the edited reference layer can change: visible and unlocked.
   */
  #canEditReference() {
    const layer = this.#editedReference();
    return !!layer && !layer.locked && layer.visible !== false;
  }

  /**
   * Draw a reference layer's pixels from its settings, only cells that
   * change.
   */
  #renderReference(index: number) {
    const reference = this.#layers[index]?.reference;
    const data = this.#data[index];
    if (!reference || !data) { return; }
    const grid = renderReference(reference, this.width, this.height);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (data[y][x] !== grid[y][x]) {
          this.#setPixel(x, y, grid[y][x], [index]);
        }
      }
    }
  }

  /**
   * Whether a cell is inside a reference layer's box, by default the
   * edited one's.
   */
  #isOnReference(x: number, y: number, layer: Layer | null = this.#editedReference()) {
    const reference = layer?.reference;
    if (!reference) { return false; }
    const box = fitReferenceBox(reference);
    return x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
  }

  /**
   * Topmost visible reference layer whose box has the cell, null for none.
   */
  #referenceAt(x: number, y: number) {
    for (let i = this.#layers.length - 1; i >= 0; i--) {
      if (this.#isLayerVisible(i) && this.#isOnReference(x, y, this.#layers[i])) {
        return i;
      }
    }
    return null;
  }

  /**
   * A pointer's position in cells, fractions included.
   */
  #referencePointAt(event: PointerEvent): [number, number] {
    const rect = this.$canvas.getBoundingClientRect();
    const totalSize = this.size + this.gridSize;
    return [(event.clientX - rect.left) / totalSize, (event.clientY - rect.top) / totalSize];
  }

  /**
   * A press on the canvas for the reference tool, and for the cursor tool
   * on a reference layer. Picks the reference pressed (the host then edits
   * it) and the same press drags it. The reference tool takes any press,
   * one on no reference stops editing. True when handled.
   */
  #handleReferenceDown(event: PointerEvent) {
    const mode = this.#inputMode;
    if (mode !== InputMode.Cursor && mode !== InputMode.Reference) { return false; }
    const [x, y] = this.#getCell(event, false);
    const edited = this.#editedReference();
    if (!edited || !this.#isOnReference(x, y, edited)) {
      let index: number | null;
      if (mode === InputMode.Reference) {
        // Anywhere in a box, its transparent cells too.
        index = this.#referenceAt(x, y);
      } else {
        index = this.getLayerAt(x, y);
        if (index === null || !this.#layers[index]?.reference) { return false; }
      }
      event.preventDefault();
      if (index === null) {
        if (edited) {
          this.#editReferenceLayer(null);
          this.dispatchEvent(new CustomEvent('referenceedit', { detail: { index: null } }));
        }
        return true;
      }
      this.dispatchEvent(new CustomEvent('selectlayer', {
        detail: { color: this.getColorAt(x, y), index },
      }));
      if (this.#editedReference() !== this.#layers[index]) { return true; }
    }
    event.preventDefault();
    this.$wrapper.focus({ preventScroll: true });
    if (!this.#canEditReference()) { return true; }
    this.#startReferenceDrag(event, 'move', -1);
    return true;
  }

  /**
   * A press on the edited reference's sides or corners.
   */
  #handleReferenceHandleDown = (event: PointerEvent) => {
    const target = (event.target as Element).closest?.('[data-handle]') as SVGElement | null;
    if (!target || !this.#editedReference() || event.button !== 0) { return; }
    event.preventDefault();
    event.stopPropagation();
    this.$wrapper.focus({ preventScroll: true });
    if (!this.#canEditReference()) { return; }
    this.#startReferenceDrag(event, 'box', Number(target.dataset.handle));
  };

  #startReferenceDrag(event: PointerEvent, kind: ReferenceDrag['kind'], index: number) {
    const reference = this.#editedReference()?.reference;
    if (!reference) { return; }
    this.#clearHover();
    const { x, y, width, height } = reference;
    this.#referenceDrag = {
      kind,
      pointerId: event.pointerId,
      start: this.#referencePointAt(event),
      index,
      before: { x, y, width, height },
      moved: false,
    };
    document.addEventListener('pointermove', this.#handleReferenceMove);
    document.addEventListener('pointerup', this.#handleReferenceUp);
    document.addEventListener('pointercancel', this.#handleReferenceCancel);
  }

  #handleReferenceMove = (event: PointerEvent) => {
    const drag = this.#referenceDrag;
    if (!drag || event.pointerId !== drag.pointerId) { return; }
    // Released without a pointerup reaching us (ex: outside the window).
    if (event.buttons === 0) {
      this.#finishReferenceDrag(false);
      return;
    }
    const layer = this.#editedReference();
    const reference = layer?.reference;
    if (!reference) { return; }
    const box = this.#draggedReferenceBox(drag, reference, this.#referencePointAt(event), event);
    if (box.x === reference.x && box.y === reference.y
      && box.width === reference.width && box.height === reference.height) { return; }
    Object.assign(reference, box);
    drag.moved = true;
    this.#renderReference(this.#layers.indexOf(layer!));
    this.#renderReferenceEdit();
  };

  /**
   * The box as a drag leaves it with the pointer at `point`: moved by whole
   * cells (Shift: only along the axis moved most), or a side or corner on
   * the grid line nearest the pointer, no smaller than the fixed parts.
   * Sides along an axis without slices don't move. At least one cell
   * stays on the canvas.
   */
  #draggedReferenceBox(drag: ReferenceDrag, reference: Reference, point: [number, number], event: PointerEvent): ReferenceBox {
    const before = drag.before;
    if (drag.kind === 'move') {
      let dx = Math.round(point[0] - drag.start[0]);
      let dy = Math.round(point[1] - drag.start[1]);
      if (event.shiftKey) {
        if (Math.abs(dx) >= Math.abs(dy)) { dy = 0; } else { dx = 0; }
      }
      return clampReferenceBox({ ...before, x: before.x + dx, y: before.y + dy }, this.width, this.height);
    }
    const [sideX, sideY] = BOX_HANDLES[drag.index] ?? [0, 0];
    const axes = referenceAxes(reference.tile, reference.slices);
    let left = before.x;
    let right = before.x + before.width;
    let top = before.y;
    let bottom = before.y + before.height;
    const lineX = Math.round(point[0]);
    const lineY = Math.round(point[1]);
    if (sideX !== 0 && !axes.x.locked) {
      if (sideX < 0) {
        left = right - fitAxisSize(axes.x, right - lineX);
      } else {
        right = left + fitAxisSize(axes.x, lineX - left);
      }
    }
    if (sideY !== 0 && !axes.y.locked) {
      if (sideY < 0) {
        top = bottom - fitAxisSize(axes.y, bottom - lineY);
      } else {
        bottom = top + fitAxisSize(axes.y, lineY - top);
      }
    }
    return clampReferenceBox({ x: left, y: top, width: right - left, height: bottom - top }, this.width, this.height);
  }

  #handleReferenceUp = (event: PointerEvent) => {
    if (event.pointerId !== this.#referenceDrag?.pointerId) { return; }
    this.#finishReferenceDrag(false);
  };

  #handleReferenceCancel = (event: PointerEvent) => {
    if (event.pointerId !== this.#referenceDrag?.pointerId) { return; }
    this.#finishReferenceDrag(true);
  };

  /**
   * End a reference drag, keeping the box (`referencechange`) or, with
   * `cancel`, putting it back.
   */
  #finishReferenceDrag(cancel: boolean) {
    const drag = this.#referenceDrag;
    if (!drag) { return; }
    this.#referenceDrag = null;
    document.removeEventListener('pointermove', this.#handleReferenceMove);
    document.removeEventListener('pointerup', this.#handleReferenceUp);
    document.removeEventListener('pointercancel', this.#handleReferenceCancel);
    const layer = this.#editedReference();
    if (!layer?.reference) { return; }
    const index = this.#layers.indexOf(layer);
    if (cancel) {
      Object.assign(layer.reference, drag.before);
      this.#renderReference(index);
    }
    this.#renderReferenceEdit();
    if (!cancel && drag.moved) {
      this.#dispatchReferenceChange(index);
    }
  }

  #dispatchReferenceChange(index: number) {
    this.dispatchEvent(new CustomEvent('referencechange', {
      detail: { index, reference: this.getLayerReference(index) },
    }));
  }

  /**
   * Arrow keys nudge the edited reference a cell, Shift ten. Delete asks
   * the host to remove the layer (`referencedelete`). Escape puts back a
   * drag, else stops editing (`referenceedit`). True when handled.
   */
  #handleReferenceKey(event: KeyboardEvent) {
    const layer = this.#editedReference();
    const reference = layer?.reference;
    if (!reference) { return false; }
    const index = this.#layers.indexOf(layer!);
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        if (this.#referenceDrag) {
          this.#finishReferenceDrag(true);
          return true;
        }
        this.#editReferenceLayer(null);
        this.dispatchEvent(new CustomEvent('referenceedit', { detail: { index: null } }));
        return true;
      case 'Backspace':
      case 'Delete':
        event.preventDefault();
        if (this.#canEditReference() && !this.#referenceDrag) {
          this.dispatchEvent(new CustomEvent('referencedelete', { detail: { index } }));
        }
        return true;
    }
    const step = steps[event.key];
    if (!step || event.ctrlKey || event.metaKey || event.altKey) { return false; }
    event.preventDefault();
    if (this.#referenceDrag || !this.#canEditReference()) { return true; }
    const distance = event.shiftKey ? 10 : 1;
    const box = clampReferenceBox({
      x: reference.x + step[0] * distance,
      y: reference.y + step[1] * distance,
      width: reference.width,
      height: reference.height,
    }, this.width, this.height);
    if (box.x === reference.x && box.y === reference.y) { return true; }
    reference.x = box.x;
    reference.y = box.y;
    this.#renderReference(index);
    this.#renderReferenceEdit();
    this.#dispatchReferenceChange(index);
    return true;
  }

  /**
   * Show the edited reference: its box, where its slices fall in it
   * (dashed) and the sides and corners that resize it. Sides along an
   * axis without slices can't be dragged, so aren't shown.
   */
  #renderReferenceEdit() {
    const layer = this.#editedReference();
    const reference = layer?.reference;
    this.$reference.classList.toggle('hide', !reference);
    this.$wrapper.classList.toggle('reference-editing', !!reference);
    if (!reference) {
      this.$wrapper.classList.toggle('reference-hover', false);
      this.$reference.replaceChildren();
      return;
    }
    const totalSize = this.size + this.gridSize;
    this.$reference.setAttribute('viewBox', `0 0 ${this.width * totalSize} ${this.height * totalSize}`);
    // Box edges sit on grid lines, the middle of the gaps between cells.
    const line = (value: number) => +(value * totalSize - this.gridSize / 2).toFixed(2);
    const box = fitReferenceBox(reference);
    const axes = referenceAxes(reference.tile, reference.slices);
    const left = line(box.x);
    const right = line(box.x + box.width);
    const top = line(box.y);
    const bottom = line(box.y + box.height);
    const rect = `M${left},${top}H${right}V${bottom}H${left}Z`;
    const parts = [`<path class="halo" d="${rect}"/>`, `<path class="outline" d="${rect}"/>`];
    // Fixed parts end and start here, the middle repeats between.
    const slices: string[] = [];
    if (!axes.x.locked) {
      slices.push(`M${line(box.x + axes.x.start)},${top}V${bottom}`);
      if (axes.x.end > 0) { slices.push(`M${line(box.x + box.width - axes.x.end)},${top}V${bottom}`); }
    }
    if (!axes.y.locked) {
      slices.push(`M${left},${line(box.y + axes.y.start)}H${right}`);
      if (axes.y.end > 0) { slices.push(`M${left},${line(box.y + box.height - axes.y.end)}H${right}`); }
    }
    if (slices.length) {
      parts.push(`<path class="slice" d="${slices.join('')}"/>`);
    }
    BOX_HANDLES.forEach(([sideX, sideY], index) => {
      const movesX = sideX !== 0 && !axes.x.locked;
      const movesY = sideY !== 0 && !axes.y.locked;
      if (!movesX && !movesY) { return; }
      // A corner resizing one axis acts as that side, shown on the side.
      if ((sideX !== 0 && sideY !== 0) && (!movesX || !movesY)) { return; }
      // Side handles only where there is room between the corners.
      if ((sideX === 0 && box.width < 2) || (sideY === 0 && box.height < 2)) { return; }
      const x = sideX < 0 ? left : sideX > 0 ? right : (left + right) / 2;
      const y = sideY < 0 ? top : sideY > 0 ? bottom : (top + bottom) / 2;
      parts.push(`<rect class="corner" data-handle="${index}" data-side="${sideX},${sideY}" x="${+(x - 4).toFixed(2)}" y="${+(y - 4).toFixed(2)}" width="8" height="8"/>`);
    });
    this.$reference.innerHTML = parts.join('');
  }

  #withSymmetry(pixels: Pixel[]): Pixel[] {
    if (this.#symmetry === 'none') { return pixels; }
    return pixels.flatMap(({ x, y }) => getSymmetryPoints(x, y, this.width, this.height, this.#symmetry)
      .map(([px, py]) => ({ x: px, y: py })));
  }

  // Grid lines

  /**
   * Replace the guides: lines kept a fixed distance from an edge, ex:
   * `{ edge: 'bottom', offset: 2 }`. Guides pushed past the canvas by a
   * resize are kept but not shown. Doesn't dispatch `guideschange`.
   */
  setGuides(guides: Guide[]) {
    this.#guides = normalizeGuides(guides);
    const selected = this.#gridSelected;
    if (selected?.type === 'guide' && selected.index >= this.#guides.length) {
      this.#gridSelected = null;
    }
    this.#renderGrid();
  }

  getGuides(): Guide[] {
    return this.#guides.map((guide) => ({ ...guide }));
  }

  /**
   * Add a guide. Doesn't dispatch `guideschange`.
   * @returns Its index, or -1 when invalid
   */
  addGuide(edge: GuideEdge, offset: number) {
    const [guide] = normalizeGuides([{ edge, offset }]);
    if (!guide) { return -1; }
    this.#guides.push(guide);
    this.#renderGrid();
    return this.#guides.length - 1;
  }

  /**
   * Remove a guide. Doesn't dispatch `guideschange`.
   */
  removeGuide(index: number) {
    if (index < 0 || index >= this.#guides.length) { return false; }
    this.#guides.splice(index, 1);
    const selected = this.#gridSelected;
    if (selected?.type === 'guide') {
      if (selected.index === index) {
        this.#gridSelected = null;
      } else if (selected.index > index) {
        selected.index -= 1;
      }
    }
    this.#renderGrid();
    return true;
  }

  /**
   * Replace the named lines: labeled horizontal lines `value` grid lines
   * from the top, ex: `{ name: 'baseline', label: 'Baseline', value: 10 }`,
   * or with `vertical: true` vertical lines `value` grid lines from the
   * left. Names are shared by both. Doesn't dispatch `namedlinechange`.
   */
  setNamedLines(lines: NamedLine[]) {
    this.#namedLines = normalizeNamedLines(lines);
    const selected = this.#gridSelected;
    if (selected?.type === 'line' && !this.#namedLines.some((line) => line.name === selected.name)) {
      this.#gridSelected = null;
    }
    this.#renderGrid();
  }

  getNamedLines(): NamedLine[] {
    return this.#namedLines.map((line) => ({ ...line }));
  }

  /**
   * Show guides and named lines. Grid editing always shows them.
   */
  setGridVisible(visible: boolean) {
    this.#gridVisible = visible;
    this.#renderGrid();
  }

  getGridVisible() {
    return this.#gridVisible;
  }

  /**
   * Grid editing: drag guides out of the rulers along each edge, drag
   * guides and named line handles to move them, or select one and use the
   * arrow keys (Shift for 10). Dragging a guide to an edge or pressing
   * Delete removes it. Drawing is off while editing.
   */
  setGridEditing(editing: boolean) {
    if (editing === this.#gridEditing) { return; }
    this.#cancelGridDrag();
    if (editing && this.#isEditing && !this.#isPressed) {
      // Turned on while hovering: back to the plain look until it ends.
      this.handlePointerLeave(new MouseEvent('pointerleave'));
      if (this.#inputMode === InputMode.Stamp) {
        this.handlePointerLeavePreview();
      }
    }
    this.#gridEditing = editing;
    this.#gridSelected = null;
    this.$wrapper.classList.toggle('grid-editing', editing);
    if (editing) {
      document.addEventListener('keydown', this.#handleGridEscape, true);
    } else {
      document.removeEventListener('keydown', this.#handleGridEscape, true);
      // Ended over the canvas (ex: Escape): hover look without re-entering.
      if (this.$canvas.matches(':hover')) {
        this.handlePointerEnter(new MouseEvent('pointerenter'));
      }
    }
    this.#renderGrid();
  }

  /**
   * Escape cancels a grid drag, otherwise ends grid editing (dispatching
   * `grideditingchange`). Keys meant for a text field, an open popover
   * (ex: a menu) or a modal are left alone. Listens on the document in the
   * capture phase, so it works without focus and before page shortcuts.
   */
  #handleGridEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !this.#gridEditing) { return; }
    if (this.#gridDrag) {
      event.preventDefault();
      // Other editors in grid editing keep it.
      event.stopImmediatePropagation();
      this.#cancelGridDrag();
      return;
    }
    const path = event.composedPath();
    const target = path[0] as HTMLElement | undefined;
    if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
      return;
    }
    const inOverlay = path.some((node) => node instanceof Element
      && (node.matches(':popover-open') || node.matches('dialog[open], [aria-modal="true"]')));
    if (inOverlay) { return; }
    // Marks it handled, ex: so a selected frame isn't also deselected.
    event.preventDefault();
    this.setGridEditing(false);
    this.dispatchEvent(new CustomEvent('grideditingchange', {
      detail: { editing: false }
    }));
  }

  getGridEditing() {
    return this.#gridEditing;
  }

  /**
   * Side of the canvas named line handles sit on. `auto` (default) uses
   * the left unless the handles would be cut off there.
   */
  setNamedLineSide(side: NamedLineSide) {
    this.#namedLineSide = side;
    this.#renderGrid();
  }

  #isGridSelected(target: GridTarget) {
    const selected = this.#gridSelected;
    if (!selected || selected.type !== target.type) { return false; }
    return selected.type === 'guide'
      ? selected.index === (target as { index: number }).index
      : selected.name === (target as { name: string }).name;
  }

  #renderGrid() {
    const $grid = this.$grid;
    if (!$grid) { return; }
    const editing = this.#gridEditing;
    const show = editing
      || (this.#gridVisible && (this.#guides.length > 0 || this.#namedLines.length > 0));
    $grid.classList.toggle('hide', !show);
    $grid.classList.toggle('editing', editing);
    if (!show) {
      $grid.replaceChildren();
      return;
    }
    const drag = this.#gridDrag;
    const children: HTMLElement[] = [];
    if (editing) {
      GUIDE_EDGES.forEach((edge) => {
        const ruler = document.createElement('div');
        ruler.className = `ruler ${edge}`;
        ruler.dataset.edge = edge;
        ruler.title = `Drag to add a guide from the ${edge} edge`;
        children.push(ruler);
      });
    }
    this.#guides.forEach((guide, index) => {
      const horizontal = isHorizontalEdge(guide.edge);
      const max = getGuideMax(guide, this.width, this.height);
      const position = getGuidePosition(guide, this.width, this.height);
      const dragging = drag?.target.type === 'guide' && drag.target.index === index;
      // Pushed past an edge by a resize: kept, but not shown.
      if (!dragging && (position <= 0 || position >= max)) { return; }
      const element = document.createElement('div');
      element.className = `guide ${horizontal ? 'horizontal' : 'vertical'}`;
      element.classList.toggle('selected', this.#isGridSelected({ type: 'guide', index }));
      element.classList.toggle('removing', dragging && drag.removing);
      element.classList.toggle('slice', guide.slice === true);
      element.dataset.index = `${index}`;
      element.style[horizontal ? 'top' : 'left'] = gridLineToCss(Math.max(0, Math.min(max, position)));
      if (editing) {
        // Its offset from its edge, past the right (or bottom) ruler.
        const offset = document.createElement('span');
        offset.className = 'offset';
        offset.textContent = `${guide.offset}`;
        offset.title = `${guide.offset} from the ${guide.edge} edge${guide.slice ? ', a slice' : ''}. Drag, or select and use the arrow keys. Double-click to ${guide.slice ? 'unmark it as' : 'mark it as'} a slice.`;
        element.append(offset);
      }
      children.push(element);
    });
    const side = this.#namedLineSide === 'auto' ? this.#autoLineSide : this.#namedLineSide;
    this.#namedLines.forEach((line) => {
      if (line.value < 0 || line.value > getNamedLineMax(line, this.width, this.height)) { return; }
      const element = document.createElement('div');
      // Vertical lines' handles sit below the canvas.
      element.className = line.vertical ? 'line vertical' : `line ${side}`;
      element.classList.toggle('selected', this.#isGridSelected({ type: 'line', name: line.name }));
      element.dataset.name = line.name;
      element.style[line.vertical ? 'left' : 'top'] = gridLineToCss(line.value);
      if (line.color) {
        element.style.setProperty('--pg-line-color', line.color);
      }
      if (editing) {
        const handle = document.createElement('div');
        handle.className = 'handle';
        const text = namedLineText(line);
        handle.title = `${line.label}: ${text}. Drag, or select and use the arrow keys.`;
        const triangle = document.createElement('span');
        triangle.className = 'triangle';
        const label = document.createElement('span');
        label.className = 'label';
        label.textContent = line.label ?? line.name;
        const value = document.createElement('span');
        value.className = 'value';
        value.textContent = text;
        label.append(value);
        handle.append(triangle, label);
        element.append(handle);
      }
      children.push(element);
    });
    $grid.replaceChildren(...children);
    if (editing) {
      // The side is picked once per render, not while a handle is dragged.
      this.#layoutNamedLineHandles(!drag && this.#namedLineSide === 'auto');
    }
  }

  /**
   * Handles of lines too close together to fit one above the other sit
   * side by side instead, each further out from the canvas than the last.
   * Vertical lines' handles, below the canvas, stack downwards the same
   * way when they can't sit side by side.
   * @param fitSide Also pick the side with room for them (auto)
   */
  #layoutNamedLineHandles(fitSide: boolean) {
    const gap = 2;
    const measure = (selector: string, vertical: boolean) => {
      const items = (Array.from(this.$grid.querySelectorAll(selector)) as HTMLElement[])
        .map((line) => {
          const handle = line.querySelector('.handle');
          if (!handle) { return null; }
          const { top, bottom, left, right, width, height } = handle.getBoundingClientRect();
          return vertical
            ? { line, start: left, end: right, size: height }
            : { line, start: top, end: bottom, size: width };
        })
        .filter((item): item is { line: HTMLElement, start: number, end: number, size: number } => item !== null);
      const { rows, offsets, total } = stackHandles(items, gap);
      items.forEach((item, i) => {
        item.line.style.setProperty('--pg-handle-offset', `${offsets[rows[i]]}px`);
      });
      return { count: items.length, total };
    };
    measure('.line.vertical', true);
    const { count, total } = measure('.line:not(.vertical)', false);
    if (fitSide && count) {
      this.#fitNamedLineSide(total);
    }
  }

  /**
   * Put named line handles on the left, unless the scroll area (or page)
   * would cut them off there and the right has more room.
   * @param width Width of the handles, side by side
   */
  #fitNamedLineSide(width: number) {
    // Lines reach 12px past the canvas before the handles start.
    const needed = width + 12;
    const canvasRect = this.$canvas.getBoundingClientRect();
    const [clipLeft, clipRight] = this.#getClipBounds();
    const leftSpace = canvasRect.left - clipLeft;
    const rightSpace = clipRight - canvasRect.right;
    const side = leftSpace >= needed || leftSpace >= rightSpace ? 'left' : 'right';
    if (side === this.#autoLineSide) { return; }
    this.#autoLineSide = side;
    this.$grid.querySelectorAll('.line:not(.vertical)').forEach((line) => {
      line.classList.toggle('left', side === 'left');
      line.classList.toggle('right', side === 'right');
    });
  }

  /**
   * Left and right edges (viewport x) of the scrollable content of the
   * nearest clipping ancestor, crossing shadow roots, or of the page.
   */
  #getClipBounds(): [number, number] {
    let node: Node | null = this;
    while (node) {
      const parent: Node | null = node.parentNode;
      node = parent instanceof ShadowRoot ? parent.host : parent;
      if (node instanceof Element && getComputedStyle(node).overflowX !== 'visible') {
        const rect = node.getBoundingClientRect();
        const left = rect.left + node.clientLeft - node.scrollLeft;
        return [left, left + node.scrollWidth];
      }
    }
    return [-window.scrollX, document.documentElement.scrollWidth - window.scrollX];
  }

  #handleGridPointerDown(event: PointerEvent) {
    if (!this.#gridEditing || event.button !== 0 || this.#gridDrag) { return; }
    const element = (event.target as HTMLElement)
      .closest('[data-edge], [data-index], [data-name]') as HTMLElement | null;
    if (!element) { return; }
    event.preventDefault();
    event.stopPropagation();
    // Arrow keys and Delete go to the selected line.
    this.$wrapper.focus({ preventScroll: true });
    const guides = this.getGuides();
    const lines = this.getNamedLines();
    let target: GridTarget;
    let created = false;
    if (element.dataset.edge) {
      // Starts on the edge (removing) until dragged in.
      this.#guides.push({ edge: element.dataset.edge as GuideEdge, offset: 0 });
      target = { type: 'guide', index: this.#guides.length - 1 };
      created = true;
    } else if (element.dataset.index) {
      target = { type: 'guide', index: Number(element.dataset.index) };
    } else {
      target = { type: 'line', name: element.dataset.name as string };
    }
    this.#gridSelected = target;
    this.#gridDrag = {
      target,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      created,
      removing: created,
      guides,
      lines,
    };
    this.#renderGrid();
    document.addEventListener('pointermove', this.#handleGridPointerMove);
    document.addEventListener('pointerup', this.#handleGridPointerUp);
    document.addEventListener('pointercancel', this.#cancelGridDrag);
  }

  #handleGridPointerMove = (event: PointerEvent) => {
    const drag = this.#gridDrag;
    if (!drag) { return; }
    if (!drag.moved
      && Math.abs(event.clientX - drag.startX) < 3
      && Math.abs(event.clientY - drag.startY) < 3) {
      return;
    }
    drag.moved = true;
    const rect = this.$canvas.getBoundingClientRect();
    const { target } = drag;
    if (target.type === 'guide') {
      const guide = this.#guides[target.index];
      if (!guide) { return; }
      const horizontal = isHorizontalEdge(guide.edge);
      const max = getGuideMax(guide, this.width, this.height);
      const position = pixelToGridLine(
        horizontal ? event.clientY - rect.top : event.clientX - rect.left,
        this.size,
        this.gridSize
      );
      drag.removing = position <= 0 || position >= max;
      guide.offset = getGuideOffset(guide.edge, Math.max(0, Math.min(max, position)), this.width, this.height);
    } else {
      const line = this.#namedLines.find((item) => item.name === target.name);
      if (!line) { return; }
      const position = pixelToGridLine(
        line.vertical ? event.clientX - rect.left : event.clientY - rect.top,
        this.size,
        this.gridSize
      );
      line.value = clampNamedLine(line, position, this.width, this.height);
    }
    this.#renderGrid();
  }

  #handleGridPointerUp = () => {
    const drag = this.#gridDrag;
    if (!drag) { return; }
    this.#endGridDrag();
    const { target } = drag;
    if (target.type === 'line') {
      this.#renderGrid();
      const line = this.#namedLines.find((item) => item.name === target.name);
      const before = drag.lines.find((item) => item.name === target.name);
      if (line && before && line.value !== before.value) {
        this.#dispatchNamedLineChange(line);
      }
      return;
    }
    const guide = this.#guides[target.index];
    if (guide && drag.created && !drag.moved) {
      // Clicking a ruler adds a guide one line in from that edge.
      if (getGuideMax(guide, this.width, this.height) >= 2) {
        guide.offset = 1;
        drag.removing = false;
      }
    }
    // Double-clicking a guide marks it as a slice, or unmarks it. Counted
    // here, not with dblclick: each press draws the guides again.
    const now = performance.now();
    const last = this.#lastGuideClick;
    this.#lastGuideClick = null;
    if (guide && !drag.created && !drag.moved) {
      if (last && last.guide === guide && now - last.time <= GUIDE_DOUBLE_CLICK_MS) {
        if (guide.slice) {
          delete guide.slice;
        } else {
          guide.slice = true;
        }
      } else {
        this.#lastGuideClick = { guide, time: now };
      }
    }
    if (drag.removing) {
      this.#guides.splice(target.index, 1);
      this.#gridSelected = null;
    }
    this.#renderGrid();
    if (JSON.stringify(this.#guides) !== JSON.stringify(drag.guides)) {
      this.#dispatchGuidesChange();
    }
  }

  /**
   * Stop a grid drag, putting lines back where they were.
   */
  #cancelGridDrag = () => {
    const drag = this.#gridDrag;
    if (!drag) { return; }
    this.#endGridDrag();
    this.#guides = drag.guides;
    this.#namedLines = drag.lines;
    if (drag.created) {
      this.#gridSelected = null;
    }
    this.#renderGrid();
  }

  #endGridDrag() {
    this.#gridDrag = null;
    document.removeEventListener('pointermove', this.#handleGridPointerMove);
    document.removeEventListener('pointerup', this.#handleGridPointerUp);
    document.removeEventListener('pointercancel', this.#cancelGridDrag);
  }

  /**
   * Arrow keys move the selected guide or named line, Delete removes a
   * guide, Escape deselects.
   * @returns true when the key was used
   */
  #handleGridKey(event: KeyboardEvent) {
    const selected = this.#gridSelected;
    if (!this.#gridEditing || !selected || this.#gridDrag) { return false; }
    if (event.ctrlKey || event.metaKey || event.altKey) { return false; }
    const step = event.shiftKey ? 10 : 1;
    switch (event.key) {
      case 'ArrowUp':
        this.#nudgeGrid(selected, 0, -step);
        break;
      case 'ArrowDown':
        this.#nudgeGrid(selected, 0, step);
        break;
      case 'ArrowLeft':
        this.#nudgeGrid(selected, -step, 0);
        break;
      case 'ArrowRight':
        this.#nudgeGrid(selected, step, 0);
        break;
      case 'Delete':
      case 'Backspace':
        // Named lines are shared and can't be removed here.
        if (selected.type === 'guide' && this.removeGuide(selected.index)) {
          this.#dispatchGuidesChange();
        }
        break;
      default:
        // Escape ends grid editing, see #handleGridEscape.
        return false;
    }
    // Keep the keys from the page, ex: moving or deleting a frame.
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  #nudgeGrid(target: GridTarget, deltaX: number, deltaY: number) {
    if (target.type === 'line') {
      const line = this.#namedLines.find((item) => item.name === target.name);
      // Left and Right move vertical lines, Up and Down horizontal ones.
      const delta = line?.vertical ? deltaX : deltaY;
      if (!line || delta === 0) { return; }
      const value = clampNamedLine(line, line.value + delta, this.width, this.height);
      if (value === line.value) { return; }
      line.value = value;
      this.#renderGrid();
      this.#dispatchNamedLineChange(line);
      return;
    }
    const guide = this.#guides[target.index];
    if (!guide) { return; }
    const horizontal = isHorizontalEdge(guide.edge);
    const delta = horizontal ? deltaY : deltaX;
    const max = getGuideMax(guide, this.width, this.height);
    if (delta === 0 || max < 2) { return; }
    // Keys never push a guide onto an edge; dragging there removes it.
    const position = Math.max(1, Math.min(max - 1, getGuidePosition(guide, this.width, this.height) + delta));
    const offset = getGuideOffset(guide.edge, position, this.width, this.height);
    if (offset === guide.offset) { return; }
    guide.offset = offset;
    this.#renderGrid();
    this.#dispatchGuidesChange();
  }

  #dispatchGuidesChange() {
    this.dispatchEvent(new CustomEvent('guideschange', {
      detail: { guides: this.getGuides() }
    }));
  }

  #dispatchNamedLineChange(line: NamedLine) {
    this.dispatchEvent(new CustomEvent('namedlinechange', {
      detail: {
        name: line.name,
        value: line.value,
        lines: this.getNamedLines(),
      }
    }));
  }

  /**
   * Cell under the pointer.
   * @param clamp Limit to the canvas
   */
  #getCell(event: MouseEvent, clamp = true): [number, number] {
    const rect = this.$canvas.getBoundingClientRect();
    const totalSize = this.size + this.gridSize;
    const x = Math.floor((event.clientX - rect.left) / totalSize);
    const y = Math.floor((event.clientY - rect.top) / totalSize);
    // A press from outside (see pointerDown()) keeps its cell past the edge.
    if (!clamp || this.#outsidePress) { return [x, y]; }
    return [
      Math.max(0, Math.min(this.width - 1, x)),
      Math.max(0, Math.min(this.height - 1, y)),
    ];
  }

  /**
   * Use the color shown at x, y (topmost visible layer) as the draw color
   * and dispatch `pickcolor`. Empty pixels are ignored.
   */
  #pickColor(x: number, y: number) {
    const color = this.#getDisplayColor(x, y);
    if (color === 0) { return; }
    this.#color = color;
    this.dispatchEvent(new CustomEvent('pickcolor', {
      detail: { color }
    }));
  }

  hasUndo() {
    return this.#undoHistory.length !== 0;
  }

  hasRedo() {
    return this.#redoHistory.length !== 0;
  }

  #inputModePixelSize = 1;
  inputModePixelSize(size = 1) {
    this.#inputModePixelSize = size;
  }

  inputModeStamp(stamp: number[][]) {
    this.#inputStamp = stamp;
    this.#setInputMode(InputMode.Stamp);
    // Clear previous pixel
    this.#clearStampPreview();
  }

  inputModeCursor() {
    this.#setInputMode(InputMode.Cursor);
  }

  inputModeSelectRectangle() {
    this.#setInputMode(InputMode.SelectRectangle);
  }

  inputModeSelectEllipse() {
    this.#setInputMode(InputMode.SelectEllipse);
  }

  inputModeSelectLasso() {
    this.#setInputMode(InputMode.SelectLasso);
  }

  inputModeSelectMagicWand() {
    this.#setInputMode(InputMode.SelectMagicWand);
  }

  inputModePixel() {
    this.#setInputMode(InputMode.Pixel);
  }

  inputModeErase() {
    this.#setInputMode(InputMode.Erase);
  }

  inputModeLine() {
    this.#setInputMode(InputMode.Line);
  }

  inputModeRectangle() {
    this.#setInputMode(InputMode.Rectangle);
  }

  inputModeRectangleOutline() {
    this.#setInputMode(InputMode.RectangleOutline);
  }

  inputModeEllipse() {
    this.#setInputMode(InputMode.Ellipse);
  }

  inputModeEllipseOutline() {
    this.#setInputMode(InputMode.EllipseOutline);
  }

  inputModeFill() {
    this.#setInputMode(InputMode.Fill);
  }

  inputModeEyedropper() {
    this.#setInputMode(InputMode.Eyedropper);
  }

  /**
   * Gradient tool: pressing on the canvas adds a gradient layer (see the
   * `gradientstart` event) and paints its area, or uses the selection as
   * its area. While a gradient layer is edited, see editGradient().
   */
  inputModeGradient() {
    this.#setInputMode(InputMode.Gradient);
  }

  /**
   * Pattern tool: pressing on the canvas adds a pattern layer (see the
   * `patternstart` event) and paints its area, or uses the selection as
   * its area. While a pattern layer is edited, see editPattern().
   */
  inputModePattern() {
    this.#setInputMode(InputMode.Pattern);
  }

  /**
   * The pen: click to add anchors, drag to pull out curve handles, click
   * the first anchor to close the path, Enter or Escape to leave it open.
   * Shift locks segments and handles to the angles pixel art draws
   * cleanly. Clicking the edited path's outline adds an anchor, its open
   * end draws on from it. A finished path dispatches `vectoradd`.
   */
  inputModeVectorPen() {
    this.#setInputMode(InputMode.VectorPen);
  }

  /**
   * Drag a straight line, Shift locks it to horizontal, vertical, 45° or
   * 2:1. Dispatches `vectoradd`.
   */
  inputModeVectorLine() {
    this.#setInputMode(InputMode.VectorLine);
  }

  /**
   * Drag a rectangle, Shift for a square, Alt from its center. Dispatches
   * `vectoradd`.
   */
  inputModeVectorRectangle() {
    this.#setInputMode(InputMode.VectorRectangle);
  }

  /**
   * Drag an ellipse, Shift for a circle, Alt from its center. Dispatches
   * `vectoradd`.
   */
  inputModeVectorEllipse() {
    this.#setInputMode(InputMode.VectorEllipse);
  }

  /**
   * Drag a polygon, Shift for its own proportions, Alt from its center. Draws with
   * the sides set with setVectorOptions(). Dispatches `vectoradd`.
   */
  inputModeVectorPolygon() {
    this.#setInputMode(InputMode.VectorPolygon);
  }

  /**
   * Drag a star, Shift for its own proportions, Alt from its center. Draws with
   * the points and inner radius set with setVectorOptions(). Dispatches
   * `vectoradd`.
   */
  inputModeVectorStar() {
    this.#setInputMode(InputMode.VectorStar);
  }

  /**
   * Drag a gear, Shift for its own proportions, Alt from its center. Draws with the
   * teeth, depth and hole set with setVectorOptions(). Dispatches
   * `vectoradd`.
   */
  inputModeVectorGear() {
    this.#setInputMode(InputMode.VectorGear);
  }

  /**
   * Reference tool: pressing a reference layer's box picks it (see the
   * `selectlayer` event) and drags it; its sides and corners resize it.
   * Never draws. The host adds reference layers, see setLayerReference().
   */
  inputModeReference() {
    this.#setInputMode(InputMode.Reference);
    this.#clearHover();
  }

  /**
   * Flood fill the area of matching color connected (up, down, left,
   * right) to x, y on the active layer. With an active selection only
   * selected pixels are filled, and only when x, y is inside it.
   * @param x X
   * @param y Y
   * @param color Color index, defaults to the active draw color
   * @returns Number of pixels changed
   */
  fill(x: number, y: number, color: number = this.#color) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) { return 0; }
    if (!this.#canEditActiveLayers()) { return 0; }
    const layer = this.#data[this.#layer[0]];
    const startColor = layer[y][x];
    if (startColor === color) { return 0; }
    const hasSelection = this.hasSelection();
    if (hasSelection && this.#selection[y][x] !== 1) { return 0; }
    // Outside the selection counts as a boundary.
    const grid = hasSelection
      ? layer.map((row, rowY) => row.map((value, rowX) => this.#selection[rowY][rowX] === 1 ? value : -1))
      : layer;
    const pixels = getFloodFill(grid, x, y, [startColor]);
    pixels.forEach(([fillX, fillY]) => {
      this.#setPixel(fillX, fillY, color);
    });
    return pixels.length;
  }

  async getJson(options: FileOptions = {}): Promise<File> {
    const file: File = {
      width: this.width,
      height: this.height,
      transparent: this.transparent,
      colors: this.#colors,
      layers: this.#layers,
      data: this.#data
    };
    if (options.history === true) {
      file.undo = this.#undoHistory;
      file.redo = this.#redoHistory;
    }
    // Trim data
    for (let l = 0; l < file.data.length; l++) {
      for (let y = file.data[l].length - 1; y >= 0; y--) {
        if (y >= this.height) {
          file.data[l].pop();
          continue;
        }
        for (let x = file.data[l][y].length - 1; x >= 0; x--) {
          if (x >= this.width) {
            file.data[l][y].pop();
          }
        }
      }
    }
    // Output
    return file;
  }

  async setJson(json: File) {
    if (typeof json !== 'object') {
      return ['json must be type object'];
    }
    const errors: string[] = [];
    // Validate 6 properties exist
    const keys = Object.keys(json);
    const required = ['width', 'height', 'transparent', 'colors', 'layers', 'data'];
    required.forEach((key) => {
      if (!keys.includes(key)) {
        errors.push(`JSON key '${key}' required.`);
      }
    });
    // Set props
    this.width = json.width;
    this.height = json.height;
    this.transparent = json.transparent;
    this.#colors = json.colors;
    this.#layers = json.layers;
    this.#data = json.data;
    if (json.undo) {
      this.#undoHistory = json.undo;
    }
    if (json.redo) {
      this.#redoHistory = json.redo;
    }
    this.#init();
  }

  selectColor(index) {
    this.#color = index;
  }

  getColors() {
    return this.#colors;
  }

  /**
   * Replace the full palette, e.g. to sync an externally-managed palette
   * (a file-level color list) onto this editor. Does not remap existing
   * pixel data; callers are responsible for the new colors lining up with
   * indexes already painted on this editor.
   *
   * Clones `colors` (and each entry) so this editor's palette stays its
   * own array — callers commonly push the same list onto several editors
   * to keep them in sync, and sharing the array by reference would make
   * every one of those editors mutate the same underlying palette.
   * @param colors New palette
   */
  setColors(colors: Color[]) {
    this.#colors = colors.map((color) => [...color] as Color);
    this.#redraw();
    this.#handleColorsChange();
  }

  addColor(r: number, g: number, b: number, a: number) {
    this.#colors.push([r, g, b, a]);
    this.#handleColorsChange();
  }

  /**
   * Remove a color from the palette. Index 0 (the background/empty color)
   * can't be removed. Pixels painted with the removed color become empty
   * (0); pixels painted with a later color shift down to match the new
   * palette indexes.
   * @param index Color index to remove
   */
  removeColor(index: number) {
    if (index <= 0 || index >= this.#colors.length) { return; }
    this.#colors.splice(index, 1);
    this.#data.forEach((layer) => {
      for (let y = 0; y < layer.length; y++) {
        for (let x = 0; x < layer[y].length; x++) {
          const value = layer[y][x];
          if (value === index) {
            layer[y][x] = 0;
          } else if (value > index) {
            layer[y][x] = value - 1;
          }
        }
      }
    });
    if (this.#color === index) {
      this.#color = 0;
    } else if (this.#color > index) {
      this.#color -= 1;
    }
    // Gradients keep drawing what they drew, a removed color transparent.
    const removed = (color: number) => color === index ? -1 : color > index ? color - 1 : color;
    this.#layers.forEach(({ gradient, pattern, vector, reference }) => {
      if (gradient) {
        gradient.stops = remapStops(gradient.stops, removed);
      }
      if (pattern) {
        pattern.tile = remapTile(pattern.tile, removed);
      }
      if (reference) {
        reference.tile = remapTile(reference.tile, removed);
      }
      if (vector) {
        vector.stroke = Math.max(0, removed(vector.stroke));
        vector.fill = Math.max(0, removed(vector.fill));
      }
    });
    this.#redraw();
    this.#handleColorsChange();
  }

  getColor(index) {
    return this.#colors[index];
  }

  setColor(index: number, r: number, g: number, b: number, a: number) {
    this.#colors[index] = [r, g, b, a];
    this.#redraw();
    this.#handleColorsChange();
  }

  /**
   * Reorder a color within the palette. Index 0 (the background/empty
   * color) can't be moved, and nothing can move into index 0. Repaints
   * pixels so they keep showing the same color at its new index.
   * @param startIndex Current color index
   * @param endIndex Target color index
   */
  moveColor(startIndex: number, endIndex: number) {
    if (startIndex === endIndex) { return; }
    if (startIndex <= 0 || endIndex <= 0
      || startIndex >= this.#colors.length || endIndex >= this.#colors.length) {
      return;
    }
    const [moved] = this.#colors.splice(startIndex, 1);
    this.#colors.splice(endIndex, 0, moved);
    const mapIndex = (value: number) => {
      if (value === startIndex) { return endIndex; }
      if (startIndex < endIndex && value > startIndex && value <= endIndex) { return value - 1; }
      if (startIndex > endIndex && value >= endIndex && value < startIndex) { return value + 1; }
      return value;
    };
    this.#data.forEach((layer) => {
      for (let y = 0; y < layer.length; y++) {
        for (let x = 0; x < layer[y].length; x++) {
          layer[y][x] = mapIndex(layer[y][x]);
        }
      }
    });
    this.#color = mapIndex(this.#color);
    this.#layers.forEach(({ gradient, pattern, vector, reference }) => {
      if (gradient) {
        gradient.stops = remapStops(gradient.stops, mapIndex);
      }
      if (pattern) {
        pattern.tile = remapTile(pattern.tile, mapIndex);
      }
      if (reference) {
        reference.tile = remapTile(reference.tile, mapIndex);
      }
      if (vector) {
        vector.stroke = mapIndex(vector.stroke);
        vector.fill = mapIndex(vector.fill);
      }
    });
    this.#redraw();
    this.#handleColorsChange();
  }

  #handleColorsChange() {
    this.dispatchEvent(new CustomEvent('colorschange', {
      detail: { colors: this.#colors }
    }));
  }

  getColorAt(x: number, y: number) {
    return this.#export[y]?.[x] ?? 0;
  }

  /**
   * Instead of returning all colors only include
   * the currently used colors.
   */
  getActiveColors(): Color[] {
    // Index 0 is the empty pixel and is never included
    const used = new Set<number>();
    for (const layer of this.#data) {
      getGridColorIndexes(layer).forEach((index) => used.add(index));
    }
    return [...used]
      .sort((a, b) => a - b)
      .filter((index) => index < this.#colors.length)
      .map((index) => this.#colors[index]);
  }

  /**
   * Index of the topmost visible layer with a pixel at x, y, null when
   * none has one (or x, y is off the canvas). Hidden layers are skipped.
   * @param x x
   * @param y y
   */
  getLayerAt(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) { return null; }
    for (let i = this.#data.length - 1; i >= 0; i--) {
      if (!this.#isLayerVisible(i)) { continue; }
      if (this.#data[i][y]?.[x] && this.#clipShows(i, x, y, (base) => this.#isLayerVisible(base))) {
        return i;
      }
    }
    return null;
  }

  getLayers() {
    return this.#data.map((data, index) => index);
  }

  selectLayers(indexes: number[]) {
    this.#layer = indexes;
  }

  addLayer({ name, type, ...optional }: AddLayerOptions) {
    this.#data.push(fillGrid(this.width, this.height));
    this.#layers.push({
      name,
      type,
      // `exclude` means "exclude from export"; invert it, don't pass it
      // straight through, or every layer a caller explicitly includes
      // (exclude: false) ends up marked excluded.
      export: !(optional.exclude ?? false),
      locked: optional.locked ?? false,
      // Same inversion as `exclude`: `hidden: false` means visible.
      visible: !(optional.hidden ?? false),
      opacity: optional.opacity ?? 1,
      ...(optional.clip ? { clip: true } : {}),
      ...(type === 'gradient' ? { gradient: this.#toGradientState(optional.gradient) } : {}),
      ...(type === 'pattern' ? { pattern: this.#toPatternState(optional.pattern) } : {}),
      ...(type === 'vector' ? { vector: normalizeVector(optional.vector) } : {}),
      ...(type === 'reference' ? { reference: normalizeReference(optional.reference ?? {}) } : {}),
    });
    if (type === 'gradient' || type === 'pattern') {
      this.#renderFill(this.#layers.length - 1);
      return;
    }
    if (type === 'vector') {
      this.#renderVector(this.#layers.length - 1);
      return;
    }
    if (type === 'reference') {
      this.#renderReference(this.#layers.length - 1);
      return;
    }
    // short hand for initial data: `data` is this new layer's own color
    // group list (getData()'s per-layer shape), applied at its real index
    // — not routed through setData(), whose indexing is relative to the
    // layers passed in that call, not this layer's actual position.
    if (optional.data) {
      this.#setLayerData(this.#layers.length - 1, optional.data);
    }
  }

  #setLayerData(layerIndex: number, layerColorGroups: { color: number; path: string }[]) {
    const { type } = this.#layers[layerIndex];
    switch (type) {
      case 'pixel':
        layerColorGroups.forEach(({ color, path }) => {
          const temp = maskToBitmap(path, this.width, this.height);
          temp.forEach((tempY, y) => {
            tempY.forEach((tempX, x) => {
              if (tempX !== 0) {
                this.#setPixel(x, y, color, [layerIndex]);
              }
            });
          });
        });
        break;
      case 'reference':
      case 'gradient':
      case 'pattern':
      case 'vector':
        // Drawn from its settings, see setLayerGradient(),
        // setLayerPattern(), setLayerVector() and setLayerReference().
        break;
      default:
        throw new Error(`unknown type ${type}`);
    }
  }

  /**
   * Replace a layer's pixels. Takes one layer's entry from getData() (its
   * list of color groups) and only repaints cells that change, so it is
   * cheap enough for undo/redo.
   * @param index Layer index
   * @param layerColorGroups Color groups, ex: `[{ color: 1, path: 'M0 0h1v1h-1z' }]`
   */
  setLayerData(index: number, layerColorGroups: { color: number; path: string }[]) {
    const layer = this.#data[index];
    const type = this.#layers[index]?.type;
    // Gradient, pattern and vector pixels are drawn from their settings.
    if (!layer || type === 'reference' || type === 'gradient' || type === 'pattern' || type === 'vector') { return; }
    const grid = fillGrid(this.width, this.height);
    layerColorGroups.forEach(({ color, path }) => {
      maskToBitmap(path, this.width, this.height).forEach((row, y) => {
        row.forEach((value, x) => {
          if (value !== 0) {
            grid[y][x] = color;
          }
        });
      });
    });
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (layer[y][x] !== grid[y][x]) {
          this.#setPixel(x, y, grid[y][x], [index]);
        }
      }
    }
  }

  /**
   * Remove layer. Pixel data and layer properties are removed together
   * and the active layer selection is shifted to match.
   * @param index Layer index to remove
   */
  removeLayer(index: number) {
    if (index < 0 || index >= this.#data.length) { return; }
    this.#data.splice(index, 1);
    this.#layers.splice(index, 1);
    this.#layer = this.#layer
      .filter((layer) => layer !== index)
      .map((layer) => layer > index ? layer - 1 : layer);
    if (this.#layer.length === 0) {
      this.#layer = [Math.max(0, Math.min(index, this.#data.length - 1))];
    }
    if (this.#fillLayer && !this.#layers.includes(this.#fillLayer)) {
      this.#editFill(null);
    }
    if (this.#vectorLayer && !this.#layers.includes(this.#vectorLayer)) {
      this.#editVectorLayer(null);
    }
    if (this.#referenceLayer && !this.#layers.includes(this.#referenceLayer)) {
      this.#editReferenceLayer(null);
    }
    if (this.#vectorDraft?.target && !this.#layers.includes(this.#vectorDraft.target)) {
      this.#vectorDraft = null;
      this.#clearShapePreview();
      this.#renderVectorEdit();
    }
    this.#redraw();
  }

  /**
   * Reorder a layer. Index 0 is the bottom layer. The active layer
   * selection follows the layers it pointed to.
   * @param startIndex Current layer index
   * @param endIndex Target layer index
   */
  moveLayer(startIndex: number, endIndex: number) {
    if (startIndex === endIndex) { return; }
    if (startIndex < 0 || endIndex < 0
      || startIndex >= this.#data.length || endIndex >= this.#data.length) {
      return;
    }
    const [data] = this.#data.splice(startIndex, 1);
    this.#data.splice(endIndex, 0, data);
    const [layer] = this.#layers.splice(startIndex, 1);
    this.#layers.splice(endIndex, 0, layer);
    const mapIndex = (value: number) => {
      if (value === startIndex) { return endIndex; }
      if (startIndex < endIndex && value > startIndex && value <= endIndex) { return value - 1; }
      if (startIndex > endIndex && value >= endIndex && value < startIndex) { return value + 1; }
      return value;
    };
    this.#layer = this.#layer.map(mapIndex);
    this.#redraw();
  }

  /**
   * Get a layer's properties, in the same shape `addLayer` accepts.
   * @param index Layer index
   */
  getLayer(index: number) {
    const layer = this.#layers[index];
    if (!layer) { return null; }
    return {
      name: layer.name,
      type: layer.type,
      exclude: !layer.export,
      locked: layer.locked,
      hidden: !layer.visible,
      opacity: layer.opacity,
      clip: !!layer.clip,
      ...(layer.gradient ? { gradient: this.getLayerGradient(index) as GradientLayer } : {}),
      ...(layer.pattern ? { pattern: this.getLayerPattern(index) as PatternLayer } : {}),
      ...(layer.vector ? { vector: this.getLayerVector(index) as Vector } : {}),
    };
  }

  /**
   * Update a layer's properties. Changing `hidden` or `exclude` repaints
   * the canvas and the cached export.
   * @param index Layer index
   * @param options Properties to change
   */
  updateLayer(index: number, options: Partial<Omit<AddLayerOptions, 'type' | 'data'>>) {
    const layer = this.#layers[index];
    if (!layer) { return; }
    let repaint = false;
    if (options.name !== undefined) {
      layer.name = options.name;
    }
    if (options.locked !== undefined) {
      layer.locked = options.locked;
    }
    if (options.opacity !== undefined) {
      layer.opacity = options.opacity;
    }
    if (options.hidden !== undefined && layer.visible !== !options.hidden) {
      layer.visible = !options.hidden;
      repaint = true;
    }
    if (options.exclude !== undefined && layer.export !== !options.exclude) {
      layer.export = !options.exclude;
      repaint = true;
    }
    if (options.clip !== undefined && !!layer.clip !== options.clip) {
      if (options.clip) { layer.clip = true; } else { delete layer.clip; }
      repaint = true;
    }
    if (repaint) {
      this.#redraw();
    }
  }

  /**
   * Outline.
   */
  outline(include: number[] = []) {
    const pixels = getOutline(this.#data[this.#layer[0]], true, include);
    pixels.forEach(([x, y]) => {
      this.#setPixel(x, y, this.#color);
    });
  }

  /**
   * Glow.
   */
  glow(include: number[] = []) {
    const pixels = getOutline(this.#data[this.#layer[0]], false, include);
    pixels.forEach(([x, y]) => {
      this.#setPixel(x, y, this.#color);
    });
  }

  /**
   * Draw pixel.
   * @param grid 2d grid of colors
   * @param layer Layer to apply the pixel.
   */
  drawGrid(grid: number[][], layer = this.#layer) {
    grid.forEach((row, y) => {
      row.forEach((color, x) => {
        this.#setPixel(x, y, color, layer);
      });
    })
  }

  /**
   * Draw a single pixel.
   */
  drawPixel(x: number, y: number, color: number, layer = this.#layer) {
    this.#setPixel(x, y, color, layer);
  }

  // todo: add other draw commands

  /**
   * Flatten layers, always merges to lowest layer
   * Note 0 is the lowest layer.
   */
  flattenLayers(indexes: number[]) {
    // ${x},${y} = [x, y, color]
    const changedPixels = new Map<string, number[]>();
    //this.#data[index]
    // Update preview
  }

  getLayerColorIndexes(layerIndex = this.#layer[0]) {
    return getGridColorIndexes(this.#data[layerIndex]).sort();
  }

  /**
   * Every unique color gets a path
   */
  #getLayerPaths() {
    return this.#data.map((layer, layerIndex) => {
      const colors = this.getLayerColorIndexes(layerIndex);
      const paths = bitmaskToPath(layer, {
        scale: 1,
        include: colors.map((color) => ([color])),
      });
      return colors.map((color, i) => {
        return [color, paths[i]];
      });
    });
  }

  getLayerPaths() {
    return this.#getLayerPaths() as any;
  }

  /**
   * Save schema for `data`.
   */
  getData() {
    return this.#layers.map((layer, layerIndex) => {
      switch (layer.type) {
        case 'pixel':
        case 'gradient':
        case 'pattern':
        case 'vector':
        case 'reference':
          const colors = this.getLayerColorIndexes(layerIndex);
          return colors.map((color) => {
            return {
              color,
              path: bitmaskToPath(this.#data[layerIndex], {
                scale: 1,
                include: [[color]]
              })[0],
            };
          });
        default:
          throw new Error('Not implemented');
      }
    });
  }

  /**
   * Set data. Mirrors getData()'s shape exactly: `data[layerIndex]` is the
   * full list of color groups for that layer (one entry per distinct color
   * used on it), not a single {color, path}. A layer can use more than one
   * color, and treating `data[i]` as "the i-th layer's one color" instead
   * of "layer i's color list" misreads every color past the first as
   * belonging to a different layer — silently painting it onto whichever
   * other layer happens to sit at that index, or throwing if none does.
   */
  setData(data: any[]) {
    data.forEach((layerColorGroups, layerIndex) => {
      this.#setLayerData(layerIndex, layerColorGroups);
    });
  }

  getExport() {
    return this.#export;
  }

  getExportPath() {
    return bitmaskToPath(this.#export, { scale: 1 });
  }

  /**
   * Include metadata.
   */
  getExportCanvas(options: Export = {}) {
    const canvas = document.createElement('canvas') as HTMLCanvasElement;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    const scale = options.scale ?? 1;
    const offsetX = options.x ?? 0;
    const offsetY = options.y ?? 0;
    canvas.width = (options.width ?? this.width) * scale;
    canvas.height = (options.height ?? this.height) * scale;
    const rows = options.height ?? this.#export.length;
    const columns = options.width ?? this.#export[0].length;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const relativeX = x + offsetX;
        const relativeY = y + offsetY;
        const color = this.#export[relativeY][relativeX];
        const [ r, g, b, a ] = this.#colors[color];
        context.fillStyle = `rgba(${r},${g},${b},${a})`;
        context.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    return canvas;
  }

  async #getExportPng(options: Export = {}) {
    return new Promise<Blob>((resolve, reject) => {
      this.getExportCanvas(options).toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject();
        }
      }, 'image/png');
    });
  }

  async getExportPng(options: Export = {}, meta: any = null) {
    const blob = await this.#getExportPng(options);
    if (meta) {
      const arrayBuffer = await blob.arrayBuffer();
      const file = new Uint8Array(arrayBuffer);
      const data = { tEXt: meta };
      const blobWithMeta = writeMetadata(file, data);
      return blobWithMeta.buffer;
    } else {
      return blob;
    }
  }

  async getSelectionPng(options: Export = {}, meta: any = null) {
    const xList: number[] = [];
    const yList: number[] = [];
    this.#selectionPixels.forEach(([x, y]) => {
      xList.push(x);
      yList.push(y);
    });
    let minX = Math.min(...xList),
      minY = Math.min(...yList),
      maxX = Math.max(...xList),
      maxY = Math.max(...yList);
    return await this.getExportPng({
      ...options,
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    }, meta);
  }

  /**
   * Move selection. Only move changed pixels.
   * @param x X
   * @param y Y
   */
  moveSelection(x: number, y: number) {
    if (!this.hasSelection()) { return false; }
    return this.#transform(() => translateMap(x, y));
  }
}

export { InputMode } from './utils/inputMode';
export { LayerType } from './utils/constants';
