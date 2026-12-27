import { selectComponent } from '@pictogrammers/element';
import { vi } from 'vitest';

import './inputPixelEditor';
import PgInputPixelEditor from './inputPixelEditor';
import { VectorPoint } from './utils/vector';

const PG_INPUT_PIXEL_EDITOR = 'pg-input-pixel-editor';

// jsdom has no 2D canvas: any drawing call does nothing.
function fakeContext(): any {
  const image = (width = 1, height = 1) => ({ width, height, data: new Uint8ClampedArray(Math.max(1, width * height) * 4) });
  const values: Record<string | symbol, unknown> = {};
  return new Proxy(values, {
    get: (target, key) => {
      if (key in target) { return target[key]; }
      if (key === 'createImageData' || key === 'getImageData') { return image; }
      if (key === 'measureText') { return () => ({ width: 0 }); }
      if (key === 'getLineDash') { return () => []; }
      return () => undefined;
    },
    set: (target, key, value) => {
      target[key] = value;
      return true;
    },
  });
}

// Element connects components with custom tags after a Promise.
const connected = () => new Promise((resolve) => setTimeout(resolve));

describe('pg-input-pixel-editor vector anchors', () => {

  let component: PgInputPixelEditor;
  let layer: number;

  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(fakeContext);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    document.body.appendChild(document.createElement(PG_INPUT_PIXEL_EDITOR));
    component = selectComponent<PgInputPixelEditor>(PG_INPUT_PIXEL_EDITOR);
    await connected();
    component.inputModeCursor();
    component.addLayer({
      name: 'Path',
      type: 'vector',
      vector: {
        shape: { type: 'path', nodes: [{ point: [1, 1] }, { point: [5, 1] }, { point: [5, 5] }, { point: [1, 5] }], closed: false },
        stroke: 1,
        fill: 0,
      },
    } as any);
    layer = component.getData().length - 1;
    component.editVector(layer);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  // Where a pixel's center is on the page: the canvas sits at 0, 0 here.
  const client = (point: VectorPoint) => {
    const total = component.size + component.gridSize;
    return { clientX: point[0] * total + component.size / 2, clientY: point[1] * total + component.size / 2 };
  };

  function points() {
    const shape = component.getLayerVector(layer)!.shape;
    return shape.type === 'path' ? shape.nodes.map((node) => node.point) : [];
  }

  function anchor(index: number) {
    return component.$vector.querySelector(`[data-kind="anchor"][data-index="${index}"]`) as SVGElement;
  }

  // A click on an anchor, keys held; with `to`, dragged there first.
  function press(index: number, keys: PointerEventInit = {}, to?: VectorPoint) {
    const from = points()[index];
    anchor(index).dispatchEvent(new PointerEvent('pointerdown', {
      ...client(from), button: 0, buttons: 1, bubbles: true, composed: true, ...keys,
    }));
    if (to) {
      document.dispatchEvent(new PointerEvent('pointermove', { ...client(to), buttons: 1, bubbles: true }));
    }
    document.dispatchEvent(new PointerEvent('pointerup', { ...client(to ?? from), bubbles: true }));
  }

  function key(key: string, keys: KeyboardEventInit = {}) {
    component.$wrapper.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...keys }));
  }

  it('picks more anchors with Shift or Ctrl, and unpicks them', () => {
    press(2);
    expect(component.getVectorNodes()).toEqual([2]);
    press(3, { shiftKey: true });
    press(1, { ctrlKey: true });
    expect(component.getVectorNodes()).toEqual([2, 3, 1]);
    expect(component.getVectorNode()).toBe(1);
    expect(component.$vector.querySelectorAll('rect.anchor.picked')).toHaveLength(3);
    press(2, { metaKey: true });
    expect(component.getVectorNodes()).toEqual([3, 1]);
    // A click alone picks just the one.
    press(2);
    expect(component.getVectorNodes()).toEqual([2]);
  });

  it('draws on from an open path\'s end with the pen when it is clicked', () => {
    const modes: string[] = [];
    component.addEventListener('inputmodechange', (e: any) => modes.push(e.detail.mode));
    // Dragged: moved, the cursor kept.
    press(3, {}, [1, 6]);
    expect(points()).toEqual([[1, 1], [5, 1], [5, 5], [1, 6]]);
    expect(modes).toEqual([]);
    // Shift: picked.
    press(3, { shiftKey: true });
    expect(modes).toEqual([]);
    // Clicked: the pen, the next click adding an anchor after it.
    press(3);
    expect(modes).toEqual(['vectorPen']);
    expect(component.getVectorNodes()).toEqual([]);
    marquee([1, 8], [1, 8]);
    component.finishVectorPath();
    expect(points()).toEqual([[1, 1], [5, 1], [5, 5], [1, 6], [1, 8]]);
    expect(component.getVectorEditing()).toBe(layer);
  });

  it('drags where the shape turns about, double-click putting it back in the middle', () => {
    const changes: any[] = [];
    component.addEventListener('vectorchange', (e: any) => changes.push(e.detail.vector.shape.origin));
    const marker = () => component.$vector.querySelector('[data-kind="origin"]') as SVGElement;
    const shape = () => component.getLayerVector(layer)!.shape;
    // The middle of its box, following its anchors.
    expect(marker()).not.toBeNull();
    expect(marker().classList.contains('custom')).toBe(false);
    press(1, {}, [7, 1]);
    expect(shape().origin).toBeUndefined();
    // Dragged: kept there as anchors move, on half pixels.
    const drag = (to: VectorPoint, from: VectorPoint = [4, 3]) => {
      marker().dispatchEvent(new PointerEvent('pointerdown', { ...client(from), button: 0, buttons: 1, bubbles: true, composed: true }));
      document.dispatchEvent(new PointerEvent('pointermove', { ...client(to), buttons: 1, bubbles: true }));
      document.dispatchEvent(new PointerEvent('pointerup', { ...client(to), bubbles: true }));
    };
    drag([1, 5]);
    expect(shape().origin).toEqual([1, 5]);
    expect(marker().classList.contains('custom')).toBe(true);
    expect(changes).toEqual([undefined, [1, 5]]);
    press(2, {}, [8, 8]);
    expect(shape().origin).toEqual([1, 5]);
    // Moved with the shape (no anchor picked).
    key('Escape');
    key('ArrowRight');
    expect(shape().origin).toEqual([2, 5]);
    // Double-clicked: back in the middle.
    marker().dispatchEvent(new MouseEvent('dblclick', { bubbles: true, composed: true }));
    expect(shape().origin).toBeUndefined();
    // Dropped on (or half a pixel from) the middle, now 5.5, 4.5: none.
    drag([0, 0]);
    expect(shape().origin).toEqual([0, 0]);
    drag([5, 4], [0, 0]);
    expect(shape().origin).toBeUndefined();
  });

  it('goes back to the cursor with the end picked on Escape or Enter before adding an anchor', () => {
    const modes: string[] = [];
    const changes: number[] = [];
    component.addEventListener('inputmodechange', (e: any) => modes.push(e.detail.mode));
    component.addEventListener('vectorchange', (e: any) => changes.push(e.detail.index));
    press(3);
    expect(modes).toEqual(['vectorPen']);
    key('Escape');
    expect(modes).toEqual(['vectorPen', 'cursor']);
    expect(component.getVectorNodes()).toEqual([3]);
    expect(component.getVectorEditing()).toBe(layer);
    expect(changes).toEqual([]);
    // The first end too, with Enter: its own index.
    press(0);
    key('Enter');
    expect(modes).toEqual(['vectorPen', 'cursor', 'vectorPen', 'cursor']);
    expect(component.getVectorNodes()).toEqual([0]);
    expect(points()).toEqual([[1, 1], [5, 1], [5, 5], [1, 5]]);
    // An anchor added: finished as a path, the pen kept.
    press(3);
    marquee([1, 8], [1, 8]);
    key('Enter');
    expect(modes).toEqual(['vectorPen', 'cursor', 'vectorPen', 'cursor', 'vectorPen']);
    expect(points()).toEqual([[1, 1], [5, 1], [5, 5], [1, 5], [1, 8]]);
  });

  it('draws on from the first anchor too, the path then running from its other end', () => {
    press(0);
    marquee([1, 0], [1, 0]);
    component.finishVectorPath();
    expect(points()).toEqual([[1, 5], [5, 5], [5, 1], [1, 1], [1, 0]]);
  });

  it('nudges the picked anchors with the arrow keys, as far as all stay on', () => {
    component.setVectorNodes([0, 3]);
    key('ArrowRight');
    expect(points()).toEqual([[2, 1], [5, 1], [5, 5], [2, 5]]);
    key('ArrowUp', { shiftKey: true });
    // Up 1 of 10: anchor 0 is then on the top row.
    expect(points()).toEqual([[2, 0], [5, 1], [5, 5], [2, 4]]);
  });

  it('drags the picked anchors together', () => {
    component.setVectorNodes([0, 1]);
    press(1, {}, [6, 3]);
    expect(points()).toEqual([[2, 3], [6, 3], [5, 5], [1, 5]]);
    expect(component.getVectorNodes()).toEqual([0, 1]);
    // Not picked: dragged alone, and picked alone.
    press(2, {}, [5, 6]);
    expect(points()).toEqual([[2, 3], [6, 3], [5, 6], [1, 5]]);
    expect(component.getVectorNodes()).toEqual([2]);
  });

  it('picks every anchor with Ctrl+A, and deletes the picked ones', () => {
    key('a', { ctrlKey: true });
    expect(component.getVectorNodes()).toEqual([0, 1, 2, 3]);
    component.setVectorNodes([1, 2]);
    key('Delete');
    expect(points()).toEqual([[1, 1], [1, 5]]);
    expect(component.getVectorNodes()).toEqual([]);
  });

  it('asks to delete the layer when fewer than two anchors would be left', () => {
    const deleted: any[] = [];
    component.addEventListener('vectordelete', (e: any) => deleted.push(e.detail.index));
    component.setVectorNodes([0, 1, 2]);
    key('Delete');
    expect(deleted).toEqual([layer]);
    expect(points()).toHaveLength(4);
  });

  // Pressed on the canvas, dragged, let go.
  function marquee(from: VectorPoint, to: VectorPoint, keys: PointerEventInit = {}) {
    component.$canvas.dispatchEvent(new PointerEvent('pointerdown', {
      ...client(from), button: 0, buttons: 1, bubbles: true, composed: true, ...keys,
    }));
    if (to !== from) {
      document.dispatchEvent(new PointerEvent('pointermove', { ...client(to), buttons: 1, bubbles: true }));
    }
    document.dispatchEvent(new PointerEvent('pointerup', { ...client(to), bubbles: true }));
  }

  it('picks the anchors in a box dragged past the path, Shift adding to them', () => {
    const picked: any[] = [];
    component.addEventListener('selectlayer', (e: any) => picked.push(e.detail.index));
    marquee([7, 0], [4, 3]);
    expect(component.getVectorNodes()).toEqual([1]);
    expect(points()).toEqual([[1, 1], [5, 1], [5, 5], [1, 5]]);
    marquee([0, 7], [2, 4], { shiftKey: true });
    expect(component.getVectorNodes()).toEqual([1, 3]);
    // Without Shift: only those in it.
    marquee([0, 0], [9, 2]);
    expect(component.getVectorNodes()).toEqual([0, 1]);
    // Dragging picks, not layers.
    expect(picked).toEqual([]);
    expect(component.$vector.querySelector('rect.marquee')).toBeNull();
  });

  it('acts as a click past the path when not dragged', () => {
    const picked: any[] = [];
    component.addEventListener('selectlayer', (e: any) => picked.push(e.detail.index));
    component.setVectorNodes([0]);
    marquee([8, 8], [8, 8]);
    expect(picked).toEqual([null]);
    expect(component.getVectorNodes()).toEqual([0]);
  });

  it('picks anchors in a box dragged inside the path, and moves it only by its outline', () => {
    const picked: any[] = [];
    component.addEventListener('selectlayer', (e: any) => picked.push(e.detail.index));
    marquee([3, 3], [6, 6]);
    expect(component.getVectorNodes()).toEqual([2]);
    expect(points()).toEqual([[1, 1], [5, 1], [5, 5], [1, 5]]);
    // Clicked inside, on nothing: the anchors are dropped.
    marquee([3, 3], [3, 3]);
    expect(component.getVectorNodes()).toEqual([]);
    expect(picked).toEqual([]);
    // On the outline: the path moves.
    marquee([3, 1], [3, 2]);
    expect(points()).toEqual([[1, 2], [5, 2], [5, 6], [1, 6]]);
  });

  it('drags a path from inside it on the press that picks it', () => {
    component.addEventListener('selectlayer', (e: any) => component.editVector(e.detail.index));
    component.addLayer({
      name: 'Square',
      type: 'vector',
      vector: {
        shape: { type: 'path', nodes: [{ point: [8, 1] }, { point: [12, 1] }, { point: [12, 5] }, { point: [8, 5] }], closed: true },
        stroke: 1,
        fill: 1,
      },
    } as any);
    const square = component.getData().length - 1;
    marquee([10, 3], [10, 4]);
    expect(component.getVectorEditing()).toBe(square);
    const shape = component.getLayerVector(square)!.shape;
    expect(shape.type === 'path' && shape.nodes.map((node) => node.point)).toEqual([[8, 2], [12, 2], [12, 6], [8, 6]]);
  });

  it('snaps dragged anchors and moved shapes to guides near the pointer, drawing the ones lined up with', () => {
    // Zoomed out: a few screen pixels reach two pixels.
    component.size = 2;
    component.setVectorGuides({ x: [9, 12], y: [] });
    expect(component.getVectorGuides()).toEqual({ x: [9, 12], y: [] });
    press(3, {}, [7.2, 5]);
    expect(points()[3]).toEqual([9, 5]);
    // A shape moved: its side lines up with the guide, the guide drawn.
    component.setVectorGuides({ x: [0], y: [] });
    const total = component.size + component.gridSize;
    const drag = (by: number, ctrlKey = false) => {
      const start = client([3, 1]);
      component.$canvas.dispatchEvent(new PointerEvent('pointerdown', { ...start, button: 0, buttons: 1, bubbles: true, composed: true }));
      document.dispatchEvent(new PointerEvent('pointermove', { clientX: start.clientX + by * total, clientY: start.clientY, buttons: 1, bubbles: true, ctrlKey }));
      const lines = component.$vector.querySelectorAll('line.snap-guide').length;
      document.dispatchEvent(new PointerEvent('pointerup', { ...start, bubbles: true }));
      return lines;
    };
    const lines = drag(-0.4);
    expect(lines).toBe(1);
    expect(points()).toEqual([[0, 1], [4, 1], [4, 5], [8, 5]]);
    expect(component.$vector.querySelectorAll('line.snap-guide')).toHaveLength(0);
    // Ctrl doesn't snap.
    component.setVectorGuides({ x: [2], y: [] });
    drag(0.6, true);
    expect(points()).toEqual([[1, 1], [5, 1], [5, 5], [9, 5]]);
    component.setVectorGuides(null);
    press(3, {}, [5.6, 5]);
    expect(points()[3]).toEqual([6, 5]);
  });

  it('unpicks the anchors with Escape before it stops editing', () => {
    component.setVectorNodes([0, 1]);
    key('Escape');
    expect(component.getVectorNodes()).toEqual([]);
    expect(component.getVectorEditing()).toBe(layer);
    key('Escape');
    expect(component.getVectorEditing()).toBeNull();
  });

});

