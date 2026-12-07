import { Component, Prop, Part, normalizeInt, normalizeBoolean } from '@pictogrammers/element';

import template from './inputPixelEditor.html';
import style from './inputPixelEditor.css';
import { InputMode } from './utils/inputMode';
import cloneGrid from './utils/cloneGrid';
import getEllipsePixels from './utils/getEllipsePixels';
import getEllipseOutlinePixels from './utils/getEllipseOutlinePixels';
import { WHITE, Pixel } from './utils/constants';
import getLinePixels from './utils/getLinePixels';
import getRectanglePixels from './utils/getRectanglePixels';
import getLassoPixels from './utils/getLassoPixels';
import getRectangleOutlinePixels from './utils/getRectangleOutlinePixels';
import fillGrid from './utils/fillGrid';
import iterateGrid from './utils/interateGrid';
import bitmaskToPath from './utils/bitmapToMask';
import createLayer from './utils/createLayer';
import diffGrid from './utils/diffGrid';
import { getGuides } from './utils/getGuides';
import { getOutline } from './utils/getOutline';
import { getGridColorIndexes } from './utils/getGridColorIndexes';
import { getFloodFill } from './utils/getFloodFill';
import { readMetadata, textEncode, writeMetadata } from './utils/pngMetadata';
import { canvasToPngBuffer } from './utils/canvasToPngBuffer';
import { blobToImage } from './utils/blobToImage';
import { diffLeftMapPixels } from './utils/diffMap';
import { maskToBitmap } from './utils/maskToBitmap';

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

