import { Component, Prop, Part, forEach, getProxyValue } from '@pictogrammers/element';

import PgTimelineLayer from '../timelineLayer/timelineLayer';
import PgTimelineKeyframe from '../timelineKeyframe/timelineKeyframe';
import PgOverlayContextMenu from '../overlayContextMenu/overlayContextMenu';
import PgModalPrompt from '../modalPrompt/modalPrompt';
import PgMenuItem from '../menuItem/menuItem';
import PgMenuDivider from '../menuDivider/menuDivider';

import template from './timeline.html';
import style from './timeline.css';

export type TimelineKeyframe = {
  /** Whole frames from the start of the timeline. */
  start: number;
  /** Length in whole frames. */
  duration: number;
  selected?: boolean;
  /** Optional text drawn inside the key frame. */
  label?: string;
  [key: string]: any;
};

export type TimelineLayer = {
  label: string;
  keyframes: TimelineKeyframe[];
  [key: string]: any;
};

export type TimelineKeyframeRef = {
  layerIndex: number;
  keyframeIndex: number;
  layer: TimelineLayer;
  keyframe: TimelineKeyframe;
};

export type TimelineKeyframeChange = TimelineKeyframeRef & {
  previousStart: number;
  previousDuration: number;
};

export type TimelineDuplicate = TimelineKeyframeRef & {
  /** The key frame that was copied. */
  source: TimelineKeyframeRef;
  /** Later key frames on the layer, moved along to make room. */
  shifted: TimelineKeyframeChange[];
};

export type TimelineEdge = 'start' | 'end';

export type TimelineSelectOptions = {
  /** Add to the current selection instead of replacing it. */
  append?: boolean;
  /** Scroll the key frame into view (`select` only), see scrollToKeyframe(). */
  scroll?: boolean;
};

type DragMode = 'move' | TimelineEdge;

type SessionItem = {
  layerIndex: number;
  keyframeIndex: number;
  start: number;
  duration: number;
};

type Session = {
  mode: DragMode;
  items: SessionItem[];
  primary: SessionItem;
  /** end: later key frames on the layer in time order, pushed along. */
  pushed: SessionItem[];
  /** move: allowed delta range. start / end: allowed absolute range. */
  min: number;
  max: number;
  delta: number;
  // Pointer only
  pointerId?: number;
  element?: HTMLElement;
  originX?: number;
  /** Plain click on a key frame in a multi selection selects only it. */
  collapse?: boolean;
};

type LayerSession = {
  pointerId: number;
  element: HTMLElement;
  layer: PgTimelineLayer;
  from: number;
  to: number;
  originY: number;
  /** Past the drag threshold, before that a release is a click. */
  active: boolean;
};

type Target = {
  layer: PgTimelineLayer;
  layerIndex: number;
  keyframe: PgTimelineKeyframe | null;
  keyframeIndex: number;
  kind: 'keyframe' | 'label' | 'track';
  handle: TimelineEdge | null;
};

const DEFAULT_FPS = 24;
/** Ruler labels are at least this many rem apart. */
const MIN_LABEL_SPACING = 4;
/** Pixels a layer label moves before a click becomes a drag. */
const LAYER_DRAG_THRESHOLD = 4;
/** Pixels from the top / bottom edge that scroll while dragging a layer. */
const AUTO_SCROLL_EDGE = 24;
/** Zoom levels (rem per frame) for Ctrl + / Ctrl -. */
const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const DEFAULT_ZOOM = 1;

const raf = (callback: () => void) => typeof requestAnimationFrame === 'function'
  ? requestAnimationFrame(callback)
  : setTimeout(callback, 16) as unknown as number;

@Component({
  selector: 'pg-timeline',
  style,
  template
})
export default class PgTimeline extends HTMLElement {
  @Prop() layers: TimelineLayer[] = [];
  /**
   * Frames per second. Key frames start and last whole frames, so moves and
   * resizes snap to one frame. Times show in seconds.
   */
  @Prop() fps: number = DEFAULT_FPS;
  /** Width of one frame in rem. */
  @Prop() zoom: number = 1;
  /** Accessible name of the timeline. */
  @Prop() label: string = 'Timeline';

  @Part() $timeline: HTMLDivElement;
  @Part() $scroll: HTMLDivElement;
  @Part() $header: HTMLDivElement;
  @Part() $corner: HTMLDivElement;
  @Part() $ruler: HTMLDivElement;
  @Part() $layers: HTMLDivElement;
  @Part() $fill: HTMLDivElement;
  @Part() $dropIndicator: HTMLDivElement;
  @Part() $addLayer: HTMLButtonElement;
  @Part() $status: HTMLDivElement;
  @Part() $tooltip: HTMLDivElement;
  @Part() $tooltipLabel: HTMLElement;
  @Part() $tooltipStart: HTMLElement;
  @Part() $tooltipDuration: HTMLElement;

  #formatTime: (value: number) => string = this.#secondsFormat();
  #customFormat: ((value: number) => string) | null = null;
  #session: Session | null = null;
  #layerSession: LayerSession | null = null;
  #length = 0;
  #frame = 0;
  #tabStop: HTMLElement | null = null;
  #hover: PgTimelineKeyframe | null = null;
  #focused: PgTimelineKeyframe | null = null;
  #tooltipFor: PgTimelineKeyframe | null = null;
  #menuOpen = false;
  #resizeObserver: ResizeObserver | null = null;

  /**
   * Formats frame counts for the tooltip, ruler and screen reader labels.
   * Defaults to seconds at `fps`, e.g. `0.25s`; set null to go back to it.
   * Not a @Prop as it holds a function rather than renderable data.
   */
  get formatTime(): (value: number) => string {
    return this.#formatTime;
  }
  set formatTime(value: ((value: number) => string) | null) {
    this.#customFormat = value ?? null;
    this.#applyFormat();
  }