describe('pg-input-pixel-editor rounded rectangles', () => {

  let component: PgInputPixelEditor;

  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(fakeContext);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    document.body.appendChild(document.createElement(PG_INPUT_PIXEL_EDITOR));
    component = selectComponent<PgInputPixelEditor>(PG_INPUT_PIXEL_EDITOR);
    await connected();
    component.addLayer({ name: 'Layer 1', type: 'pixel' } as any);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  const client = (point: VectorPoint) => {
    const total = component.size + component.gridSize;
    return { clientX: point[0] * total + component.size / 2, clientY: point[1] * total + component.size / 2 };
  };

  // Pressed on `target` at a pixel, dragged to another, let go.
  function drag(target: Element, from: VectorPoint, to: VectorPoint) {
    target.dispatchEvent(new PointerEvent('pointerdown', {
      ...client(from), button: 0, buttons: 1, bubbles: true, composed: true,
    }));
    document.dispatchEvent(new PointerEvent('pointermove', { ...client(to), buttons: 1, bubbles: true }));
    document.dispatchEvent(new PointerEvent('pointerup', { ...client(to), bubbles: true }));
  }

  it('draws rectangles with the radius set, and keeps it when resized', () => {
    const added: any[] = [];
    component.addEventListener('vectoradd', (e: any) => added.push(e.detail.vector.shape));
    component.setVectorRadius(2.2);
    expect(component.getVectorRadius()).toBe(2);
    component.inputModeVectorRectangle();
    drag(component.$canvas, [1, 1], [8, 6]);
    expect(added).toEqual([{ type: 'rectangle', from: [1, 1], to: [8, 6], radius: 2 }]);
    const layer = component.getData().length - 1;
    expect(component.getVectorEditing()).toBe(layer);
    // Its bottom right corner, dragged in.
    const corner = component.$vector.querySelector('[data-kind="box"][data-index="4"]')!;
    drag(corner, [8, 6], [6, 5]);
    expect(component.getLayerVector(layer)!.shape).toEqual({ type: 'rectangle', from: [1, 1], to: [6, 5], radius: 2 });
    // Square again for the next.
    component.setVectorRadius(0);
    component.inputModeVectorRectangle();
    drag(component.$canvas, [0, 8], [3, 9]);
    expect(added[1]).toEqual({ type: 'rectangle', from: [0, 8], to: [3, 9] });
  });

});

