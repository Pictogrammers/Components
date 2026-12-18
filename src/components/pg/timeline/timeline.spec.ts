import { selectComponent, getProps } from '@pictogrammers/element';

import './timeline';
import PgTimeline from './timeline';
import PgTimelineLayer from '../timelineLayer/timelineLayer';
import PgTimelineKeyframe from '../timelineKeyframe/timelineKeyframe';
import PgModalPrompt from '../modalPrompt/modalPrompt';
import PgOverlayContextMenu from '../overlayContextMenu/overlayContextMenu';

const PG_TIMELINE = 'pg-timeline';

// Element connects components with custom tags after a Promise.
const connected = () => new Promise((resolve) => setTimeout(resolve));
const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 50));

// jsdom has no layout: 1rem = 16px, so one step at zoom 1 is 16px.
const STEP_PX = 16;

function createLayers() {
  return [{
    label: 'A',
    keyframes: [
      { start: 0, duration: 80 },
      { start: 200, duration: 40 },
    ]
  }, {
    label: 'B',
    keyframes: [
      { start: 40, duration: 120 },
    ]
  }];
}

describe('pg-timeline', () => {

  let component: PgTimeline;

  beforeAll(() => {
    Element.prototype.scrollIntoView ??= () => {};
  });

  beforeEach(async () => {
    const c = document.createElement(PG_TIMELINE);
    document.body.appendChild(c);
    component = selectComponent<PgTimeline>(PG_TIMELINE);
    component.layers = createLayers();
    await connected();
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  function layerElement(layerIndex: number) {
    const $layers = component.shadowRoot!.querySelector('[part=layers]')!;
    return $layers.children[layerIndex] as PgTimelineLayer;
  }

  function keyframeElement(layerIndex: number, keyframeIndex: number) {
    return layerElement(layerIndex).getKeyframeElement(keyframeIndex) as PgTimelineKeyframe;
  }

  function nextEvent(name: string) {
    let detail: any = null;
    component.addEventListener(name, (e: any) => { detail = e.detail; }, { once: true });
    return () => detail;
  }

  function key(element: HTMLElement, key: string, init: KeyboardEventInit = {}) {
    element.dispatchEvent(new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      composed: true,
      cancelable: true,
      ...init,
    }));
  }

  function pointer(element: Element, type: string, clientX: number) {
    const Pointer = (window as any).PointerEvent ?? MouseEvent;
    element.dispatchEvent(new Pointer(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      button: 0,
      clientX,
      pointerId: 1,
    }));
  }

  function bar(layerIndex: number, keyframeIndex: number, part = 'keyframe') {
    return keyframeElement(layerIndex, keyframeIndex).shadowRoot!.querySelector(`[part=${part}]`)!;
  }

  function data() {
    return component.layers.map((layer: any) => layer.keyframes.map((k: any) => [k.start, k.duration]));
  }

  it('should be registered', () => {
    expect(customElements.get(PG_TIMELINE)).toBeDefined();
    expect(customElements.get('pg-timeline-layer')).toBeDefined();
    expect(customElements.get('pg-timeline-keyframe')).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_TIMELINE);
    expect(props).toEqual(expect.arrayContaining(['layers', 'step', 'zoom', 'label']));
    expect(props.length).toBe(4);
  });

  it('should default step to 40 and zoom to 1', () => {
    expect(component.step).toBe(40);
    expect(component.zoom).toBe(1);
    expect(component.style.getPropertyValue('--pg-_timeline-step')).toBe('40');
    expect(component.style.getPropertyValue('--pg-_timeline-zoom')).toBe('1');
  });

  it('should render a layer per item and a key frame per item', () => {
    expect(layerElement(0).label).toBe('A');
    expect(layerElement(1).label).toBe('B');
    expect(layerElement(0).$track.children.length).toBe(2);
    expect(layerElement(1).$track.children.length).toBe(1);
    const keyframe = keyframeElement(0, 1);
    expect(keyframe.getAttribute('role')).toBe('option');
    expect(keyframe.style.getPropertyValue('--pg-_timeline-start')).toBe('200');
    expect(keyframe.style.getPropertyValue('--pg-_timeline-duration')).toBe('40');
    expect(keyframe.getAttribute('aria-label')).toBe('Key frame 2, start 200, duration 40');
  });

  it('should use formatTime for labels', () => {
    component.formatTime = (v) => `${v}ms`;
    expect(keyframeElement(0, 1).getAttribute('aria-label')).toBe('Key frame 2, start 200ms, duration 40ms');
  });

  it('should keep the track past the last key frame', async () => {
    // Recalculated once per animation frame.
    await nextFrame();
    // 240 / 40 = 6 steps + 10 trailing
    expect(component.style.getPropertyValue('--pg-_timeline-steps')).toBe('16');
    component.layers[1].keyframes[0].duration = 1000;
    await nextFrame();
    // (40 + 1000) / 40 = 26 steps + 10 trailing
    expect(component.style.getPropertyValue('--pg-_timeline-steps')).toBe('36');
  });

  it('should select from code', () => {
    const detail = nextEvent('select');
    component.select(0, 1);
    expect(component.layers[0].keyframes[1].selected).toBe(true);
    expect(keyframeElement(0, 1).getAttribute('aria-selected')).toBe('true');
    expect(detail().keyframes.map((r: any) => [r.layerIndex, r.keyframeIndex])).toEqual([[0, 1]]);
    component.select(1, 0, { append: true });
    expect(component.getSelected().length).toBe(2);
    component.unselectAll();
    expect(component.getSelected().length).toBe(0);
  });

  it('should add a key frame in free space', () => {
    const detail = nextEvent('add');
    const index = component.addKeyframe(0, 120);
    // Shortened to fit before the key frame at 200.
    expect(index).toBe(1);
    expect(data()[0]).toEqual([[0, 80], [120, 80], [200, 40]]);
    expect(detail()).toMatchObject({ layerIndex: 0, keyframeIndex: 1 });
    expect(layerElement(0).$track.children.length).toBe(3);
  });

  it('should not add a key frame inside another', () => {
    expect(component.addKeyframe(0, 40)).toBe(-1);
    expect(data()[0]).toEqual([[0, 80], [200, 40]]);
  });

  it('should add and remove layers', () => {
    const added = nextEvent('addlayer');
    const index = component.addLayer();
    expect(index).toBe(2);
    expect(added().layer.label).toBe('Layer 3');
    expect(layerElement(2).label).toBe('Layer 3');
    const removed = nextEvent('removelayer');
    component.removeLayer(0);
    expect(removed().layer.label).toBe('A');
    expect(component.layers.map((l: any) => l.label)).toEqual(['B', 'Layer 3']);
  });

  it('should drag a key frame by whole steps', () => {
    const moves: any[] = [];
    component.addEventListener('move', (e: any) => moves.push(e.detail));
    const change = nextEvent('change');
    pointer(bar(0, 1), 'pointerdown', 100);
    // 1.4 steps rounds to 1 step.
    pointer(bar(0, 1), 'pointermove', 100 + STEP_PX * 1.4);
    pointer(bar(0, 1), 'pointermove', 100 + STEP_PX * 3);
    pointer(bar(0, 1), 'pointerup', 100 + STEP_PX * 3);
    expect(data()[0]).toEqual([[0, 80], [320, 40]]);
    expect(moves.map((m) => m.delta)).toEqual([40, 120]);
    expect(change()).toMatchObject({ type: 'move' });
    expect(change().keyframes[0]).toMatchObject({ previousStart: 200, previousDuration: 40 });
    expect(component.layers[0].keyframes[1].selected).toBe(true);
  });

  it('should stop a drag at the neighboring key frame', () => {
    pointer(bar(0, 1), 'pointerdown', 100);
    pointer(bar(0, 1), 'pointermove', 100 - STEP_PX * 10);
    pointer(bar(0, 1), 'pointerup', 100 - STEP_PX * 10);
    expect(data()[0]).toEqual([[0, 80], [80, 40]]);
  });

  it('should resize from the end handle', () => {
    const resize = nextEvent('resize');
    pointer(bar(0, 0, 'handleEnd'), 'pointerdown', 100);
    pointer(bar(0, 0, 'handleEnd'), 'pointermove', 100 + STEP_PX * 2);
    pointer(bar(0, 0, 'handleEnd'), 'pointerup', 100 + STEP_PX * 2);
    expect(data()[0]).toEqual([[0, 160], [200, 40]]);
    expect(resize()).toMatchObject({ edge: 'end', delta: 80 });
  });

  it('should resize from the start handle keeping the end', () => {
    pointer(bar(1, 0, 'handleStart'), 'pointerdown', 100);
    pointer(bar(1, 0, 'handleStart'), 'pointermove', 100 + STEP_PX);
    pointer(bar(1, 0, 'handleStart'), 'pointerup', 100 + STEP_PX);
    expect(data()[1]).toEqual([[80, 80]]);
  });

  it('should keep at least one step when resizing', () => {
    pointer(bar(1, 0, 'handleEnd'), 'pointerdown', 100);
    pointer(bar(1, 0, 'handleEnd'), 'pointermove', 100 - STEP_PX * 20);
    pointer(bar(1, 0, 'handleEnd'), 'pointerup', 100 - STEP_PX * 20);
    expect(data()[1]).toEqual([[40, 40]]);
  });

  it('should toggle selection with ctrl click without dragging', () => {
    pointer(bar(0, 0), 'pointerdown', 0);
    pointer(bar(0, 0), 'pointerup', 0);
    const Pointer = (window as any).PointerEvent ?? MouseEvent;
    bar(1, 0).dispatchEvent(new Pointer('pointerdown', {
      bubbles: true, composed: true, button: 0, clientX: 0, ctrlKey: true,
    }));
    expect(component.getSelected().map((r) => [r.layerIndex, r.keyframeIndex])).toEqual([[0, 0], [1, 0]]);
  });

  it('should move the selection together', () => {
    component.select(0, 0);
    component.select(1, 0, { append: true });
    pointer(bar(1, 0), 'pointerdown', 0);
    pointer(bar(1, 0), 'pointermove', STEP_PX);
    pointer(bar(1, 0), 'pointerup', STEP_PX);
    expect(data()).toEqual([[[40, 80], [200, 40]], [[80, 120]]]);
  });

  it('should move the focused key frame with Shift+Arrow', () => {
    const change = nextEvent('change');
    key(keyframeElement(0, 1), 'ArrowRight', { shiftKey: true });
    expect(data()[0]).toEqual([[0, 80], [240, 40]]);
    expect(change()).toMatchObject({ type: 'move' });
    expect(component.layers[0].keyframes[1].selected).toBe(true);
  });

  it('should resize with Alt+Arrow', () => {
    key(keyframeElement(0, 0), 'ArrowRight', { altKey: true });
    expect(data()[0]).toEqual([[0, 120], [200, 40]]);
    key(keyframeElement(0, 0), 'ArrowLeft', { altKey: true, shiftKey: true });
    // Start edge cannot pass 0.
    expect(data()[0]).toEqual([[0, 120], [200, 40]]);
    key(keyframeElement(0, 0), 'ArrowRight', { altKey: true, shiftKey: true });
    expect(data()[0]).toEqual([[40, 80], [200, 40]]);
  });

  it('should delete the selection with the Delete key', () => {
    component.select(0, 1);
    const removed = nextEvent('remove');
    key(keyframeElement(0, 1), 'Delete');
    expect(data()[0]).toEqual([[0, 80]]);
    expect(removed().keyframes[0]).toMatchObject({ layerIndex: 0, keyframeIndex: 1 });
    expect(component.getSelected().length).toBe(0);
  });

  it('should add a key frame after the focused one with Insert', () => {
    key(keyframeElement(0, 0), 'Insert');
    expect(data()[0]).toEqual([[0, 80], [80, 120], [200, 40]]);
    expect(component.layers[0].keyframes[1].selected).toBe(true);
  });

  it('should move focus with arrow keys and keep one tab stop', () => {
    keyframeElement(0, 0).focus();
    key(keyframeElement(0, 0), 'ArrowRight');
    expect(component.shadowRoot!.activeElement).toBe(layerElement(0));
    expect(keyframeElement(0, 1).tabIndex).toBe(0);
    expect(keyframeElement(0, 0).tabIndex).toBe(-1);
    key(keyframeElement(0, 1), 'ArrowDown');
    expect(keyframeElement(1, 0).tabIndex).toBe(0);
    key(keyframeElement(1, 0), 'ArrowLeft');
    expect(layerElement(1).$label.tabIndex).toBe(0);
  });

  it('should clear the selection with Escape', () => {
    component.select(0, 0);
    key(keyframeElement(0, 0), 'Escape');
    expect(component.getSelected().length).toBe(0);
  });

  it('should cancel a drag with Escape', () => {
    pointer(bar(0, 1), 'pointerdown', 100);
    pointer(bar(0, 1), 'pointermove', 100 + STEP_PX * 2);
    expect(data()[0]).toEqual([[0, 80], [280, 40]]);
    const change = nextEvent('change');
    key(keyframeElement(0, 1), 'Escape');
    pointer(bar(0, 1), 'pointerup', 100 + STEP_PX * 2);
    expect(data()[0]).toEqual([[0, 80], [200, 40]]);
    expect(change()).toBe(null);
  });

  describe('reordering layers', () => {
    const ROW = 32;

    beforeEach(() => {
      component.addLayer('C');
      // jsdom has no layout, stack the rows 32px apart.
      [0, 1, 2].forEach((i) => {
        layerElement(i).getBoundingClientRect = () => ({
          top: i * ROW, bottom: (i + 1) * ROW, height: ROW,
          left: 0, right: 100, width: 100, x: 0, y: i * ROW, toJSON() {},
        });
      });
    });

    function labels() {
      return component.layers.map((l: any) => l.label);
    }

    function drag(from: number, clientY: number) {
      const Pointer = (window as any).PointerEvent ?? MouseEvent;
      const label = layerElement(from).$label;
      const startY = from * ROW + ROW / 2;
      const fire = (type: string, y: number) => label.dispatchEvent(new Pointer(type, {
        bubbles: true, composed: true, button: 0, clientY: y, pointerId: 1,
      }));
      fire('pointerdown', startY);
      fire('pointermove', clientY);
      return () => fire('pointerup', clientY);
    }

    it('should move a layer down by dragging its label', () => {
      const moved = nextEvent('movelayer');
      // Below the middle of C.
      drag(0, ROW * 2 + ROW * 0.75)();
      expect(labels()).toEqual(['B', 'C', 'A']);
      expect(moved()).toMatchObject({ layerIndex: 2, previousIndex: 0 });
      expect(moved().layer.label).toBe('A');
      // Key frames and their elements come along.
      expect(layerElement(2).$track.children.length).toBe(2);
    });

    it('should move a layer up by dragging its label', () => {
      drag(2, ROW * 0.25)();
      expect(labels()).toEqual(['C', 'A', 'B']);
    });

    it('should show where the layer lands while dragging', () => {
      const indicator = component.shadowRoot!.querySelector('[part=dropIndicator]') as HTMLElement;
      const drop = drag(0, ROW * 1.75);
      expect(indicator.hidden).toBe(false);
      expect(layerElement(0).classList.contains('dragging')).toBe(true);
      drop();
      expect(indicator.hidden).toBe(true);
      expect(labels()).toEqual(['B', 'A', 'C']);
    });

    it('should not move for a small pointer movement (a click)', () => {
      const moved = nextEvent('movelayer');
      drag(0, ROW / 2 + 2)();
      expect(labels()).toEqual(['A', 'B', 'C']);
      expect(moved()).toBe(null);
    });

    it('should not move when dropped in place', () => {
      const moved = nextEvent('movelayer');
      drag(1, ROW * 1.25)();
      expect(labels()).toEqual(['A', 'B', 'C']);
      expect(moved()).toBe(null);
    });

    it('should cancel a layer drag with Escape', () => {
      const drop = drag(0, ROW * 2.75);
      key(layerElement(0).$label, 'Escape');
      drop();
      expect(labels()).toEqual(['A', 'B', 'C']);
    });

    it('should move a layer with Alt+Arrow on its label', () => {
      const moved = nextEvent('movelayer');
      key(layerElement(0).$label, 'ArrowDown', { altKey: true });
      expect(labels()).toEqual(['B', 'A', 'C']);
      expect(moved()).toMatchObject({ layerIndex: 1, previousIndex: 0 });
      expect(layerElement(1).$label.tabIndex).toBe(0);
      key(layerElement(1).$label, 'ArrowUp', { altKey: true });
      key(layerElement(0).$label, 'ArrowUp', { altKey: true });
      expect(labels()).toEqual(['A', 'B', 'C']);
    });

    it('should move a layer from code', () => {
      expect(component.moveLayer(2, 0)).toBe(true);
      expect(labels()).toEqual(['C', 'A', 'B']);
      expect(component.moveLayer(0, 0)).toBe(false);
      expect(component.moveLayer(5, 0)).toBe(false);
    });

    it('should keep the selection when a layer moves', () => {
      component.select(0, 1);
      component.moveLayer(0, 2);
      expect(component.getSelected().map((r) => [r.layerIndex, r.keyframeIndex])).toEqual([[2, 1]]);
      expect(keyframeElement(2, 1).getAttribute('aria-selected')).toBe('true');
    });
  });

  describe('key frame labels', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    function prompt(result: string | null) {
      return vi.spyOn(PgModalPrompt, 'open').mockResolvedValue(result);
    }

    function dblclick(element: Element) {
      element.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, composed: true }));
    }

    it('should label a key frame from code', () => {
      const renamed = nextEvent('renamekeyframe');
      expect(component.renameKeyframe(0, 1, '  Intro ')).toBe(true);
      expect(component.layers[0].keyframes[1].label).toBe('Intro');
      expect(keyframeElement(0, 1).$text.textContent).toBe('Intro');
      expect(keyframeElement(0, 1).getAttribute('aria-label')).toBe('Intro, start 200, duration 40');
      expect(renamed()).toMatchObject({ layerIndex: 0, keyframeIndex: 1, label: 'Intro', previousLabel: '' });
    });

    it('should remove the label key when empty', () => {
      component.renameKeyframe(0, 1, 'Intro');
      const renamed = nextEvent('renamekeyframe');
      expect(component.renameKeyframe(0, 1, '')).toBe(true);
      expect('label' in component.layers[0].keyframes[1]).toBe(false);
      expect(keyframeElement(0, 1).$text.textContent).toBe('');
      expect(keyframeElement(0, 1).getAttribute('aria-label')).toBe('Key frame 2, start 200, duration 40');
      expect(renamed()).toMatchObject({ label: '', previousLabel: 'Intro' });
    });

    it('should not dispatch when the label is unchanged', () => {
      const renamed = nextEvent('renamekeyframe');
      expect(component.renameKeyframe(0, 1, '')).toBe(false);
      expect(renamed()).toBe(null);
    });

    it('should prompt for a label on double click', async () => {
      const open = prompt('Fade');
      dblclick(bar(0, 0));
      await connected();
      expect(open).toHaveBeenCalledWith(expect.objectContaining({ value: '' }));
      expect(component.layers[0].keyframes[0].label).toBe('Fade');
    });

    it('should prompt with the current label on F2', async () => {
      component.renameKeyframe(0, 0, 'Fade');
      const open = prompt('');
      key(keyframeElement(0, 0), 'F2');
      await connected();
      expect(open).toHaveBeenCalledWith(expect.objectContaining({ value: 'Fade' }));
      expect('label' in component.layers[0].keyframes[0]).toBe(false);
    });

    it('should keep the label when the prompt is cancelled', async () => {
      component.renameKeyframe(0, 0, 'Fade');
      prompt(null);
      const renamed = nextEvent('renamekeyframe');
      dblclick(bar(0, 0));
      await connected();
      expect(component.layers[0].keyframes[0].label).toBe('Fade');
      expect(renamed()).toBe(null);
    });

    it('should rename from the context menu', async () => {
      const menu = vi.spyOn(PgOverlayContextMenu, 'open').mockResolvedValue({ value: 'rename' });
      prompt('Hold');
      bar(1, 0).dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5,
      }));
      await connected();
      const items = (menu.mock.calls[0][0] as any).items as any[];
      expect(items.map((i) => i.label)).toContain('Add Label…');
      expect(component.layers[1].keyframes[0].label).toBe('Hold');
    });
  });

  describe('layer labels and the empty area', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    function menu(value?: string) {
      return vi.spyOn(PgOverlayContextMenu, 'open').mockResolvedValue(value ? { value } : undefined);
    }

    function contextmenu(element: Element) {
      element.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5,
      }));
    }

    function part(name: string) {
      return component.shadowRoot!.querySelector(`[part=${name}]`)!;
    }

    function menuLabels(spy: ReturnType<typeof menu>) {
      return ((spy.mock.calls[0][0] as any).items as any[]).map((i) => i.label).filter(Boolean);
    }

    it('should not open a menu when clicking a layer label', async () => {
      const open = menu();
      layerElement(0).$label.click();
      await connected();
      expect(open).not.toHaveBeenCalled();
    });

    it('should open the layer menu when right clicking a layer label', async () => {
      const open = menu();
      contextmenu(layerElement(0).$label);
      await connected();
      expect(open).toHaveBeenCalledTimes(1);
      expect(menuLabels(open)).toContain('Rename Layer…');
    });

    it('should rename a layer on double click', async () => {
      const prompt = vi.spyOn(PgModalPrompt, 'open').mockResolvedValue('Sky');
      const renamed = nextEvent('renamelayer');
      layerElement(0).$label.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, composed: true }));
      await connected();
      expect(prompt).toHaveBeenCalledWith(expect.objectContaining({ header: 'Rename Layer', value: 'A' }));
      expect(component.layers[0].label).toBe('Sky');
      expect(renamed()).toMatchObject({ layerIndex: 0, label: 'Sky', previousLabel: 'A' });
    });

    it('should rename a layer with Enter', async () => {
      vi.spyOn(PgModalPrompt, 'open').mockResolvedValue('Sky');
      key(layerElement(1).$label, 'Enter');
      await connected();
      expect(component.layers[1].label).toBe('Sky');
    });

    it('should offer to add a layer when right clicking below the layers', async () => {
      const open = menu('addLayer');
      const added = nextEvent('addlayer');
      contextmenu(part('fill'));
      await connected();
      expect(menuLabels(open)).toEqual(['Add Layer']);
      expect(component.layers.length).toBe(3);
      expect(added().layerIndex).toBe(2);
    });

    it('should offer to add a layer when right clicking the ruler', async () => {
      const open = menu();
      contextmenu(part('ruler'));
      await connected();
      expect(menuLabels(open)).toEqual(['Add Layer']);
    });

    it('should open only the layer menu when right clicking a track', async () => {
      const open = menu();
      contextmenu(layerElement(0).$track);
      await connected();
      expect(open).toHaveBeenCalledTimes(1);
      expect(menuLabels(open)).toContain('Add Key Frame');
    });
  });

  describe('zoom shortcuts', () => {
    function zoomKey(element: HTMLElement, k: string, init: KeyboardEventInit = { ctrlKey: true }) {
      const event = new KeyboardEvent('keydown', {
        key: k, bubbles: true, composed: true, cancelable: true, ...init,
      });
      element.dispatchEvent(event);
      return event;
    }

    it('should zoom in and out with Ctrl + and Ctrl -', () => {
      const zoomed = nextEvent('zoom');
      const event = zoomKey(keyframeElement(0, 0), '=');
      expect(event.defaultPrevented).toBe(true);
      expect(component.zoom).toBe(1.25);
      expect(component.style.getPropertyValue('--pg-_timeline-zoom')).toBe('1.25');
      expect(zoomed()).toEqual({ zoom: 1.25, previousZoom: 1 });
      zoomKey(keyframeElement(0, 0), '+', { ctrlKey: true, shiftKey: true });
      expect(component.zoom).toBe(1.5);
      zoomKey(keyframeElement(0, 0), '-');
      zoomKey(keyframeElement(0, 0), '-');
      zoomKey(keyframeElement(0, 0), '-');
      expect(component.zoom).toBe(0.75);
    });

    it('should support ⌘ on macOS', () => {
      zoomKey(keyframeElement(0, 0), '=', { metaKey: true });
      expect(component.zoom).toBe(1.25);
    });

    it('should reset the zoom with Ctrl 0', () => {
      component.zoom = 3;
      zoomKey(layerElement(0).$label, '0');
      expect(component.zoom).toBe(1);
    });

    it('should work from anywhere inside the timeline', () => {
      const addLayer = component.shadowRoot!.querySelector('[part=addLayer]') as HTMLElement;
      zoomKey(addLayer, '=');
      zoomKey(layerElement(1).$track, '=');
      expect(component.zoom).toBe(1.5);
    });

    it('should stop at the smallest and largest level', () => {
      for (let i = 0; i < 20; i++) { zoomKey(keyframeElement(0, 0), '='); }
      expect(component.zoom).toBe(4);
      const zoomed = nextEvent('zoom');
      zoomKey(keyframeElement(0, 0), '=');
      expect(zoomed()).toBe(null);
      for (let i = 0; i < 20; i++) { zoomKey(keyframeElement(0, 0), '-'); }
      expect(component.zoom).toBe(0.25);
    });

    it('should snap a custom zoom to the next level', () => {
      component.zoom = 1.1;
      component.zoomIn();
      expect(component.zoom).toBe(1.25);
      component.zoom = 1.1;
      component.zoomOut();
      expect(component.zoom).toBe(1);
    });

    it('should not dispatch zoom when the zoom prop is set', () => {
      const zoomed = nextEvent('zoom');
      component.zoom = 2;
      component.setAttribute('zoom', '3');
      expect(component.zoom).toBe(3);
      expect(component.style.getPropertyValue('--pg-_timeline-zoom')).toBe('3');
      expect(zoomed()).toBe(null);
    });

    it('should ignore + and - without Ctrl', () => {
      const event = zoomKey(keyframeElement(0, 0), '-', {});
      expect(event.defaultPrevented).toBe(false);
      expect(component.zoom).toBe(1);
    });
  });

  it('should follow layer changes made directly to the data', () => {
    component.layers[1].keyframes.push({ start: 400, duration: 40 });
    expect(layerElement(1).$track.children.length).toBe(2);
    component.layers[0].keyframes[0].start = 40;
    expect(keyframeElement(0, 0).start).toBe(40);
  });
});