  /** Seconds to at most three decimals: 6 frames at 24fps is `0.25s`. */
  #secondsFormat() {
    const fps = this.#fps;
    return (frames: number) => `${+(frames / fps).toFixed(3)}s`;
  }

  #applyFormat() {
    this.#formatTime = this.#customFormat ?? this.#secondsFormat();
    if (this.$layers) {
      for (const $layer of this.$layers.children) {
        ($layer as PgTimelineLayer).formatTime = this.#formatTime;
      }
      this.#renderRuler();
      this.#updateTooltip();
    }
  }

  connectedCallback() {
    // fps may have been set since the field was initialized.
    this.#formatTime = this.#customFormat ?? this.#secondsFormat();
    this.$layers.addEventListener('keyframeextent', (e) => {
      e.stopPropagation();
      this.#schedule();
    });
    forEach({
      container: this.$layers,
      items: this.layers,
      type: () => PgTimelineLayer,
      create: ($layer: any) => {
        $layer.formatTime = this.#formatTime;
      },
      connect: () => this.#schedule(),
      disconnect: () => this.#schedule(),
    });
    this.$layers.addEventListener('pointerdown', this.#handlePointerDown.bind(this));
    this.$layers.addEventListener('pointermove', this.#handlePointerMove.bind(this));
    this.$layers.addEventListener('pointerup', this.#handlePointerUp.bind(this));
    this.$layers.addEventListener('pointercancel', this.#handlePointerCancel.bind(this));
    this.$layers.addEventListener('pointerover', this.#handlePointerOver.bind(this));
    this.$layers.addEventListener('pointerleave', this.#handlePointerLeave.bind(this));
    this.$layers.addEventListener('dblclick', this.#handleDoubleClick.bind(this));
    this.$layers.addEventListener('contextmenu', this.#handleContextMenu.bind(this));
    this.$layers.addEventListener('keydown', this.#handleKeyDown.bind(this));
    this.$layers.addEventListener('focusin', this.#handleFocusIn.bind(this));
    this.$layers.addEventListener('focusout', this.#handleFocusOut.bind(this));
    // On the host: zoom shortcuts work wherever focus is inside the timeline.
    this.addEventListener('keydown', this.#handleZoomKeyDown.bind(this));
    this.$addLayer.addEventListener('click', () => {
      const index = this.addLayer();
      this.#focusLabel(index);
    });
    // Anywhere outside a layer (ruler, empty area below the layers). Layer
    // menus prevent the default first, see #handleEmptyContextMenu.
    this.$scroll.addEventListener('contextmenu', this.#handleEmptyContextMenu.bind(this));
    this.$fill.addEventListener('dblclick', () => {
      const index = this.addLayer();
      this.#focusLabel(index);
    });
    this.$scroll.addEventListener('scroll', () => this.#positionTooltip(), { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      this.#resizeObserver = new ResizeObserver(() => this.#schedule());
      this.#resizeObserver.observe(this.$scroll);
    }
  }

  disconnectedCallback() {
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = null;
  }

  render(changes: Record<string, boolean>) {
    if (changes.fps && !this.#customFormat) {
      this.#applyFormat();
    }
    if (changes.fps || changes.zoom) {
      this.style.setProperty('--pg-_timeline-zoom', `${this.#zoom}`);
      this.#length = -1;
      this.#updateExtent();
      this.#updateTooltip();
    }
    if (changes.label) {
      this.$timeline.setAttribute('aria-label', this.label);
    }
  }

  // --- Public API ---

  /** Every selected key frame, by layer then index. */
  getSelected(): TimelineKeyframeRef[] {
    const refs: TimelineKeyframeRef[] = [];
    this.#rawLayers().forEach((layer, layerIndex) => {
      (layer.keyframes ?? []).forEach((keyframe: TimelineKeyframe, keyframeIndex: number) => {
        if (keyframe.selected) {
          refs.push(this.#ref(layerIndex, keyframeIndex));
        }
      });
    });
    return refs;
  }

  /**
   * Select a key frame from code without moving focus. Replaces the
   * selection unless `append` is true. Dispatches `select`.
   */
  select(layerIndex: number, keyframeIndex: number, options: TimelineSelectOptions = {}) {
    if (!this.#keyframe(layerIndex, keyframeIndex)) { return; }
    if (!options.append) {
      this.#clearSelection();
    }
    this.#keyframe(layerIndex, keyframeIndex).selected = true;
    if (options.scroll) {
      this.scrollToKeyframe(layerIndex, keyframeIndex);
    }
    this.#dispatchSelect();
  }

  /** Select every key frame in a layer. Dispatches `select`. */
  selectLayer(layerIndex: number, options: TimelineSelectOptions = {}) {
    const layer = this.layers[layerIndex];
    if (!layer) { return; }
    if (!options.append) {
      this.#clearSelection();
    }
    layer.keyframes.forEach((keyframe: TimelineKeyframe) => {
      if (!keyframe.selected) { keyframe.selected = true; }
    });
    this.#dispatchSelect();
  }

  unselectAll() {
    this.#clearSelection();
    this.#dispatchSelect();
  }

  /**
   * Add a layer. Returns its index. Dispatches `addlayer`.
   */
  addLayer(label?: string, index: number = this.layers.length): number {
    const at = Math.max(0, Math.min(index, this.layers.length));
    const layer: TimelineLayer = {
      label: label ?? this.#nextLayerLabel(),
      keyframes: [],
    };
    this.layers.splice(at, 0, layer);
    this.dispatchEvent(new CustomEvent('addlayer', {
      detail: { layerIndex: at, layer: this.layers[at] }
    }));
    this.#announce(`${layer.label} added`);
    return at;
  }

  /** Remove a layer and its key frames. Dispatches `removelayer`. */
  removeLayer(layerIndex: number) {
    const layer = this.layers[layerIndex];
    if (!layer) { return; }
    const hadSelection = layer.keyframes.some((k: TimelineKeyframe) => k.selected);
    const [removed] = this.layers.splice(layerIndex, 1);
    this.dispatchEvent(new CustomEvent('removelayer', {
      detail: { layerIndex, layer: removed }
    }));
    this.#announce(`${removed.label} deleted`);
    if (hadSelection) {
      this.#dispatchSelect();
    }
  }

  /**
   * Move a layer to a new index. Returns false when nothing moved.
   * Dispatches `movelayer`.
   */
  moveLayer(layerIndex: number, toIndex: number): boolean {
    const count = this.layers.length;
    if (layerIndex < 0 || layerIndex >= count) { return false; }
    const to = Math.max(0, Math.min(toIndex, count - 1));
    if (to === layerIndex) { return false; }
    // Remove and insert like pg-tree: re-appending a connected layer would
    // run its connectedCallback again.
    const [layer] = this.layers.splice(layerIndex, 1);
    this.layers.splice(to, 0, layer);
    this.dispatchEvent(new CustomEvent('movelayer', {
      detail: { layerIndex: to, previousIndex: layerIndex, layer: this.layers[to] }
    }));
    this.#announce(`${layer.label} moved to position ${to + 1} of ${count}`);
    return true;
  }

  /**
   * Add a key frame at `start` (frames). The duration (default a quarter
   * second, see `newKeyframeDuration`) is shortened to fit before the next key frame. Returns the new index, or
   * -1 when `start` is inside another key frame. Dispatches `add`.
   */
  addKeyframe(layerIndex: number, start: number, duration?: number): number {
    const layer = this.layers[layerIndex];
    if (!layer) { return -1; }
    if (!Array.isArray(layer.keyframes)) {
      layer.keyframes = [];
    }
    const at = Math.max(0, start);
    const gap = this.#gapAt(layerIndex, at);
    if (gap === null) { return -1; }
    const length = Math.min(duration ?? this.newKeyframeDuration, gap.end - at);
    if (!(length > 0)) { return -1; }
    const raw = getProxyValue(layer.keyframes) as TimelineKeyframe[];
    let keyframeIndex = raw.findIndex((k) => k.start > at);
    if (keyframeIndex === -1) {
      keyframeIndex = raw.length;
    }
    layer.keyframes.splice(keyframeIndex, 0, { start: at, duration: length });
    this.dispatchEvent(new CustomEvent('add', {
      detail: this.#ref(layerIndex, keyframeIndex)
    }));
    return keyframeIndex;
  }

  /**
   * Duplicate a key frame. The copy has its duration and label (no other
   * keys) and goes right after it; later key frames on the layer move along
   * by its duration to make room. Returns the copy's index, or -1.
   * Dispatches `duplicate`.
   */
  duplicateKeyframe(layerIndex: number, keyframeIndex: number): number {
    if (!this.#keyframe(layerIndex, keyframeIndex)) { return -1; }
    const layer = this.layers[layerIndex];
    const raw = getProxyValue(layer.keyframes) as TimelineKeyframe[];
    const source = raw[keyframeIndex];
    const start = source.start + source.duration;
    const { duration } = source;
    // Make room: everything from the copy's start on moves along.
    const shifted: { keyframe: TimelineKeyframe; previousStart: number }[] = [];
    raw.forEach((keyframe, i) => {
      if (keyframe !== source && keyframe.start >= start) {
        shifted.push({ keyframe, previousStart: keyframe.start });
        this.#keyframe(layerIndex, i).start = keyframe.start + duration;
      }
    });
    let index = raw.findIndex((k) => k.start > start);
    if (index === -1) {
      index = raw.length;
    }
    layer.keyframes.splice(index, 0, {
      start,
      duration,
      ...(source.label ? { label: source.label } : {}),
    });
    this.dispatchEvent(new CustomEvent('duplicate', {
      detail: {
        ...this.#ref(layerIndex, index),
        source: this.#ref(layerIndex, raw.indexOf(source)),
        shifted: shifted.map(({ keyframe, previousStart }) => ({
          ...this.#ref(layerIndex, raw.indexOf(keyframe)),
          previousStart,
          previousDuration: keyframe.duration,
        })),
      } as TimelineDuplicate
    }));
    return index;
  }

  /** Remove one key frame. Dispatches `remove`. */
  removeKeyframe(layerIndex: number, keyframeIndex: number) {
    if (!this.#keyframe(layerIndex, keyframeIndex)) { return; }
    this.#removeKeyframes([[layerIndex, keyframeIndex]]);
  }

  /**
   * Set a key frame's optional label. An empty (or blank) label removes the
   * `label` key. Returns false when nothing changed. Dispatches
   * `renamekeyframe`.
   */
  renameKeyframe(layerIndex: number, keyframeIndex: number, label: string): boolean {
    const keyframe = this.#keyframe(layerIndex, keyframeIndex);
    if (!keyframe) { return false; }
    const previousLabel = keyframe.label ?? '';
    const next = `${label ?? ''}`.trim();
    if (next === previousLabel) { return false; }
    keyframe.label = next;
    if (!next) {
      // Setting through the proxy cleared the element, now drop the key.
      delete (getProxyValue(keyframe) as TimelineKeyframe).label;
    }
    this.dispatchEvent(new CustomEvent('renamekeyframe', {
      detail: { ...this.#ref(layerIndex, keyframeIndex), label: next, previousLabel }
    }));
    this.#announce(next ? `Key frame renamed ${next}` : 'Key frame label removed');
    this.#updateTooltip();
    return true;
  }

  /** Zoom in to the next level. Returns the new zoom. Dispatches `zoom`. */
  zoomIn(): number {
    const current = this.#zoom;
    const next = ZOOM_LEVELS.find((level) => level > current + 1e-9);
    return this.#setZoom(next ?? current);
  }

  /** Zoom out to the previous level. Returns the new zoom. Dispatches `zoom`. */
  zoomOut(): number {
    const current = this.#zoom;
    const next = [...ZOOM_LEVELS].reverse().find((level) => level < current - 1e-9);
    return this.#setZoom(next ?? current);
  }

  /** Zoom back to 1rem per frame. Returns the new zoom. Dispatches `zoom`. */
  resetZoom(): number {
    return this.#setZoom(DEFAULT_ZOOM);
  }

  /**
   * Change zoom keeping the focused key frame (else the left edge of the
   * view) at the same place on screen.
   */
  #setZoom(zoom: number): number {
    const previousZoom = this.#zoom;
    if (zoom === previousZoom) { return zoom; }
    const previousPx = this.#pxPerFrame();
    const focused = this.#focused?.isConnected ? this.#focused : null;
    const scrollLeft = this.$scroll.scrollLeft;
    // Anchor in frames, and its offset from the left of the view in px.
    const anchor = focused ? focused.start : scrollLeft / previousPx;
    const offset = anchor * previousPx - scrollLeft;
    this.zoom = zoom;
    this.$scroll.scrollLeft = Math.max(0, anchor * this.#pxPerFrame() - offset);
    this.#positionTooltip();
    this.dispatchEvent(new CustomEvent('zoom', {
      detail: { zoom, previousZoom }
    }));
    this.#announce(`Zoom ${Math.round(zoom * 100)}%`);
    return zoom;
  }

  #handleZoomKeyDown(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) { return; }
    switch (e.key) {
      // = is + without Shift on most layouts
      case '+':
      case '=':
        this.zoomIn();
        break;
      case '-':
      case '_':
        this.zoomOut();
        break;
      case '0':
        this.resetZoom();
        break;
      default:
        return;
    }
    // Instead of the browser's page zoom.
    e.preventDefault();
    e.stopPropagation();
  }

  /** Move focus to a key frame and scroll it into view. */
  focusKeyframe(layerIndex: number, keyframeIndex: number) {
    this.#focusElement(this.#layerElement(layerIndex)?.getKeyframeElement(keyframeIndex) ?? null);
  }

  /**
   * Scroll the timeline the least needed to show a key frame clear of the
   * sticky layer labels and ruler. Doesn't move focus. A key frame wider
   * than the view shows its start.
   */
  scrollToKeyframe(layerIndex: number, keyframeIndex: number) {
    this.#scrollIntoView(this.#layerElement(layerIndex)?.getKeyframeElement(keyframeIndex) ?? null);
  }

  // --- Data helpers ---

  /** Frames in a key frame added from the UI: a quarter second, at least 1. */
  get newKeyframeDuration() {
    return Math.max(1, Math.round(this.#fps / 4));
  }

  get #fps() {
    return this.fps > 0 ? this.fps : DEFAULT_FPS;
  }

  get #zoom() {
    return this.zoom > 0 ? this.zoom : 1;
  }

  #pxPerFrame() {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return rem * this.#zoom;
  }

  #rawLayers(): TimelineLayer[] {
    return (getProxyValue(this.layers) || this.layers) as TimelineLayer[];
  }

  /** Proxied key frame, writes update the rendered element. */
  #keyframe(layerIndex: number, keyframeIndex: number): TimelineKeyframe {
    return this.layers[layerIndex]?.keyframes?.[keyframeIndex] as TimelineKeyframe;
  }

  #ref(layerIndex: number, keyframeIndex: number): TimelineKeyframeRef {
    return {
      layerIndex,
      keyframeIndex,
      layer: this.layers[layerIndex],
      keyframe: this.#keyframe(layerIndex, keyframeIndex),
    };
  }

  #nextLayerLabel() {
    const labels = new Set(this.#rawLayers().map((l) => l.label));
    let n = this.layers.length + 1;
    while (labels.has(`Layer ${n}`)) { n++; }
    return `Layer ${n}`;
  }

  /**
   * Free space around `at` in a layer, or null when `at` is inside a key
   * frame. `ignore` key frames are treated as empty space.
   */
  #gapAt(layerIndex: number, at: number, ignore?: Set<any>): { start: number; end: number } | null {
    let start = 0;
    let end = Infinity;
    for (const keyframe of this.#rawLayers()[layerIndex]?.keyframes ?? []) {
      if (ignore?.has(keyframe)) { continue; }
      const keyframeEnd = keyframe.start + keyframe.duration;
      if (keyframe.start <= at && keyframeEnd > at) {
        return null;
      }
      if (keyframeEnd <= at) {
        start = Math.max(start, keyframeEnd);
      } else if (keyframe.start < end) {
        end = keyframe.start;
      }
    }
    return { start, end };
  }

  /** Key frame indexes of a layer in time order. */
  #timeOrder(layerIndex: number): number[] {
    const keyframes = this.#rawLayers()[layerIndex]?.keyframes ?? [];
    return keyframes
      .map((_, i) => i)
      .sort((a, b) => keyframes[a].start - keyframes[b].start || a - b);
  }

  #clearSelection() {
    this.#rawLayers().forEach((layer, layerIndex) => {
      (layer.keyframes ?? []).forEach((keyframe, keyframeIndex) => {
        if (keyframe.selected) {
          this.#keyframe(layerIndex, keyframeIndex).selected = false;
        }
      });
    });
  }

  #selectOnly(layerIndex: number, keyframeIndex: number) {
    this.#clearSelection();
    this.#keyframe(layerIndex, keyframeIndex).selected = true;
    this.#dispatchSelect();
  }

  #toggle(layerIndex: number, keyframeIndex: number) {
    const keyframe = this.#keyframe(layerIndex, keyframeIndex);
    keyframe.selected = !keyframe.selected;
    this.#dispatchSelect();
  }

  #dispatchSelect() {
    this.dispatchEvent(new CustomEvent('select', {
      detail: { keyframes: this.getSelected() }
    }));
  }

  #removeKeyframes(indexes: [number, number][]) {
    // Highest first so earlier splices do not shift later ones.
    const sorted = [...indexes].sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    let hadSelection = false;
    const removed = sorted.map(([layerIndex, keyframeIndex]) => {
      const ref = this.#ref(layerIndex, keyframeIndex);
      hadSelection ||= !!ref.keyframe.selected;
      const [keyframe] = this.layers[layerIndex].keyframes.splice(keyframeIndex, 1);
      return { ...ref, keyframe };
    });
    this.dispatchEvent(new CustomEvent('remove', {
      detail: { keyframes: removed }
    }));
    this.#announce(removed.length === 1 ? 'Key frame deleted' : `${removed.length} key frames deleted`);
    if (hadSelection) {
      this.#dispatchSelect();
    }
  }

  // --- Move / resize sessions (pointer and keyboard share these) ---

  #createSession(mode: DragMode, layerIndex: number, keyframeIndex: number): Session {
    const layers = this.#rawLayers();
    const item = (li: number, ki: number): SessionItem => ({
      layerIndex: li,
      keyframeIndex: ki,
      start: layers[li].keyframes[ki].start,
      duration: layers[li].keyframes[ki].duration,
    });
    const primary = item(layerIndex, keyframeIndex);
    if (mode !== 'move') {
      // Resize a single key frame. The start edge stops at the key frame
      // before it; the end edge pushes the ones after it along.
      const keyframe = layers[layerIndex].keyframes[keyframeIndex];
      const before = this.#gapAt(layerIndex, primary.start, new Set([keyframe]));
      const end = primary.start + primary.duration;
      const pushed = mode === 'end'
        ? this.#timeOrder(layerIndex)
          .filter((ki) => ki !== keyframeIndex && layers[layerIndex].keyframes[ki].start >= end)
          .map((ki) => item(layerIndex, ki))
        : [];
      return {
        mode,
        items: [primary],
        primary,
        pushed,
        min: Math.min(before?.start ?? 0, primary.start),
        max: mode === 'end' ? Infinity : Math.max(before?.end ?? Infinity, end),
        delta: 0,
      };
    }
    // Move every selected key frame together.
    const items: SessionItem[] = [];
    layers.forEach((layer, li) => {
      (layer.keyframes ?? []).forEach((keyframe, ki) => {
        if (keyframe.selected || (li === layerIndex && ki === keyframeIndex)) {
          items.push(li === layerIndex && ki === keyframeIndex ? primary : item(li, ki));
        }
      });
    });
    const moving = new Set(items.map((i) => layers[i.layerIndex].keyframes[i.keyframeIndex]));
    let min = -Infinity;
    let max = Infinity;
    for (const i of items) {
      const gap = this.#gapAt(i.layerIndex, i.start, moving) ?? { start: 0, end: Infinity };
      min = Math.max(min, gap.start - i.start);
      max = Math.min(max, gap.end - (i.start + i.duration));
    }
    // Overlapping data should never push a key frame on its own.
    return { mode, items, primary, pushed: [], min: Math.min(min, 0), max: Math.max(max, 0), delta: 0 };
  }

  #clamp(session: Session, delta: number): number {
    const { primary, min, max } = session;
    const minDuration = Math.min(1, primary.duration);
    switch (session.mode) {
      case 'move':
        return Math.max(min, Math.min(max, delta));
      case 'end': {
        const duration = Math.max(minDuration, Math.min(max - primary.start, primary.duration + delta));
        return duration - primary.duration;
      }
      case 'start': {
        const end = primary.start + primary.duration;
        const start = Math.max(min, Math.min(end - minDuration, primary.start + delta));
        return start - primary.start;
      }
    }
  }

  /** Apply a delta (frames) from the session's origin. True if it changed. */
  #update(session: Session, requested: number): boolean {
    const delta = this.#clamp(session, requested);
    if (delta === session.delta) { return false; }
    session.delta = delta;
    const refs = session.items.map(({ layerIndex, keyframeIndex, start, duration }) => {
      const keyframe = this.#keyframe(layerIndex, keyframeIndex);
      if (session.mode === 'move') {
        keyframe.start = start + delta;
      } else if (session.mode === 'end') {
        keyframe.duration = duration + delta;
      } else {
        keyframe.start = start + delta;
        keyframe.duration = duration - delta;
      }
      return this.#ref(layerIndex, keyframeIndex);
    });
    if (session.mode === 'move') {
      this.dispatchEvent(new CustomEvent('move', {
        detail: { keyframes: refs, delta }
      }));
    } else {
      this.dispatchEvent(new CustomEvent('resize', {
        detail: { keyframes: refs, edge: session.mode, delta, pushed: this.#push(session) }
      }));
    }
    this.#updateTooltip();
    return true;
  }

  /**
   * Place the key frames after a resized one: each at its own start, or
   * right after the one before it when that has grown into it. Shrinking
   * lets them go back. Returns the ones away from their own start.
   */
  #push(session: Session): TimelineKeyframeRef[] {
    const { primary } = session;
    let edge = primary.start + this.#rawLayers()[primary.layerIndex].keyframes[primary.keyframeIndex].duration;
    const moved: TimelineKeyframeRef[] = [];
    for (const item of session.pushed) {
      const start = Math.max(item.start, edge);
      const keyframe = this.#keyframe(item.layerIndex, item.keyframeIndex);
      if (keyframe.start !== start) {
        keyframe.start = start;
      }
      if (start !== item.start) {
        moved.push(this.#ref(item.layerIndex, item.keyframeIndex));
      }
      edge = start + item.duration;
    }
    return moved;
  }

  #commit(session: Session) {
    if (session.delta === 0) { return; }
    const raw = this.#rawLayers();
    // Resized key frames, then any they pushed along.
    const pushed = session.pushed
      .filter((item) => raw[item.layerIndex].keyframes[item.keyframeIndex].start !== item.start);
    const keyframes: TimelineKeyframeChange[] = [...session.items, ...pushed]
      .map((item) => ({
        ...this.#ref(item.layerIndex, item.keyframeIndex),
        previousStart: item.start,
        previousDuration: item.duration,
      }));
    this.dispatchEvent(new CustomEvent('change', {
      detail: { type: session.mode === 'move' ? 'move' : 'resize', keyframes }
    }));
  }

  // --- Pointer ---

  /** Which layer / key frame / part an event came from. */
  #resolve(e: Event): Target | null {
    const parts: string[] = [];
    let keyframe: PgTimelineKeyframe | null = null;
    for (const node of e.composedPath()) {
      if (node === this.$layers) { break; }
      if (!(node instanceof HTMLElement)) { continue; }
      const part = node.getAttribute('part');
      if (part) { parts.push(part); }
      if (!keyframe && node instanceof PgTimelineKeyframe) {
        keyframe = node;
      }
      if (node instanceof PgTimelineLayer) {
        const handle = parts.includes('handleStart')
          ? 'start'
          : parts.includes('handleEnd') ? 'end' : null;
        return {
          layer: node,
          layerIndex: node.index,
          keyframe,
          keyframeIndex: keyframe ? keyframe.index : -1,
          kind: keyframe ? 'keyframe' : parts.includes('label') ? 'label' : 'track',
          handle: keyframe ? handle : null,
        };
      }
    }
    return null;
  }

  /** Frame under the pointer on a layer's track. */
  #frameAt(layer: PgTimelineLayer, clientX: number) {
    const rect = layer.$track.getBoundingClientRect();
    return Math.max(0, Math.floor((clientX - rect.left) / this.#pxPerFrame()));
  }

  #handlePointerDown(e: PointerEvent) {
    if (e.button !== 0 || this.#session || this.#layerSession) { return; }
    const target = this.#resolve(e);
    if (!target) { return; }
    const { kind, layerIndex, keyframeIndex, keyframe: element } = target;
    if (kind === 'label') {
      const label = target.layer.$label;
      this.#layerSession = {
        pointerId: e.pointerId,
        element: label,
        layer: target.layer,
        from: layerIndex,
        to: layerIndex,
        originY: e.clientY,
        active: false,
      };
      label.setPointerCapture?.(e.pointerId);
      return;
    }
    if (kind === 'track') {
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && this.getSelected().length) {
        this.unselectAll();
      }
      return;
    }
    if (kind !== 'keyframe' || !element) { return; }
    element.focus({ preventScroll: true });
    const keyframe = this.#keyframe(layerIndex, keyframeIndex);
    if (e.ctrlKey || e.metaKey) {
      this.#toggle(layerIndex, keyframeIndex);
      return;
    }
    let collapse = false;
    if (e.shiftKey) {
      if (!keyframe.selected) {
        keyframe.selected = true;
        this.#dispatchSelect();
      }
    } else if (!keyframe.selected) {
      this.#selectOnly(layerIndex, keyframeIndex);
    } else {
      collapse = this.getSelected().length > 1;
    }
    const session = this.#createSession(target.handle ?? 'move', layerIndex, keyframeIndex);
    session.pointerId = e.pointerId;
    session.element = element;
    session.originX = e.clientX;
    session.collapse = collapse;
    this.#session = session;
    element.setPointerCapture?.(e.pointerId);
    this.#tooltipFor = element;
    this.#updateTooltip();
  }

  #handlePointerMove(e: PointerEvent) {
    if (this.#layerSession) {
      this.#moveLayerSession(e);
      return;
    }
    const session = this.#session;
    if (!session || session.pointerId !== e.pointerId) { return; }
    const frames = Math.round((e.clientX - session.originX!) / this.#pxPerFrame());
    if (this.#update(session, frames)) {
      session.collapse = false;
    }
  }

  #handlePointerUp(e: PointerEvent) {
    const layerSession = this.#layerSession;
    if (layerSession && layerSession.pointerId === e.pointerId) {
      this.#endLayerSession();
      if (layerSession.active) {
        const { from, to } = layerSession;
        if (this.moveLayer(from, to)) {
          this.#focusLabel(to);
        } else {
          this.#focusLabel(from);
        }
      }
      return;
    }
    const session = this.#session;
    if (!session || session.pointerId !== e.pointerId) { return; }
    this.#endPointerSession();
    if (session.delta !== 0) {
      this.#commit(session);
    } else if (session.collapse) {
      const { layerIndex, keyframeIndex } = session.primary;
      this.#selectOnly(layerIndex, keyframeIndex);
    }
  }

  #handlePointerCancel(e: PointerEvent) {
    if (this.#layerSession?.pointerId === e.pointerId) {
      this.#endLayerSession();
      return;
    }
    const session = this.#session;
    if (!session || session.pointerId !== e.pointerId) { return; }
    this.#cancelSession();
  }

  /** Put every key frame back where the drag started. */
  #cancelSession() {
    const session = this.#session;
    if (!session) { return; }
    this.#update(session, 0);
    this.#endPointerSession();
  }

  #endPointerSession() {
    const session = this.#session;
    if (!session) { return; }
    if (session.pointerId !== undefined && session.element?.hasPointerCapture?.(session.pointerId)) {
      session.element.releasePointerCapture(session.pointerId);
    }
    this.#session = null;
    this.#tooltipFor = null;
    this.#updateTooltip();
  }

  // --- Layer drag (reorder) ---

  #moveLayerSession(e: PointerEvent) {
    const session = this.#layerSession!;
    if (session.pointerId !== e.pointerId) { return; }
    if (!session.active) {
      if (Math.abs(e.clientY - session.originY) < LAYER_DRAG_THRESHOLD) { return; }
      session.active = true;
      session.layer.classList.add('dragging');
      this.#hover = null;
      this.#updateTooltip();
    }
    this.#autoScroll(e.clientY);
    // Gap the pointer is in: the number of layers whose middle is above it.
    const layers = this.$layers.children;
    let gap = 0;
    for (; gap < layers.length; gap++) {
      const rect = layers[gap].getBoundingClientRect();
      if (e.clientY < rect.top + rect.height / 2) { break; }
    }
    // Removing the dragged layer shifts every gap below it up by one.
    session.to = gap > session.from ? gap - 1 : gap;
    this.#showDropIndicator(session.to === session.from ? -1 : gap);
  }

  /** Line above layer `gap`, or below the last layer. -1 hides it. */
  #showDropIndicator(gap: number) {
    const layers = this.$layers.children;
    if (gap < 0 || !layers.length) {
      this.$dropIndicator.hidden = true;
      return;
    }
    const rect = gap < layers.length
      ? layers[gap].getBoundingClientRect()
      : layers[layers.length - 1].getBoundingClientRect();
    const y = gap < layers.length ? rect.top : rect.bottom;
    const scroll = this.$scroll.getBoundingClientRect();
    this.$dropIndicator.style.top = `${y - scroll.top + this.$scroll.scrollTop}px`;
    this.$dropIndicator.style.left = `${this.$scroll.scrollLeft}px`;
    this.$dropIndicator.hidden = false;
  }

  #autoScroll(clientY: number) {
    const rect = this.$scroll.getBoundingClientRect();
    const top = rect.top + this.$header.offsetHeight;
    if (clientY < top + AUTO_SCROLL_EDGE) {
      this.$scroll.scrollTop -= AUTO_SCROLL_EDGE / 3;
    } else if (clientY > rect.bottom - AUTO_SCROLL_EDGE) {
      this.$scroll.scrollTop += AUTO_SCROLL_EDGE / 3;
    }
  }

  /** Stop dragging a layer without moving it. */
  #endLayerSession() {
    const session = this.#layerSession;
    if (!session) { return; }
    if (session.element.hasPointerCapture?.(session.pointerId)) {
      session.element.releasePointerCapture(session.pointerId);
    }
    session.layer.classList.remove('dragging');
    this.$dropIndicator.hidden = true;
    this.#layerSession = null;
  }

  #handlePointerOver(e: PointerEvent) {
    const target = this.#resolve(e);
    const keyframe = target?.keyframe ?? null;
    if (keyframe !== this.#hover) {
      this.#hover = keyframe;
      this.#updateTooltip();
    }
  }

  #handlePointerLeave() {
    this.#hover = null;
    this.#updateTooltip();
  }

  #handleDoubleClick(e: MouseEvent) {
    const target = this.#resolve(e);
    if (!target) { return; }
    if (target.kind === 'keyframe') {
      this.#promptKeyframeLabel(target.layerIndex, target.keyframeIndex);
    } else if (target.kind === 'label') {
      this.#rename(target.layerIndex);
    } else {
      this.#addAndFocus(target.layerIndex, this.#frameAt(target.layer, e.clientX));
    }
  }

  #addAndFocus(layerIndex: number, start: number) {
    const keyframeIndex = this.addKeyframe(layerIndex, start);
    if (keyframeIndex === -1) {
      this.#announce('No room for a key frame there');
      return;
    }
    this.#selectOnly(layerIndex, keyframeIndex);
    this.focusKeyframe(layerIndex, keyframeIndex);
    const keyframe = this.#keyframe(layerIndex, keyframeIndex);
    this.#announce(`Key frame added, start ${this.#formatTime(keyframe.start)}, duration ${this.#formatTime(keyframe.duration)}`);
  }

  /** Duplicate a key frame, then select and focus the copy. */
  #duplicateAndFocus(layerIndex: number, keyframeIndex: number) {
    const index = this.duplicateKeyframe(layerIndex, keyframeIndex);
    if (index === -1) { return; }
    this.#selectOnly(layerIndex, index);
    this.focusKeyframe(layerIndex, index);
    const keyframe = this.#keyframe(layerIndex, index);
    this.#announce(`Key frame duplicated, start ${this.#formatTime(keyframe.start)}`);
  }

  /** Start of the free space after a key frame, or after the layer's last. */
  #startAfter(layerIndex: number, keyframeIndex?: number) {
    const keyframes = this.#rawLayers()[layerIndex]?.keyframes ?? [];
    if (keyframeIndex !== undefined) {
      const keyframe = keyframes[keyframeIndex];
      return keyframe.start + keyframe.duration;
    }
    return keyframes.reduce((end, k) => Math.max(end, k.start + k.duration), 0);
  }

  // --- Context menus ---

  async #menu(source: HTMLElement, x: number, y: number, items: any[]) {
    if (this.#menuOpen) { return undefined; }
    this.#menuOpen = true;
    this.#hover = null;
    this.#updateTooltip();
    try {
      return await PgOverlayContextMenu.open({ source, x, y, items });
    } finally {
      this.#menuOpen = false;
    }
  }

  /** Keyboard opened menus (Menu key, Shift+F10) anchor to the element. */
  #menuPoint(e: MouseEvent, element: HTMLElement) {
    const rect = element.getBoundingClientRect();
    const inside = e.clientX >= rect.left && e.clientX <= rect.right
      && e.clientY >= rect.top && e.clientY <= rect.bottom
      && (e.clientX !== 0 || e.clientY !== 0);
    return inside ? { x: e.clientX, y: e.clientY } : { x: rect.left, y: rect.bottom };
  }

  #handleContextMenu(e: MouseEvent) {
    const target = this.#resolve(e);
    if (!target) { return; }
    e.preventDefault();
    if (target.kind === 'keyframe') {
      const { x, y } = this.#menuPoint(e, target.keyframe!);
      this.#openKeyframeMenu(target, x, y);
    } else if (target.kind === 'label') {
      const { x, y } = this.#menuPoint(e, target.layer.$label);
      this.#openLayerMenu(target, x, y);
    } else {
      const { x, y } = this.#menuPoint(e, target.layer.$track);
      const keyboard = x !== e.clientX || y !== e.clientY;
      const at = keyboard
        ? this.#startAfter(target.layerIndex)
        : this.#frameAt(target.layer, e.clientX);
      this.#openLayerMenu(target, x, y, at);
    }
  }

  async #openKeyframeMenu(target: Target, x: number, y: number) {
    const { layerIndex, keyframeIndex } = target;
    const keyframe = this.#keyframe(layerIndex, keyframeIndex);
    if (!keyframe.selected) {
      this.#selectOnly(layerIndex, keyframeIndex);
    }
    const count = this.getSelected().length;
    const after = this.#startAfter(layerIndex, keyframeIndex);
    const result = await this.#menu(target.keyframe!, x, y, [
      { label: 'Add Key Frame After', value: 'add', type: PgMenuItem, disabled: this.#gapAt(layerIndex, after) === null },
      { label: 'Duplicate Key Frame', value: 'duplicate', type: PgMenuItem },
      { label: keyframe.label ? 'Rename Key Frame…' : 'Add Label…', value: 'rename', type: PgMenuItem },
      { label: 'Select All in Layer', value: 'selectLayer', type: PgMenuItem },
      { type: PgMenuDivider },
      { label: count > 1 ? `Delete ${count} Key Frames` : 'Delete Key Frame', value: 'delete', type: PgMenuItem },
    ]);
    switch (result?.value) {
      case 'add':
        this.#addAndFocus(layerIndex, after);
        break;
      case 'duplicate':
        this.#duplicateAndFocus(layerIndex, keyframeIndex);
        break;
      case 'rename':
        this.#promptKeyframeLabel(layerIndex, keyframeIndex);
        break;
      case 'selectLayer':
        this.selectLayer(layerIndex);
        break;
      case 'delete':
        this.#deleteSelection(layerIndex, keyframeIndex);
        break;
    }
  }

  /**
   * Layer menu from the label or the track. `at` (frames) is where a key
   * frame is added, defaulting to after the layer's last key frame.
   */
  async #openLayerMenu(target: Target, x: number, y: number, at?: number) {
    const { layerIndex } = target;
    const start = at ?? this.#startAfter(layerIndex);
    const source = target.kind === 'label' ? target.layer.$label : target.layer.$track;
    const result = await this.#menu(source, x, y, [
      { label: 'Add Key Frame', value: 'add', type: PgMenuItem, disabled: this.#gapAt(layerIndex, start) === null },
      { label: 'Select All in Layer', value: 'selectLayer', type: PgMenuItem, disabled: !this.layers[layerIndex].keyframes.length },
      { type: PgMenuDivider },
      { label: 'Add Layer Above', value: 'addAbove', type: PgMenuItem },
      { label: 'Add Layer Below', value: 'addBelow', type: PgMenuItem },
      { label: 'Move Layer Up', value: 'moveUp', type: PgMenuItem, disabled: layerIndex === 0 },
      { label: 'Move Layer Down', value: 'moveDown', type: PgMenuItem, disabled: layerIndex === this.layers.length - 1 },
      { label: 'Rename Layer…', value: 'rename', type: PgMenuItem },
      { type: PgMenuDivider },
      { label: 'Delete Layer', value: 'delete', type: PgMenuItem },
    ]);
    switch (result?.value) {
      case 'add':
        this.#addAndFocus(layerIndex, start);
        break;
      case 'selectLayer':
        this.selectLayer(layerIndex);
        break;
      case 'addAbove':
        this.#focusLabel(this.addLayer(undefined, layerIndex));
        break;
      case 'addBelow':
        this.#focusLabel(this.addLayer(undefined, layerIndex + 1));
        break;
      case 'moveUp':
      case 'moveDown': {
        const to = layerIndex + (result.value === 'moveUp' ? -1 : 1);
        if (this.moveLayer(layerIndex, to)) {
          this.#focusLabel(to);
        }
        break;
      }
      case 'rename':
        this.#rename(layerIndex);
        break;
      case 'delete': {
        this.removeLayer(layerIndex);
        const count = this.layers.length;
        if (count) {
          this.#focusLabel(Math.min(layerIndex, count - 1));
        } else {
          this.$addLayer.focus();
        }
        break;
      }
    }
  }

  async #handleEmptyContextMenu(e: MouseEvent) {
    if (e.defaultPrevented) { return; }
    e.preventDefault();
    const result = await this.#menu(this.$addLayer, e.clientX, e.clientY, [
      { label: 'Add Layer', value: 'addLayer', type: PgMenuItem },
    ]);
    if (result?.value === 'addLayer') {
      this.#focusLabel(this.addLayer());
    }
  }

  async #rename(layerIndex: number) {
    const layer = this.layers[layerIndex];
    const previousLabel = layer.label;
    const value = await PgModalPrompt.open({
      header: 'Rename Layer',
      value: previousLabel,
      placeholder: 'Layer name',
      okay: 'Rename',
    });
    const label = typeof value === 'string' ? value.trim() : '';
    // The layer may have moved or been removed while the prompt was open.
    const index = this.#rawLayers().indexOf(getProxyValue(layer));
    if (label && label !== previousLabel && index !== -1) {
      this.layers[index].label = label;
      this.dispatchEvent(new CustomEvent('renamelayer', {
        detail: { layerIndex: index, layer: this.layers[index], label, previousLabel }
      }));
    }
    if (index !== -1) {
      this.#focusLabel(index);
    }
  }

  /** Ask for a key frame label. Empty removes it, Cancel keeps it. */
  async #promptKeyframeLabel(layerIndex: number, keyframeIndex: number) {
    const keyframe = getProxyValue(this.#keyframe(layerIndex, keyframeIndex)) as TimelineKeyframe;
    const value = await PgModalPrompt.open({
      header: keyframe.label ? 'Rename Key Frame' : 'Add Key Frame Label',
      message: 'Labels are optional, leave empty to remove it.',
      value: keyframe.label ?? '',
      placeholder: 'Label',
      okay: 'Save',
    });
    // The key frame may have moved or been removed while the prompt was open.
    const location = this.#locate(keyframe);
    if (!location) { return; }
    const [li, ki] = location;
    if (typeof value === 'string') {
      this.renameKeyframe(li, ki, value);
    }
    this.focusKeyframe(li, ki);
  }

  /** Layer and key frame index of a raw key frame object. */
  #locate(keyframe: TimelineKeyframe): [number, number] | null {
    const layers = this.#rawLayers();
    for (let li = 0; li < layers.length; li++) {
      const ki = (layers[li].keyframes ?? []).indexOf(keyframe);
      if (ki !== -1) { return [li, ki]; }
    }
    return null;
  }

  /** Delete the selection, or just this key frame if it is not selected. */
  #deleteSelection(layerIndex: number, keyframeIndex: number) {
    const keyframe = this.#keyframe(layerIndex, keyframeIndex);
    const indexes: [number, number][] = keyframe.selected
      ? this.getSelected().map((r) => [r.layerIndex, r.keyframeIndex])
      : [[layerIndex, keyframeIndex]];
    // Focus the next key frame in time, else the previous, else the label.
    const order = this.#timeOrder(layerIndex);
    const position = order.indexOf(keyframeIndex);
    const doomed = new Set(indexes.filter(([li]) => li === layerIndex).map(([, ki]) => ki));
    const keep = (ki: number) => !doomed.has(ki);
    const next = order.slice(position + 1).find(keep) ?? order.slice(0, position).reverse().find(keep);
    const nextKeyframe = next === undefined ? null : this.#rawLayers()[layerIndex].keyframes[next];
    this.#removeKeyframes(indexes);
    if (nextKeyframe) {
      this.focusKeyframe(layerIndex, this.#rawLayers()[layerIndex].keyframes.indexOf(nextKeyframe));
    } else {
      this.#focusLabel(layerIndex);
    }
  }

  // --- Keyboard ---

  #handleKeyDown(e: KeyboardEvent) {
    const target = this.#resolve(e);
    if (!target) { return; }
    if (e.key === 'Escape') {
      if (this.#layerSession) {
        this.#endLayerSession();
      } else if (this.#session) {
        this.#cancelSession();
      } else if (this.getSelected().length) {
        this.unselectAll();
      } else {
        this.#hideTooltip();
        return;
      }
      e.preventDefault();
      return;
    }
    if (this.#session || this.#layerSession) { return; }
    if (e.key === 'F10' && e.shiftKey) {
      // Browsers without a native contextmenu event for Shift+F10
      e.preventDefault();
      const element = target.kind === 'keyframe'
        ? target.keyframe!
        : target.kind === 'label' ? target.layer.$label : target.layer.$track;
      const rect = element.getBoundingClientRect();
      if (target.kind === 'keyframe') {
        this.#openKeyframeMenu(target, rect.left, rect.bottom);
      } else {
        this.#openLayerMenu(target, rect.left, rect.bottom);
      }
      return;
    }
    let handled = false;
    switch (target.kind) {
      case 'keyframe':
        handled = this.#keyDownKeyframe(e, target);
        break;
      case 'label':
        handled = this.#keyDownLabel(e, target);
        break;
      case 'track':
        handled = this.#keyDownTrack(e, target);
        break;
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  #keyDownKeyframe(e: KeyboardEvent, target: Target): boolean {
    const { layerIndex, keyframeIndex } = target;
    const horizontal = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (horizontal && (e.shiftKey || e.altKey)) {
      const mode: DragMode = e.altKey ? (e.shiftKey ? 'start' : 'end') : 'move';
      const keyframe = this.#keyframe(layerIndex, keyframeIndex);
      if (mode === 'move' && !keyframe.selected) {
        this.#selectOnly(layerIndex, keyframeIndex);
      }
      const session = this.#createSession(mode, layerIndex, keyframeIndex);
      if (this.#update(session, horizontal)) {
        this.#commit(session);
        this.#announce(`Start ${this.#formatTime(keyframe.start)}, duration ${this.#formatTime(keyframe.duration)}`);
      } else {
        this.#announce(mode === 'move' ? 'Cannot move further' : 'Cannot resize further');
      }
      return true;
    }
    const order = this.#timeOrder(layerIndex);
    const position = order.indexOf(keyframeIndex);
    switch (e.key) {
      case 'ArrowLeft':
        if (position > 0) {
          this.focusKeyframe(layerIndex, order[position - 1]);
        } else {
          this.#focusLabel(layerIndex);
        }
        return true;
      case 'ArrowRight':
        if (position < order.length - 1) {
          this.focusKeyframe(layerIndex, order[position + 1]);
        }
        return true;
      case 'Home':
        this.focusKeyframe(layerIndex, order[0]);
        return true;
      case 'End':
        this.focusKeyframe(layerIndex, order[order.length - 1]);
        return true;
      case 'ArrowUp':
      case 'ArrowDown': {
        const at = this.#rawLayers()[layerIndex].keyframes[keyframeIndex].start;
        this.#focusLayer(layerIndex + (e.key === 'ArrowUp' ? -1 : 1), at);
        return true;
      }
      case ' ':
      case 'Enter':
        if (e.ctrlKey || e.metaKey) {
          this.#toggle(layerIndex, keyframeIndex);
        } else if (e.shiftKey) {
          this.select(layerIndex, keyframeIndex, { append: true });
        } else {
          this.#selectOnly(layerIndex, keyframeIndex);
        }
        return true;
      case 'a':
      case 'A':
        if (e.ctrlKey || e.metaKey) {
          this.selectLayer(layerIndex);
          return true;
        }
        return false;
      case 'd':
      case 'D':
        // Instead of the browser's bookmark shortcut.
        if ((e.ctrlKey || e.metaKey) && !e.altKey) {
          this.#duplicateAndFocus(layerIndex, keyframeIndex);
          return true;
        }
        return false;
      case 'Delete':
      case 'Backspace':
        this.#deleteSelection(layerIndex, keyframeIndex);
        return true;
      case 'Insert':
        this.#addAndFocus(layerIndex, this.#startAfter(layerIndex, keyframeIndex));
        return true;
      case 'F2':
        this.#promptKeyframeLabel(layerIndex, keyframeIndex);
        return true;
    }
    return false;
  }

  #keyDownLabel(e: KeyboardEvent, target: Target): boolean {
    const { layerIndex } = target;
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const to = layerIndex + (e.key === 'ArrowUp' ? -1 : 1);
      if (this.moveLayer(layerIndex, to)) {
        this.#focusLabel(to);
      } else {
        this.#announce('Cannot move further');
      }
      return true;
    }
    switch (e.key) {
      case 'ArrowRight':
        this.#focusLayer(layerIndex, 0);
        return true;
      case 'ArrowUp':
        this.#focusLabel(layerIndex - 1);
        return true;
      case 'ArrowDown':
        this.#focusLabel(layerIndex + 1);
        return true;
      case 'Home':
        this.#focusLabel(0);
        return true;
      case 'End':
        this.#focusLabel(this.layers.length - 1);
        return true;
      // Same as double click, the menu is on Shift+F10 / the Menu key.
      case 'Enter':
      case ' ':
      case 'F2':
        this.#rename(layerIndex);
        return true;
      case 'Insert':
        this.#addAndFocus(layerIndex, this.#startAfter(layerIndex));
        return true;
    }
    return false;
  }

  #keyDownTrack(e: KeyboardEvent, target: Target): boolean {
    const { layerIndex } = target;
    switch (e.key) {
      case 'ArrowLeft':
        this.#focusLabel(layerIndex);
        return true;
      case 'ArrowRight':
      case 'Home':
        this.#focusLayer(layerIndex, 0);
        return true;
      case 'ArrowUp':
        this.#focusLayer(layerIndex - 1, 0);
        return true;
      case 'ArrowDown':
        this.#focusLayer(layerIndex + 1, 0);
        return true;
      case 'Enter':
      case ' ':
      case 'Insert':
        this.#addAndFocus(layerIndex, this.#startAfter(layerIndex));
        return true;
    }
    return false;
  }

  // --- Focus (one tab stop for all layers, roving tabindex) ---

  #layerElement(layerIndex: number): PgTimelineLayer | null {
    return (this.$layers.children[layerIndex] as PgTimelineLayer) ?? null;
  }

  #focusElement(element: HTMLElement | null) {
    if (!element) { return; }
    this.#setTabStop(element);
    element.focus({ preventScroll: true });
    this.#scrollIntoView(element);
  }

  /**
   * Like scrollIntoView({ block: 'nearest', inline: 'nearest' }) honoring
   * the scroll padding, but only scrolls the timeline: never the page or
   * the containers around it.
   */
  #scrollIntoView(element: HTMLElement | null) {
    if (!element) { return; }
    const scroll = this.$scroll;
    const view = scroll.getBoundingClientRect();
    const style = getComputedStyle(scroll);
    // Visible area: the client box less the sticky labels and ruler.
    const left = view.left + scroll.clientLeft + (parseFloat(style.scrollPaddingLeft) || 0);
    const top = view.top + scroll.clientTop + (parseFloat(style.scrollPaddingTop) || 0);
    const right = view.left + scroll.clientLeft + scroll.clientWidth;
    const bottom = view.top + scroll.clientTop + scroll.clientHeight;
    const rect = element.getBoundingClientRect();
    const delta = (start: number, end: number, min: number, max: number) => {
      if (start < min || end - start > max - min) { return start - min; }
      if (end > max) { return end - max; }
      return 0;
    };
    const dx = delta(rect.left, rect.right, left, right);
    const dy = delta(rect.top, rect.bottom, top, bottom);
    if (dx) { scroll.scrollLeft += dx; }
    if (dy) { scroll.scrollTop += dy; }
    if (dx || dy) { this.#positionTooltip(); }
  }

  #focusLabel(layerIndex: number) {
    this.#focusElement(this.#layerElement(layerIndex)?.$label ?? null);
  }

  /** Focus the key frame nearest `at` in a layer, or its track when empty. */
  #focusLayer(layerIndex: number, at: number) {
    const layer = this.#layerElement(layerIndex);
    if (!layer) { return; }
    const keyframes = this.#rawLayers()[layerIndex].keyframes ?? [];
    if (!keyframes.length) {
      this.#focusElement(layer.$track);
      return;
    }
    let best = 0;
    let bestDistance = Infinity;
    keyframes.forEach((k, i) => {
      const distance = at < k.start ? k.start - at : at > k.start + k.duration ? at - (k.start + k.duration) : 0;
      if (distance < bestDistance || (distance === bestDistance && k.start < keyframes[best].start)) {
        best = i;
        bestDistance = distance;
      }
    });
    this.focusKeyframe(layerIndex, best);
  }

  #setTabStop(element: HTMLElement) {
    if (this.#tabStop === element) { return; }
    if (this.#tabStop) {
      this.#tabStop.tabIndex = -1;
    }
    element.tabIndex = 0;
    this.#tabStop = element;
  }

  /** Keep exactly one tab stop after items were added or removed. */
  #ensureTabStop() {
    if (this.#tabStop?.isConnected) { return; }
    this.#tabStop = null;
    const layer = this.#layerElement(0);
    if (!layer) { return; }
    const first = this.#timeOrder(0)[0];
    this.#setTabStop(first === undefined ? layer.$label : layer.getKeyframeElement(first) ?? layer.$label);
  }

  #handleFocusIn(e: FocusEvent) {
    const target = this.#resolve(e);
    if (!target) { return; }
    const element = target.kind === 'keyframe'
      ? target.keyframe!
      : target.kind === 'label' ? target.layer.$label : target.layer.$track;
    this.#setTabStop(element);
    this.#focused = target.keyframe;
    this.#updateTooltip();
  }

  #handleFocusOut() {
    this.#focused = null;
    this.#updateTooltip();
  }

  // --- Tooltip ---

  #tooltipOpen = false;

  /** Shows the dragged, hovered, or keyboard focused key frame. */
  #updateTooltip() {
    let element = this.#tooltipFor ?? this.#hover;
    if (!element && this.#focused && this.#matches(this.#focused, ':focus-visible')) {
      element = this.#focused;
    }
    if (!element || !element.isConnected || this.#menuOpen) {
      this.#hideTooltip();
      return;
    }
    this.$tooltipLabel.textContent = element.label;
    this.$tooltipLabel.hidden = !element.label;
    this.$tooltipStart.textContent = this.#formatTime(element.start);
    this.$tooltipDuration.textContent = this.#formatTime(element.duration);
    if (!this.#tooltipOpen) {
      this.$tooltip.showPopover?.();
      this.#tooltipOpen = true;
    }
    this.#tooltipElement = element;
    this.#positionTooltip();
  }

  #tooltipElement: HTMLElement | null = null;

  #positionTooltip() {
    if (!this.#tooltipOpen || !this.#tooltipElement) { return; }
    const rect = this.#tooltipElement.getBoundingClientRect();
    const scroll = this.$scroll.getBoundingClientRect();
    // Keep the arrow point inside the visible part of the track.
    const left = Math.max(rect.left, scroll.left) + (Math.min(rect.right, scroll.right) - Math.max(rect.left, scroll.left)) / 2;
    const below = rect.top < 48;
    this.$tooltip.classList.toggle('below', below);
    this.$tooltip.style.left = `${left}px`;
    this.$tooltip.style.top = `${below ? rect.bottom : rect.top}px`;
  }

  #hideTooltip() {
    this.#tooltipElement = null;
    if (this.#tooltipOpen) {
      this.$tooltip.hidePopover?.();
      this.#tooltipOpen = false;
    }
  }

  #matches(element: Element, selector: string) {
    try {
      return element.matches(selector);
    } catch {
      return false;
    }
  }

  // --- Extent and ruler ---

  #schedule() {
    if (this.#frame) { return; }
    this.#frame = raf(() => {
      this.#frame = 0;
      this.#updateExtent();
      this.#ensureTabStop();
    });
  }

  /** Track length: the last key frame plus a second, at least the viewport. */
  #updateExtent() {
    let end = 0;
    for (const layer of this.#rawLayers()) {
      for (const keyframe of layer.keyframes ?? []) {
        end = Math.max(end, keyframe.start + keyframe.duration);
      }
    }
    const visible = this.$scroll.clientWidth - this.$corner.offsetWidth;
    const length = Math.max(
      1,
      Math.ceil(end) + Math.ceil(this.#fps),
      Math.ceil(visible / this.#pxPerFrame())
    );
    if (length === this.#length) { return; }
    this.#length = length;
    this.style.setProperty('--pg-_timeline-frames', `${length}`);
    this.#renderRuler();
  }

  /**
   * Ruler label interval in frames: the shortest that keeps labels apart.
   * Under a second only fractions that are whole frames with a short
   * decimal (3, 6 and 12 frames at 24fps: 1/8, 1/4 and 1/2 second), then
   * 1, 2, 5, 10, 20, 50... seconds.
   */
  #labelEvery() {
    const minimum = MIN_LABEL_SPACING / this.#zoom;
    const fps = this.#fps;
    if (Number.isInteger(fps)) {
      for (let frames = 1; frames < fps; frames++) {
        if (frames >= minimum && fps % frames === 0 && (frames * 1000) % fps === 0) {
          return frames;
        }
      }
    }
    for (let magnitude = 1; ; magnitude *= 10) {
      for (const factor of [1, 2, 5]) {
        const frames = Math.ceil(factor * magnitude * fps);
        if (frames >= minimum) {
          return frames;
        }
      }
    }
  }

  #renderRuler() {
    const every = this.#labelEvery();
    this.style.setProperty('--pg-_timeline-major', `${every}`);
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < this.#length; i += every) {
      const $label = document.createElement('span');
      $label.style.setProperty('--pg-_timeline-tick', `${i}`);
      $label.textContent = this.#formatTime(i);
      fragment.append($label);
    }
    this.$ruler.replaceChildren(fragment);
  }

  // --- Screen reader ---

  #announce(message: string) {
    // Clear first so repeating the same message is announced again.
    this.$status.textContent = '';
    raf(() => { this.$status.textContent = message; });
  }
}