describe('pg-input-pixel-editor polygons, stars and gears', () => {

  let component: PgInputPixelEditor;

  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(fakeContext);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    document.body.appendChild(document.createElement(PG_INPUT_PIXEL_EDITOR));
    component = selectComponent<PgInputPixelEditor>(PG_INPUT_PIXEL_EDITOR);
    await connected();
    component.addLayer({ name: 'Layer 1', type: 'pixel' } as any);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  const client = (point: VectorPoint) => {
    const total = component.size + component.gridSize;
    return { clientX: point[0] * total + component.size / 2, clientY: point[1] * total + component.size / 2 };
  };

  function drag(target: Element, from: VectorPoint, to: VectorPoint, keys: { shiftKey?: boolean } = {}) {
    target.dispatchEvent(new PointerEvent('pointerdown', {
      ...client(from), button: 0, buttons: 1, bubbles: true, composed: true, ...keys,
    }));
    document.dispatchEvent(new PointerEvent('pointermove', { ...client(to), buttons: 1, bubbles: true, ...keys }));
    document.dispatchEvent(new PointerEvent('pointerup', { ...client(to), bubbles: true, ...keys }));
  }

  it('draws each with the settings set, named for it', () => {
    const added: any[] = [];
    component.addEventListener('vectoradd', (e: any) => added.push(e.detail));
    component.setVectorOptions({ sides: 5, points: 7, inner: 50, teeth: 10, depth: 30, hole: 0 });
    expect(component.getVectorOptions()).toEqual({ radius: 0, sides: 5, points: 7, inner: 50, teeth: 10, depth: 30, hole: 0 });
    component.inputModeVectorPolygon();
    drag(component.$canvas, [0, 0], [6, 6]);
    component.inputModeVectorStar();
    drag(component.$canvas, [0, 0], [8, 8]);
    component.inputModeVectorGear();
    drag(component.$canvas, [1, 1], [9, 9]);
    expect(added.map(({ name }) => name)).toEqual(['Polygon', 'Star', 'Gear']);
    expect(added.map(({ vector }) => vector.shape)).toEqual([
      { type: 'polygon', from: [0, 0], to: [6, 6], sides: 5 },
      { type: 'star', from: [0, 0], to: [8, 8], points: 7, inner: 50 },
      { type: 'gear', from: [1, 1], to: [9, 9], teeth: 10, depth: 30, hole: 0 },
    ]);
    // The radius stays for rectangles.
    component.setVectorRadius(3);
    expect(component.getVectorOptions().sides).toBe(5);
  });

  it('keeps a shape\'s own proportions with Shift, and its settings when resized', () => {
    let shape: any = null;
    component.addEventListener('vectoradd', (e: any) => { shape = e.detail.vector.shape; });
    component.setVectorOptions({ sides: 3 });
    component.inputModeVectorPolygon();
    // A triangle is wider than tall: about 1.15 to 1.
    drag(component.$canvas, [0, 0], [4, 7], { shiftKey: true });
    expect(shape).toEqual({ type: 'polygon', from: [0, 0], to: [8, 7], sides: 3 });
    const layer = component.getData().length - 1;
    const corner = component.$vector.querySelector('[data-kind="box"][data-index="4"]')!;
    drag(corner, [8, 7], [6, 5]);
    expect(component.getLayerVector(layer)!.shape).toEqual({ type: 'polygon', from: [0, 0], to: [6, 5], sides: 3 });
    // Its box is shown, as its corners don't reach it.
    expect(component.$vector.querySelector('.bounds')).not.toBeNull();
  });

});