function toColor([r, g, b, a]: Color) {
  return `rgba(${r}, ${g}, ${b}, ${a})`;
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
  @Part() $selection: SVGSVGElement;
  @Part() $selectionPath: SVGPathElement;
  @Part() $selectionPathPreview: SVGPathElement;

  // Internal State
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
  // Color index currently painted on screen per cell (topmost visible
  // layer). Lets #redraw skip cells that were and still are blank.
  #display: number[][] = [];
  #grid: Grid = { vertical: [], horizontal: [] };
  #undoHistory: History[] = [];
  #redoHistory: History[] = [];
  #context: CanvasRenderingContext2D;
  #color: number = 1;
  #colors: Color[] = [
    [0, 0, 0, 0],
    [0, 0, 0, 1],
  ];
  #baseLayer: HTMLCanvasElement;
  #baseLayerContext: CanvasRenderingContext2D;
  #editLayer: HTMLCanvasElement;
  #editLayerContext: CanvasRenderingContext2D;
  #noEditLayer: HTMLCanvasElement;
  #noEditLayerContext: CanvasRenderingContext2D;
  #previewLayer: HTMLCanvasElement;
  #previewLayerContext: CanvasRenderingContext2D;

  connectedCallback() {
    // Init
    const context = this.$canvas.getContext('2d');
    if (context === null) { return; }
    this.#context = context;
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

  render(changes) {
    if (changes.width || changes.height || changes.size || changes.transparent) {
      this.#init();
    }
  }

  #reset = true;
  #init() {
    const totalSize = this.size + this.gridSize;
    const actualWidth = this.width * totalSize - this.gridSize;
    const actualHeight = this.height * totalSize - this.gridSize;
    this.$canvas.width = actualWidth;
    this.$canvas.height = actualHeight;
    this.#context.clearRect(0, 0, actualWidth, actualHeight);
    [this.#baseLayer, this.#baseLayerContext] = createLayer(actualWidth, actualHeight);
    [this.#editLayer, this.#editLayerContext] = createLayer(actualWidth, actualHeight);
    [this.#noEditLayer, this.#noEditLayerContext] = createLayer(actualWidth, actualHeight);
    [this.#previewLayer, this.#previewLayerContext] = createLayer(actualWidth, actualHeight);
    if (this.transparent) {
      for (let y = 0; y < this.height; y++) {
        for (let x = 0; x < this.width; x++) {
          this.#baseLayerContext.fillStyle = WHITE;
          this.#baseLayerContext.fillRect(x * totalSize, y * totalSize, this.size + 1, this.size + 1);
          this.#baseLayerContext.fillStyle = '#DDD';
          this.#baseLayerContext.fillRect(x * totalSize + Math.ceil(this.size / 2), y * totalSize, Math.floor(this.size / 2), Math.floor(this.size / 2));
          this.#baseLayerContext.fillRect(x * totalSize, y * totalSize + Math.floor(this.size / 2), Math.ceil(this.size / 2), Math.ceil(this.size / 2));
        }
      }
    } else {
      this.#baseLayerContext.clearRect(0, 0, actualWidth, actualHeight);
    }
    this.$selection.setAttribute('viewBox', `0 0 ${this.width * this.size} ${this.height * this.size}`);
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
      this.#display = fillGrid(this.width, this.height);
      this.#selectionPreview = fillGrid(this.width, this.height);
      this.#selection = fillGrid(this.width, this.height);
      this.#reset = false;
      this.#undoHistory = [];
      this.#redoHistory = [];
    } else {
      this.#redraw();
    }
    this.#updateGrid();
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
    this.#resizeGrid(this.#display, this.width, this.height);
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

    // Repaint every cell showing (or about to show) a color: the topmost
    // visible layer wins. Cells blank both before and after are skipped,
    // which keeps the common case cheap since #drawCell does real canvas
    // work per call. Cells that were painted but are now blank (removed
    // color, hidden layer, removed layer) still get cleared to background.
    let exportChanged = false;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.#getDisplayColor(x, y) !== 0 || this.#display[y][x] !== 0) {
          this.#drawCell(x, y);
        }
        if (this.#updateExport(x, y)) {
          exportChanged = true;
        }
      }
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
    this.$selectionPathPreview.setAttribute('d', bitmaskToPath(this.#selectionPreview, { scale: this.size })[0]);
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
   * visible pixel above it.
   */
  #drawCell(x: number, y: number) {
    const color = this.#getDisplayColor(x, y);
    this.#display[y][x] = color;
    const [, , , alpha] = this.#colors[color] ?? [0, 0, 0, 0];
    const totalSize = this.size + this.gridSize;
    // Edit Layer
    this.#context.clearRect(x * totalSize, y * totalSize, this.size, this.size);
    this.#editLayerContext.clearRect(x * totalSize, y * totalSize, this.size, this.size);
    this.#noEditLayerContext.clearRect(x * totalSize, y * totalSize, this.size, this.size);
    // Edit layer
    if (alpha !== 0) {
      this.#editLayerContext.fillStyle = WHITE;
      this.#editLayerContext.fillRect(
        x * totalSize - (this.gridSize) + 1,
        y * totalSize - (this.gridSize) + 1,
        this.size + (this.gridSize * 2) - 2,
        this.size + (this.gridSize * 2) - 2
      );
      this.#editLayerContext.fillStyle = toColor(this.#colors[color]);
      this.#editLayerContext.fillRect(x * totalSize + 1, y * totalSize + 1, this.size - 2, this.size - 2);
    }
    // No Edit layer
    if (alpha !== 0) {
      this.#noEditLayerContext.fillStyle = toColor(this.#colors[color]);
      this.#noEditLayerContext.fillRect(x * totalSize, y * totalSize, this.size, this.size);
    }
    // base layer to main canvas
    this.#context.drawImage(
      this.#baseLayer,
      x * totalSize, y * totalSize, this.size + 2, this.size + 2,
      x * totalSize, y * totalSize, this.size + 2, this.size + 2
    );
    // editing layer to main canvas
    this.#context.drawImage(
      this.#isEditing ? this.#editLayer : this.#noEditLayer,
      x * totalSize, y * totalSize, this.size + 2, this.size + 2,
      x * totalSize, y * totalSize, this.size + 2, this.size + 2
    );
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
   * @returns true when the cached export color changed
   */
  #updateExport(x: number, y: number) {
    let color = 0;
    let layers = this.getExportLayerIndexes();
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

  #setPreview(pixels: Pixel[], previousX: number, previousY: number) {
    const totalSize = this.size + this.gridSize;
    const actualWidth = this.width * totalSize - this.gridSize;
    const actualHeight = this.height * totalSize - this.gridSize;
    const { minX, maxX, minY, maxY } = pixels.reduce((previous, current) => {
      return {
        minX: Math.min(previous.minX, current.x, previousX),
        maxX: Math.max(previous.maxX, current.x, previousX),
        minY: Math.min(previous.minY, current.y, previousY),
        maxY: Math.max(previous.maxY, current.y, previousY)
      };
    }, { minX: this.width, maxX: 0, minY: this.height, maxY: 0 });
    const x = minX * totalSize;
    const y = minY * totalSize;
    const width = (maxX - minX + 1) * totalSize;
    const height = (maxY - minY + 1) * totalSize;
    this.#context.clearRect(x, y, width, height);
    // base layer to main canvas
    this.#context.drawImage(
      this.#baseLayer,
      x, y, width, height,
      x, y, width, height
    );
    // edit to main canvas
    this.#context.drawImage(
      this.#editLayer,
      x, y, width, height,
      x, y, width, height
    );
    // preview layer
    this.#previewLayerContext.clearRect(0, 0, actualWidth, actualHeight);
    const center = this.size / 2;
    const outerRadius = Math.max(1, this.size * 0.3);
    const innerRadius = Math.max(0.5, outerRadius - 1);
    pixels.forEach(({ x, y }) => {
      this.#previewLayerContext.fillStyle = WHITE;
      this.#previewLayerContext.beginPath();
      this.#previewLayerContext.arc(x * totalSize + center, y * totalSize + center, outerRadius, 0, 2 * Math.PI);
      this.#previewLayerContext.closePath();
      this.#previewLayerContext.fill();
      this.#previewLayerContext.fillStyle = '#1B79C8';
      this.#previewLayerContext.beginPath();
      this.#previewLayerContext.arc(x * totalSize + center, y * totalSize + center, innerRadius, 0, 2 * Math.PI);
      this.#previewLayerContext.closePath();
      this.#previewLayerContext.fill();
    });
    // preview layer to main canvas
    this.#context.drawImage(
      this.#previewLayer,
      x, y, width, height,
      x, y, width, height
    );
    // Debug
    this.dispatchEvent(new CustomEvent('debug', {
      detail: {
        x,
        y,
        width,
        height,
        canvas: this.$canvas,
        context: this.#context,
        editLayer: this.#editLayer,
        noEditLayer: this.#noEditLayer,
        baseLayer: this.#baseLayer,
        previewLayer: this.#previewLayer
      }
    }));
  }

  #previousPreviewRect = { x: 0, y: 0, width: 1, height: 1 };
  #clearStampPreview() {
    const { x, y, width, height } = this.#previousPreviewRect;
    this.#context.clearRect(x, y, width, height);
    // base layer to main canvas
    this.#context.drawImage(
      this.#baseLayer,
      x, y, width, height,
      x, y, width, height
    );
    // edit to main canvas
    this.#context.drawImage(
      this.#noEditLayer,
      x, y, width, height,
      x, y, width, height
    );
  }

  #setStampPreview(pixels: Pixel[], centerX: number, centerY: number, previousX: number, previousY: number) {
    const totalSize = this.size + this.gridSize;
    const { minX, maxX, minY, maxY } = pixels.reduce((previous, current) => {
      return {
        minX: Math.min(previous.minX, current.x, previousX),
        maxX: Math.max(previous.maxX, current.x, previousX),
        minY: Math.min(previous.minY, current.y, previousY),
        maxY: Math.max(previous.maxY, current.y, previousY)
      };
    }, { minX: this.width, maxX: 0, minY: this.height, maxY: 0 });
    const offsetX = previousX - centerX;
    const offsetY = previousY - centerY;
    const x = offsetX < 0 ? (minX + offsetX) * totalSize : minX * totalSize;
    const y = offsetY < 0 ? (minY + offsetY) * totalSize : minY * totalSize;
    const width = (maxX - minX + 1 + Math.abs(offsetX)) * totalSize;
    const height = (maxY - minY + 1 + Math.abs(offsetY)) * totalSize;
    this.#context.clearRect(x, y, width, height);
    // base layer to main canvas
    this.#context.drawImage(
      this.#baseLayer,
      x, y, width, height,
      x, y, width, height
    );
    // edit to main canvas
    this.#context.drawImage(
      this.#editLayer,
      x, y, width, height,
      x, y, width, height
    );
    // preview layer
    this.#previewLayerContext.clearRect(x, y, width, height);
    pixels.forEach(({ x, y }) => {
      this.#previewLayerContext.fillStyle = '#1B79C8';
      this.#previewLayerContext.fillRect(x * totalSize + 2, y * totalSize + 2, this.size - 4, this.size - 4);
    });
    this.#context.drawImage(
      this.#previewLayer,
      x, y, width, height,
      x, y, width, height
    );
    // Store to clear
    this.#previousPreviewRect = { x, y, width, height };
    // Debug
    this.dispatchEvent(new CustomEvent('debug', {
      detail: {
        x,
        y,
        width,
        height,
        canvas: this.$canvas,
        context: this.#context,
        editLayer: this.#editLayer,
        noEditLayer: this.#noEditLayer,
        baseLayer: this.#baseLayer,
        previewLayer: this.#previewLayer
      }
    }));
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
    this.#isShift = true;
    switch (event.key) {
      case ' ':
        // stop page scroll
        event.preventDefault();
        break;
      case 'Escape':
        if (this.hasSelection()) {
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

  handlePointerDown(event: MouseEvent) {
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
    this.#startColor = this.#data[this.#layer[0]][newY][newX];
    this.#startX = newX;
    this.#startY = newY;
    this.#startClientX = event.clientX;
    this.#startClientY = event.clientY;
    this.#x = newX;
    this.#y = newY;
    // Is Eraser (either the dedicated Erase tool, or a stylus's physical eraser tip)
    const color = this.#inputMode === InputMode.Erase || event.buttons === 32 ? 0 : this.#color;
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
        this.#setPixel(newX, newY, color);
        break;
      case InputMode.Stamp:
        this.#inputStamp.forEach((point) => {
          this.#setPixel(newX + point[0], newY + point[1], color);
        });
        break;
      case InputMode.Fill:
        this.fill(newX, newY, color);
        break;
    }
    // track movement
    this.#handlePointerMoveCache = this.handlePointerMove.bind(this);
    document.addEventListener('pointermove', this.#handlePointerMoveCache);
    // pointer outside
    this.#handlePointerUpCache = this.handlePointerUp.bind(this);
    document.addEventListener('pointerup', this.#handlePointerUpCache);
  }

  #pointerOutside = false;

  cleanupPointerGlobal() {
    document.removeEventListener('pointermove', this.#handlePointerMoveCache);
    document.removeEventListener('pointerup', this.#handlePointerUpCache);
  }

  handlePointerUp(event: MouseEvent) {
    const rect = this.$canvas.getBoundingClientRect();
    const totalSize = this.size + this.gridSize;
    let newX = Math.floor((event.clientX - rect.left) / totalSize);
    let newY = Math.floor((event.clientY - rect.top) / totalSize);
    if (newX >= this.width) { newX = this.width - 1; }
    if (newY >= this.height) { newY = this.height - 1; }
    if (newX < 0) { newX = 0; }
    if (newY < 0) { newY = 0; }
    //if (this.#startX === -1 && this.#startY === -1) {
    //  return;
    //}
    const isDragSelect = this.#inputMode === InputMode.SelectRectangle
      || this.#inputMode === InputMode.SelectEllipse
      || this.#inputMode === InputMode.SelectLasso;
    // Is Eraser (either the dedicated Erase tool, or a stylus's physical eraser tip)
    const activeColor = this.#inputMode === InputMode.Erase || event.buttons === 32 ? 0 : this.#color;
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
          this.$selectionPath.setAttribute('d', bitmaskToPath(this.#selection, { scale: this.size })[0]);
          break;
        case InputMode.Pixel:
          // Same as current color
          if (this.#startColor === this.#color) {
            this.#setPixel(newX, newY, 0);
          }
          break;
        case InputMode.Stamp:
          // Same as current color
          if (this.#startColor === this.#color) {
            this.#inputStamp.forEach((point) => {
              this.#setPixel(newX + point[0], newY + point[1], 0);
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
          getRectanglePixels(this.#startX, this.#startY, newX, newY).forEach(({ x, y }) => {
            this.#setSelectionPixel(x, y);
          });
          this.$selectionPathPreview.classList.toggle('hide', true);
          this.$selectionPath.classList.toggle('hide', false);
          this.$selectionPath.setAttribute('d', bitmaskToPath(this.#selection, { scale: this.size })[0]);
          break;
        case InputMode.SelectEllipse:
          this.#clearSelectionPreview();
          if (!event.shiftKey) {
            this.clearSelection();
          }
          getEllipsePixels(this.#startX, this.#startY, newX, newY).forEach(({ x, y }) => {
            this.#setSelectionPixel(x, y);
          });
          this.$selectionPathPreview.classList.toggle('hide', true);
          this.$selectionPath.classList.toggle('hide', false);
          this.$selectionPath.setAttribute('d', bitmaskToPath(this.#selection, { scale: this.size })[0]);
          break;
        case InputMode.SelectLasso:
          this.#clearSelectionPreview();
          if (!event.shiftKey) {
            this.clearSelection();
          }
          getLassoPixels(this.#lassoPath).forEach(({ x, y }) => {
            this.#setSelectionPixel(x, y);
          });
          this.$selectionPathPreview.classList.toggle('hide', true);
          this.$selectionPath.classList.toggle('hide', false);
          this.$selectionPath.setAttribute('d', bitmaskToPath(this.#selection, { scale: this.size })[0]);
          break;
        case InputMode.Line:
          getLinePixels(this.#startX, this.#startY, newX, newY).forEach(({ x, y }) => {
            this.#setPixel(x, y, activeColor);
          });
          break;
        case InputMode.Rectangle:
          getRectanglePixels(this.#startX, this.#startY, newX, newY).forEach(({ x, y }) => {
            this.#setPixel(x, y, activeColor);
          });
          break;
        case InputMode.RectangleOutline:
          getRectangleOutlinePixels(this.#startX, this.#startY, newX, newY).forEach(({ x, y }) => {
            this.#setPixel(x, y, activeColor);
          });
          break;
        case InputMode.Ellipse:
          getEllipsePixels(this.#startX, this.#startY, newX, newY).forEach(({ x, y }) => {
            this.#setPixel(x, y, activeColor);
          });
          break;
        case InputMode.EllipseOutline:
          getEllipseOutlinePixels(this.#startX, this.#startY, newX, newY).forEach(({ x, y }) => {
            this.#setPixel(x, y, activeColor);
          });
          break;
      }
    }
    this.#x = -1;
    this.#y = -1;
    this.#isPressed = false;
    this.cleanupPointerGlobal();
    if (this.#pointerOutside) {
      this.#isEditing = false;
      // base layer to main canvas
      this.#context.drawImage(this.#baseLayer, 0, 0);
      // editing layer to main canvas
      this.#context.drawImage(this.#isEditing ? this.#editLayer : this.#noEditLayer, 0, 0);
    }
  }

  handlePointerMove(event: PointerEvent) {
    const canvas = this.$canvas;
    if (this.#isPressed) {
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
        const events = event.getCoalescedEvents();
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
      switch (this.#inputMode) {
        case InputMode.SelectRectangle:
          this.#setSelectionPreview(getRectanglePixels(startX, startY, lastX, lastY));
          break;
        case InputMode.SelectEllipse:
          this.#setSelectionPreview(getEllipsePixels(startX, startY, lastX, lastY));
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
            this.#setPixel(point[0], point[1], color);
          }
          break;
        case InputMode.Stamp:
          for (var point of points) {
            this.#inputStamp.forEach((arr) => {
              this.#setPixel(point[0] + arr[0], point[1] + arr[1], color);
            });
          }
          break;
        case InputMode.Line:
          this.#setPreview(getLinePixels(startX, startY, lastX, lastY), x, y);
          break;
        case InputMode.Rectangle:
          this.#setPreview(getRectanglePixels(startX, startY, lastX, lastY), x, y);
          break;
        case InputMode.RectangleOutline:
          this.#setPreview(getRectangleOutlinePixels(startX, startY, lastX, lastY), x, y);
          break;
        case InputMode.Ellipse:
          this.#setPreview(getEllipsePixels(startX, startY, lastX, lastY), x, y);
          break;
        case InputMode.EllipseOutline:
          this.#setPreview(getEllipseOutlinePixels(startX, startY, lastX, lastY), x, y);
          break;
      }
    }
  }

  handlePointerEnter(event: MouseEvent) {
    if (!this.#isPressed && !this.#isEditing) {
      this.#isEditing = true;
      // base layer to main canvas
      this.#context.drawImage(this.#baseLayer, 0, 0);
      // editing layer to main canvas
      this.#context.drawImage(this.#isEditing ? this.#editLayer : this.#noEditLayer, 0, 0);
      // track pointer movement
      if (this.#inputMode === InputMode.Stamp) {
        this.#handlePointerMovePreviewCache = this.handlePointerMovePreview.bind(this);
        this.$canvas.addEventListener('pointermove', this.#handlePointerMovePreviewCache);
        this.#handlePointerLeavePreviewCache = this.handlePointerLeavePreview.bind(this);
        this.$canvas.addEventListener('pointerleave', this.#handlePointerLeavePreviewCache);
      }
    }
    this.#pointerOutside = false;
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
    this.#setStampPreview(
      this.#inputStamp.map(arr => ({ x: arr[0] + newX, y: arr[1] + newY })),
      newX,
      newY,
      this.#moveX === -1 ? newX : this.#moveX,
      this.#moveY === -1 ? newY : this.#moveY,
    );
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
    if (!this.#isPressed) {
      this.#isEditing = false;
      // base layer to main canvas
      this.#context.drawImage(this.#baseLayer, 0, 0);
      // editing layer to main canvas
      this.#context.drawImage(this.#isEditing ? this.#editLayer : this.#noEditLayer, 0, 0);
      // remove preview tracking
      this.$canvas.removeEventListener('pointermove', this.#handlePointerMovePreviewCache);
    } else if (this.#isEditing) {
      this.#pointerOutside = true;
    }
  }

  #updateGrid() {
    // base layer to main canvas
    this.#context.drawImage(this.#baseLayer, 0, 0);
    // editing layer to main canvas
    this.#context.drawImage(this.#noEditLayer, 0, 0);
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
    this.#updateGrid();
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

  flipHorizontal() {
    const cloned = cloneGrid(this.#data[this.#layer[0]]);
    const w = cloned[0].length - 1;
    iterateGrid(this.#data[this.#layer[0]], (x, y) => {
      cloned[y][x] = this.#data[this.#layer[0]][y][w - x];
    });
    this.#data[this.#layer[0]] = cloned;
  }

  flipVertical() {
    const cloned = cloneGrid(this.#data[this.#layer[0]]);
    const h = cloned.length - 1;
    iterateGrid(this.#data[this.#layer[0]], (x, y) => {
      cloned[y][x] = this.#data[this.#layer[0]][h - y][x];
    });
    this.#data[this.#layer[0]] = cloned;
  }

  move(translateX: number, translateY: number) {
    const cloned = fillGrid(this.width, this.height);
    for (let iy = 0; iy < this.height; iy++) {
      cloned[iy].fill(0);
    }
    iterateGrid(this.#data[this.#layer[0]], (x, y) => {
      if (y - translateY < 0
        || x - translateX < 0
        || y - translateY >= this.height
        || x - translateX >= this.width) {
        return;
      }
      cloned[y][x] = this.#data[this.#layer[0]][y - translateY][x - translateX];
    });
    this.#data[this.#layer[0]] = cloned;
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

  applyGuides() {
    const guides = getGuides(this.width, this.height, this.size, this.gridSize);
    this.#baseLayerContext.drawImage(guides, 0, 0);
  }

  clearGuides() {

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

  rotateClockwise() {
    this.#rotate(false);
  }

  rotateCounterclockwise() {
    this.#rotate(true);
  }

  #rotate(counterClockwise: boolean = false) {
    const cloned = cloneGrid(this.#data[this.#layer[0]]);
    if (counterClockwise) {
      const newData = this.#data[0].map((val, index) => this.#data.map(row => row[row.length - 1 - index]));
      for (let iy = 0; iy < this.height; iy++) {
        for (let ix = 0; ix < this.width; ix++) {
          cloned[iy][ix] = newData[this.#layer[0]][iy][ix];
        }
      }
    } else {
      const newData = this.#data[0].map((val, index) => this.#data.map(row => row[index]).reverse());
      for (let iy = 0; iy < this.height; iy++) {
        for (let ix = 0; ix < this.width; ix++) {
          cloned[iy][ix] = newData[this.#layer[0]][iy][ix];
        }
      }
    }
    this.#data[this.#layer[0]] = cloned;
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
    const changes = new Map<string, number[]>();
    const newSelection = new Map<string, number[]>();
    this.#selectionPixels.forEach(([currentX, currentY]) => {
      const newX = currentX + x;
      const newY = currentY + y;
      if (newX < 0 || newX >= this.width || newY < 0 || newY >= this.height) { return; }
      this.#layer.forEach((layer) => {
        const color = this.#data[layer][currentY][currentX];
        const newColor = this.#data[layer][newY][newX];
        if (color !== 0) {
          if (color !== newColor) {
            changes.set(`${layer},${newX},${newY}`, [layer, newX, newY, color]);
          }
          newSelection.set(`${newX},${newY}`, [newX, newY]);
        }
      });
    });
    const clearSelection = diffLeftMapPixels(this.#selectionPixels, newSelection);
    // Move pixels
    changes.forEach(([layer, newX, newY, color]) => {
      this.#data[layer][newY][newX] = color;
      this.#setPixel(newX, newY, color, [layer]);
      this.#selectionPixels.set(`${newX},${newY}`, [newX, newY]);
      this.#selection[newY][newX] = 1;
    });
    // Select new selection
    newSelection.forEach(([newX, newY]) => {
      this.#selectionPixels.set(`${newX},${newY}`, [newX, newY]);
      this.#selection[newY][newX] = 1;
    });
    // Add pixels no longer in the selection as these are all now 0
    clearSelection.forEach(([clearX, clearY]) => {
      this.#layer.forEach((layer) => {
        const color = this.#data[layer][clearY][clearX];
        if (color !== 0) { // already empty ignore
          this.#setPixel(clearX, clearY, 0);
        }
      });
      this.#selectionPixels.delete(`${clearX},${clearY}`);
      this.#selection[clearY][clearX] = 0;
    });

    // Update render
    this.$selectionPath.setAttribute('d', bitmaskToPath(this.#selection, { scale: this.size })[0]);
  }
}

export { InputMode } from './utils/inputMode';
export { LayerType } from './utils/constants';
