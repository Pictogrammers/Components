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
  getGuideMax,
  getGuideOffset,
  getGuidePosition,
  isHorizontalEdge,
  normalizeGuides,
  normalizeNamedLines,
  pixelToGridLine,
} from './utils/gridGuides';

export type { Guide, GuideEdge, NamedLine } from './utils/gridGuides';

export type Symmetry = 'none' | 'horizontal' | 'vertical' | 'both';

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
  type: 'pixel' | 'reference'
  visible: boolean
  locked: boolean
  opacity: number
  export: boolean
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
  opacity?: number
  data?: any[]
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
  @Part() $preview: HTMLCanvasElement;
  @Part() $selection: SVGSVGElement;
  @Part() $selectionPath: SVGPathElement;
  @Part() $selectionPathPreview: SVGPathElement;
  @Part() $symmetryPath: SVGPathElement;
  @Part() $grid: HTMLDivElement;

  // Internal State
  #symmetry: Symmetry = 'none';
  // Grid lines, see setGuides() / setNamedLines().
  #guides: Guide[] = [];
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

  connectedCallback() {
    if (this.#wired) { return; }
    // Init
    const context = this.$canvas.getContext('2d');
    const editBaseContext = this.$editBase.getContext('2d');
    const previewContext = this.$preview.getContext('2d');
    if (context === null || editBaseContext === null || previewContext === null) { return; }
    this.#context = context;
    this.#editBaseContext = editBaseContext;
    this.#previewContext = previewContext;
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
    if (!this.$selectionPathPreview.classList.contains('hide')) {
      this.$selectionPathPreview.setAttribute('d', this.#selectionPathData(this.#selectionPreview));
    }
    // A preview being shown is drawn again by the next pointer move.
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
  }

  #isLayerVisible(layerIndex: number) {
    // Layers without metadata (e.g. applyTemplate) are always visible.
    return this.#layers[layerIndex]?.visible !== false;
  }

  /**
   * Color index shown on screen at x, y: topmost visible non-empty layer.
   */
  #getDisplayColor(x: number, y: number) {
    for (let l = this.#data.length - 1; l >= 0; l--) {
      if (!this.#isLayerVisible(l)) { continue; }
      const color = this.#data[l][y][x];
      if (color !== 0) {
        return color;
      }
    }
    return 0;
  }

  /**
   * Active layers can only be drawn on when they exist, are visible and
   * are not locked.
   */
  #canEditActiveLayers() {
    if (this.#data.length === 0) { return false; }
    return this.#layer.every((index) => {
      if (index < 0 || index >= this.#data.length) { return false; }
      const layer = this.#layers[index];
      return !layer || (layer.visible !== false && !layer.locked);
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
      if (this.#data[layer][y][x] !== 0) {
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
    this.#isShift = true;
    switch (event.key) {
      case ' ':
        // stop page scroll
        event.preventDefault();
        break;
      case 'Escape':
        // Not when it just ended grid editing.
        if (!event.defaultPrevented && this.hasSelection()) {
          this.clearSelection();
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
    if (event.buttons !== 1 && event.buttons !== 32) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (this.#data.length === 0) { return; }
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
    if (newX === this.#x && newY === this.#y) { return; }
    if (newX >= this.width) { newX = this.width - 1; }
    if (newY >= this.height) { newY = this.height - 1; }
    this.#isPressed = true;
    this.#pointerId = event.pointerId;
    this.#isErasing = this.#inputMode === InputMode.Erase || event.buttons === 32;
    this.#startColor = this.#data[this.#layer[0]][newY][newX];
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
        this.#paint(newX, newY, color);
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
        case InputMode.Pixel:
        case InputMode.Erase:
          for (var point of points) {
            this.#paint(point[0], point[1], color);
          }
          break;
        case InputMode.Stamp:
          for (var point of points) {
            this.#inputStamp.forEach((arr) => {
              this.#paint(point[0] + arr[0], point[1] + arr[1], color);
            });
          }
          break;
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
   * from the top, ex: `{ name: 'baseline', label: 'Baseline', value: 10 }`.
   * Doesn't dispatch `namedlinechange`.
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
      element.dataset.index = `${index}`;
      element.style[horizontal ? 'top' : 'left'] = gridLineToCss(Math.max(0, Math.min(max, position)));
      if (editing) {
        // Its offset from its edge, past the right (or bottom) ruler.
        const offset = document.createElement('span');
        offset.className = 'offset';
        offset.textContent = `${guide.offset}`;
        offset.title = `${guide.offset} from the ${guide.edge} edge. Drag, or select and use the arrow keys.`;
        element.append(offset);
      }
      children.push(element);
    });
    const side = this.#namedLineSide === 'auto' ? this.#autoLineSide : this.#namedLineSide;
    this.#namedLines.forEach((line) => {
      if (line.value < 0 || line.value > this.height) { return; }
      const element = document.createElement('div');
      element.className = `line ${side}`;
      element.classList.toggle('selected', this.#isGridSelected({ type: 'line', name: line.name }));
      element.dataset.name = line.name;
      element.style.top = gridLineToCss(line.value);
      if (line.color) {
        element.style.setProperty('--pg-line-color', line.color);
      }
      if (editing) {
        const handle = document.createElement('div');
        handle.className = 'handle';
        handle.title = `${line.label}: ${line.value}. Drag, or select and use the arrow keys.`;
        const triangle = document.createElement('span');
        triangle.className = 'triangle';
        const label = document.createElement('span');
        label.className = 'label';
        label.textContent = line.label ?? line.name;
        const value = document.createElement('span');
        value.className = 'value';
        value.textContent = `${line.value}`;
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
   * @param fitSide Also pick the side with room for them (auto)
   */
  #layoutNamedLineHandles(fitSide: boolean) {
    const gap = 2;
    const items = (Array.from(this.$grid.querySelectorAll('.line')) as HTMLElement[])
      .map((line) => {
        const handle = line.querySelector('.handle');
        if (!handle) { return null; }
        const { top, bottom, width } = handle.getBoundingClientRect();
        return { line, top, bottom, width };
      })
      .filter((item): item is { line: HTMLElement, top: number, bottom: number, width: number } => item !== null)
      .sort((a, b) => (a.top + a.bottom) - (b.top + b.bottom));
    if (!items.length) { return; }
    // Columns out from the canvas: each takes the first one it clears.
    const columns: { bottom: number, width: number }[] = [];
    const placed = items.map((item) => {
      let index = columns.findIndex((column) => column.bottom + gap <= item.top);
      if (index === -1) {
        columns.push({ bottom: -Infinity, width: 0 });
        index = columns.length - 1;
      }
      columns[index].bottom = item.bottom;
      columns[index].width = Math.max(columns[index].width, item.width);
      return index;
    });
    const offsets: number[] = [];
    let total = 0;
    columns.forEach((column) => {
      offsets.push(total);
      total += column.width + gap;
    });
    items.forEach((item, i) => {
      item.line.style.setProperty('--pg-handle-offset', `${offsets[placed[i]]}px`);
    });
    if (fitSide) {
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
    this.$grid.querySelectorAll('.line').forEach((line) => {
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
      const position = pixelToGridLine(event.clientY - rect.top, this.size, this.gridSize);
      line.value = Math.max(0, Math.min(this.height, position));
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
      if (!line || deltaY === 0) { return; }
      const value = Math.max(0, Math.min(this.height, line.value + deltaY));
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
    if (!clamp) { return [x, y]; }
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
    this.#inputMode = InputMode.Stamp;
    // Clear previous pixel
    this.#clearStampPreview();
  }

  inputModeCursor() {
    this.#inputMode = InputMode.Cursor;
  }

  inputModeSelectRectangle() {
    this.#inputMode = InputMode.SelectRectangle;
  }

  inputModeSelectEllipse() {
    this.#inputMode = InputMode.SelectEllipse;
  }

  inputModeSelectLasso() {
    this.#inputMode = InputMode.SelectLasso;
  }

  inputModeSelectMagicWand() {
    this.#inputMode = InputMode.SelectMagicWand;
  }

  inputModePixel() {
    this.#inputMode = InputMode.Pixel;
  }

  inputModeErase() {
    this.#inputMode = InputMode.Erase;
  }

  inputModeLine() {
    this.#inputMode = InputMode.Line;
  }

  inputModeRectangle() {
    this.#inputMode = InputMode.Rectangle;
  }

  inputModeRectangleOutline() {
    this.#inputMode = InputMode.RectangleOutline;
  }

  inputModeEllipse() {
    this.#inputMode = InputMode.Ellipse;
  }

  inputModeEllipseOutline() {
    this.#inputMode = InputMode.EllipseOutline;
  }

  inputModeFill() {
    this.#inputMode = InputMode.Fill;
  }

  inputModeEyedropper() {
    this.#inputMode = InputMode.Eyedropper;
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
    this.#redraw();
    this.#handleColorsChange();
  }

  #handleColorsChange() {
    this.dispatchEvent(new CustomEvent('colorschange', {
      detail: { colors: this.#colors }
    }));
  }

  getColorAt(x: number, y: number) {
    return this.#export[y][x];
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
   * Get layer index with first valid color.
   * @param x x
   * @param y y
   */
  getLayerAt(x: number, y: number) {
    for (let i = this.#data.length - 1; i >= 0; i--) {
      const layer = this.#data[i];
      if (layer[y][x] !== 0) {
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
    });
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
        console.log('reference', layerColorGroups);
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
    if (!layer || this.#layers[index]?.type === 'reference') { return; }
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
        case 'reference':
          return { "id": "uuid", "position": [0, 0] }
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