describe('pg-input-pixel-editor clipped layers', () => {

  let component: PgInputPixelEditor;

  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(fakeContext);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    document.body.appendChild(document.createElement(PG_INPUT_PIXEL_EDITOR));
    component = selectComponent<PgInputPixelEditor>(PG_INPUT_PIXEL_EDITOR);
    await connected();
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  const box = (from: VectorPoint, to: VectorPoint, fill: number) => ({
    shape: { type: 'rectangle', from, to }, stroke: fill, fill,
  } as any);

  it('show only where the layer below them has pixels, on screen, in the export and to clicks', () => {
    component.addLayer({ name: 'Base', type: 'vector', vector: box([0, 0], [4, 4], 1) });
    component.addLayer({ name: 'Clipped', type: 'vector', clip: true, vector: box([2, 2], [8, 8], 2) });
    component.addLayer({ name: 'Also clipped', type: 'vector', clip: true, vector: box([4, 0], [4, 9], 3) });
    const base = component.getData().length - 3;
    expect(component.getLayer(base + 1)!.clip).toBe(true);
    expect(component.getColorAt(3, 3)).toBe(2);
    expect(component.getColorAt(6, 6)).toBe(0);
    expect(component.getColorAt(4, 1)).toBe(3);
    expect(component.getColorAt(4, 7)).toBe(0);
    expect(component.getLayerAt(6, 6)).toBeNull();
    expect(component.getLayerAt(3, 3)).toBe(base + 1);
    // Unclipped: all of it.
    component.updateLayer(base + 1, { clip: false });
    expect(component.getColorAt(6, 6)).toBe(2);
    // The third clips to the second now.
    expect(component.getColorAt(4, 7)).toBe(3);
    expect(component.getColorAt(4, 9)).toBe(0);
    // Hidden with its base.
    component.updateLayer(base + 1, { hidden: true });
    expect(component.getColorAt(4, 7)).toBe(0);
  });
});
