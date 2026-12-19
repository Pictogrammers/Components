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

// jsdom has no layout: 1rem = 16px, so one frame at zoom 1 is 16px.
const FRAME_PX = 16;

function createLayers() {
  return [{
    label: 'A',
    keyframes: [
      { start: 0, duration: 2 },
      { start: 5, duration: 1 },
    ]
  }, {
    label: 'B',
    keyframes: [
      { start: 1, duration: 3 },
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
    expect(props).toEqual(expect.arrayContaining(['layers', 'fps', 'zoom', 'label']));
    expect(props.length).toBe(4);
  });

  it('should default fps to 24 and zoom to 1', () => {
    expect(component.fps).toBe(24);
    expect(component.zoom).toBe(1);
    expect(component.style.getPropertyValue('--pg-_timeline-zoom')).toBe('1');
  });

  it('should render a layer per item and a key frame per item', () => {
    expect(layerElement(0).label).toBe('A');
    expect(layerElement(1).label).toBe('B');
    expect(layerElement(0).$track.children.length).toBe(2);
    expect(layerElement(1).$track.children.length).toBe(1);
    const keyframe = keyframeElement(0, 1);
    expect(keyframe.getAttribute('role')).toBe('option');
    expect(keyframe.style.getPropertyValue('--pg-_timeline-start')).toBe('5');
    expect(keyframe.style.getPropertyValue('--pg-_timeline-duration')).toBe('1');
    // Seconds at 24fps by default.
    expect(keyframe.getAttribute('aria-label')).toBe('Key frame 2, start 0.208s, duration 0.042s');
  });

  it('should relabel in seconds when fps changes', () => {
    component.fps = 10;
    expect(keyframeElement(0, 1).getAttribute('aria-label')).toBe('Key frame 2, start 0.5s, duration 0.1s');
    expect(component.formatTime(15)).toBe('1.5s');
  });

  it('should use formatTime for labels', () => {
    component.formatTime = (v) => `${v}f`;
    expect(keyframeElement(0, 1).getAttribute('aria-label')).toBe('Key frame 2, start 5f, duration 1f');
    // A custom format stays when fps changes.
    component.fps = 10;
    expect(keyframeElement(0, 1).getAttribute('aria-label')).toBe('Key frame 2, start 5f, duration 1f');
    // null goes back to seconds.
    component.formatTime = null;
    expect(keyframeElement(0, 1).getAttribute('aria-label')).toBe('Key frame 2, start 0.5s, duration 0.1s');
  });

  describe('ruler', () => {
    function rulerLabels() {
      const $ruler = component.shadowRoot!.querySelector('[part=ruler]')!;
      return [...$ruler.children].map((c) => c.textContent);
    }

    it('should label quarter seconds at 24fps', async () => {
      await nextFrame();
      // 6 frames apart: 4rem minimum spacing at zoom 1.
      expect(component.style.getPropertyValue('--pg-_timeline-major')).toBe('6');
      expect(rulerLabels()).toEqual(['0s', '0.25s', '0.5s', '0.75s', '1s']);
    });

    it('should label eighths of a second when zoomed in', async () => {
      component.zoom = 2;
      await nextFrame();
      expect(rulerLabels().slice(0, 3)).toEqual(['0s', '0.125s', '0.25s']);
    });

    it('should label whole seconds when zoomed out', async () => {
      component.zoom = 0.25;
      component.layers[0].keyframes[1].duration = 60;
      await nextFrame();
      expect(rulerLabels()).toEqual(['0s', '1s', '2s', '3s']);
    });

    it('should only use fractions that are whole frames', async () => {
      // 1/4 second is 7.5 frames at 30fps: 1/5 second (6 frames) instead.
      component.fps = 30;
      await nextFrame();
      expect(rulerLabels().slice(0, 3)).toEqual(['0s', '0.2s', '0.4s']);
    });
  });

  it('should keep the track past the last key frame', async () => {
    // Recalculated once per animation frame.
    await nextFrame();
    // Last end at 6 frames + a second (24 frames) of track.
    expect(component.style.getPropertyValue('--pg-_timeline-frames')).toBe('30');
    component.layers[1].keyframes[0].duration = 25;
    await nextFrame();
    // 1 + 25 = 26 frames + 24.
    expect(component.style.getPropertyValue('--pg-_timeline-frames')).toBe('50');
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
    const index = component.addKeyframe(0, 3);
    // Shortened to fit before the key frame at 5.
    expect(index).toBe(1);
    expect(data()[0]).toEqual([[0, 2], [3, 2], [5, 1]]);
    expect(detail()).toMatchObject({ layerIndex: 0, keyframeIndex: 1 });
    expect(layerElement(0).$track.children.length).toBe(3);
  });

  it('should add a quarter second key frame by default', () => {
    expect(component.newKeyframeDuration).toBe(6);
    component.addKeyframe(1, 10);
    expect(data()[1]).toEqual([[1, 3], [10, 6]]);
    component.fps = 48;
    expect(component.newKeyframeDuration).toBe(12);
    component.fps = 1;
    expect(component.newKeyframeDuration).toBe(1);
  });

  it('should not add a key frame inside another', () => {
    expect(component.addKeyframe(0, 1)).toBe(-1);
    expect(data()[0]).toEqual([[0, 2], [5, 1]]);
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

  it('should drag a key frame by whole frames', () => {
    const moves: any[] = [];
    component.addEventListener('move', (e: any) => moves.push(e.detail));
    const change = nextEvent('change');
    pointer(bar(0, 1), 'pointerdown', 100);
    // 1.4 frames rounds to 1 frame.
    pointer(bar(0, 1), 'pointermove', 100 + FRAME_PX * 1.4);
    pointer(bar(0, 1), 'pointermove', 100 + FRAME_PX * 3);
    pointer(bar(0, 1), 'pointerup', 100 + FRAME_PX * 3);
    expect(data()[0]).toEqual([[0, 2], [8, 1]]);
    expect(moves.map((m) => m.delta)).toEqual([1, 3]);
    expect(change()).toMatchObject({ type: 'move' });
    expect(change().keyframes[0]).toMatchObject({ previousStart: 5, previousDuration: 1 });
    expect(component.layers[0].keyframes[1].selected).toBe(true);
  });

  it('should stop a drag at the neighboring key frame', () => {
    pointer(bar(0, 1), 'pointerdown', 100);
    pointer(bar(0, 1), 'pointermove', 100 - FRAME_PX * 10);
    pointer(bar(0, 1), 'pointerup', 100 - FRAME_PX * 10);
    expect(data()[0]).toEqual([[0, 2], [2, 1]]);
  });

  it('should resize from the end handle', () => {
    const resize = nextEvent('resize');
    pointer(bar(0, 0, 'handleEnd'), 'pointerdown', 100);
    pointer(bar(0, 0, 'handleEnd'), 'pointermove', 100 + FRAME_PX * 2);
    pointer(bar(0, 0, 'handleEnd'), 'pointerup', 100 + FRAME_PX * 2);
    expect(data()[0]).toEqual([[0, 4], [5, 1]]);
    expect(resize()).toMatchObject({ edge: 'end', delta: 2 });
  });

  it('should push the key frames after it when resizing from the end handle', () => {
    const resizes: any[] = [];
    component.addEventListener('resize', (e: any) => resizes.push(e.detail));
    const change = nextEvent('change');
    pointer(bar(0, 0, 'handleEnd'), 'pointerdown', 100);
    // Up to the key frame at 5: nothing pushed yet.
    pointer(bar(0, 0, 'handleEnd'), 'pointermove', 100 + FRAME_PX * 3);
    expect(data()[0]).toEqual([[0, 5], [5, 1]]);
    expect(resizes.at(-1).pushed).toEqual([]);
    // Two frames further: the key frame at 5 is pushed to 7.
    pointer(bar(0, 0, 'handleEnd'), 'pointermove', 100 + FRAME_PX * 5);
    expect(data()[0]).toEqual([[0, 7], [7, 1]]);
    expect(resizes.at(-1).pushed.map((r: any) => r.keyframeIndex)).toEqual([1]);
    pointer(bar(0, 0, 'handleEnd'), 'pointerup', 100 + FRAME_PX * 5);
    expect(change()).toMatchObject({ type: 'resize' });
    expect(change().keyframes.map((k: any) => [k.keyframeIndex, k.previousStart, k.previousDuration]))
      .toEqual([[0, 0, 2], [1, 5, 1]]);
    // Other layers are untouched.
    expect(data()[1]).toEqual([[1, 3]]);
  });

  it('should only push key frames it reaches, closing gaps first', () => {
    component.layers[0].keyframes.push({ start: 10, duration: 1 });
    pointer(bar(0, 0, 'handleEnd'), 'pointerdown', 100);
    // End at 8 pushes the key frame at 5 to 8 (ending 9), not the one at 10.
    pointer(bar(0, 0, 'handleEnd'), 'pointermove', 100 + FRAME_PX * 6);
    expect(data()[0]).toEqual([[0, 8], [8, 1], [10, 1]]);
    // End at 10 pushes both.
    pointer(bar(0, 0, 'handleEnd'), 'pointermove', 100 + FRAME_PX * 8);
    expect(data()[0]).toEqual([[0, 10], [10, 1], [11, 1]]);
    // Shrinking back lets them return to where they were.
    pointer(bar(0, 0, 'handleEnd'), 'pointermove', 100);
    expect(data()[0]).toEqual([[0, 2], [5, 1], [10, 1]]);
    pointer(bar(0, 0, 'handleEnd'), 'pointerup', 100);
  });

  it('should put pushed key frames back when a resize is cancelled', () => {
    pointer(bar(0, 0, 'handleEnd'), 'pointerdown', 100);
    pointer(bar(0, 0, 'handleEnd'), 'pointermove', 100 + FRAME_PX * 6);
    expect(data()[0]).toEqual([[0, 8], [8, 1]]);
    const change = nextEvent('change');
    key(keyframeElement(0, 0), 'Escape');
    expect(data()[0]).toEqual([[0, 2], [5, 1]]);
    expect(change()).toBe(null);
  });

  it('should push with Alt+Arrow', () => {
    component.layers[0].keyframes[0].duration = 5;
    const change = nextEvent('change');
    key(keyframeElement(0, 0), 'ArrowRight', { altKey: true });
    expect(data()[0]).toEqual([[0, 6], [6, 1]]);
    expect(change().keyframes.map((k: any) => k.keyframeIndex)).toEqual([0, 1]);
  });

  it('should resize from the start handle keeping the end', () => {
    pointer(bar(1, 0, 'handleStart'), 'pointerdown', 100);
    pointer(bar(1, 0, 'handleStart'), 'pointermove', 100 + FRAME_PX);
    pointer(bar(1, 0, 'handleStart'), 'pointerup', 100 + FRAME_PX);
    expect(data()[1]).toEqual([[2, 2]]);
  });

  it('should keep at least one frame when resizing', () => {
    pointer(bar(1, 0, 'handleEnd'), 'pointerdown', 100);
    pointer(bar(1, 0, 'handleEnd'), 'pointermove', 100 - FRAME_PX * 20);
    pointer(bar(1, 0, 'handleEnd'), 'pointerup', 100 - FRAME_PX * 20);
    expect(data()[1]).toEqual([[1, 1]]);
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
    pointer(bar(1, 0), 'pointermove', FRAME_PX);
    pointer(bar(1, 0), 'pointerup', FRAME_PX);
    expect(data()).toEqual([[[1, 2], [5, 1]], [[2, 3]]]);
  });

  it('should move the focused key frame with Shift+Arrow', () => {
    const change = nextEvent('change');
    key(keyframeElement(0, 1), 'ArrowRight', { shiftKey: true });
    expect(data()[0]).toEqual([[0, 2], [6, 1]]);
    expect(change()).toMatchObject({ type: 'move' });
    expect(component.layers[0].keyframes[1].selected).toBe(true);
  });

  it('should resize with Alt+Arrow', () => {
    key(keyframeElement(0, 0), 'ArrowRight', { altKey: true });
    expect(data()[0]).toEqual([[0, 3], [5, 1]]);
    key(keyframeElement(0, 0), 'ArrowLeft', { altKey: true, shiftKey: true });
    // Start edge cannot pass 0.
    expect(data()[0]).toEqual([[0, 3], [5, 1]]);
    key(keyframeElement(0, 0), 'ArrowRight', { altKey: true, shiftKey: true });
    expect(data()[0]).toEqual([[1, 2], [5, 1]]);
  });

  it('should delete the selection with the Delete key', () => {
    component.select(0, 1);
    const removed = nextEvent('remove');
    key(keyframeElement(0, 1), 'Delete');
    expect(data()[0]).toEqual([[0, 2]]);
    expect(removed().keyframes[0]).toMatchObject({ layerIndex: 0, keyframeIndex: 1 });
    expect(component.getSelected().length).toBe(0);
  });

  it('should add a key frame after the focused one with Insert', () => {
    key(keyframeElement(0, 0), 'Insert');
    expect(data()[0]).toEqual([[0, 2], [2, 3], [5, 1]]);
    expect(component.layers[0].keyframes[1].selected).toBe(true);
  });

  describe('duplicating key frames', () => {
    it('should place the copy right after and move later key frames along', () => {
      component.renameKeyframe(0, 0, 'Walk');
      const duplicated = nextEvent('duplicate');
      const index = component.duplicateKeyframe(0, 0);
      expect(index).toBe(1);
      expect(data()[0]).toEqual([[0, 2], [2, 2], [7, 1]]);
      expect(component.layers[0].keyframes[1].label).toBe('Walk');
      expect(layerElement(0).$track.children.length).toBe(3);
      const detail = duplicated();
      expect(detail).toMatchObject({ layerIndex: 0, keyframeIndex: 1 });
      expect(detail.source).toMatchObject({ layerIndex: 0, keyframeIndex: 0 });
      expect(detail.shifted.map((s: any) => [s.keyframeIndex, s.keyframe.start, s.previousStart]))
        .toEqual([[2, 7, 5]]);
      // Other layers are untouched.
      expect(data()[1]).toEqual([[1, 3]]);
    });

    it('should copy only the duration and label', () => {
      component.layers[1].keyframes[0].id = 'keep-mine';
      component.select(1, 0);
      component.duplicateKeyframe(1, 0);
      const copy = component.layers[1].keyframes[1];
      expect(Object.keys(copy).sort()).toEqual(['duration', 'start']);
      expect(data()[1]).toEqual([[1, 3], [4, 3]]);
    });

    it('should not move key frames that are not in the way', () => {
      const duplicated = nextEvent('duplicate');
      component.duplicateKeyframe(0, 1);
      expect(data()[0]).toEqual([[0, 2], [5, 1], [6, 1]]);
      expect(duplicated().shifted).toEqual([]);
    });

    it('should return -1 for a missing key frame', () => {
      expect(component.duplicateKeyframe(0, 5)).toBe(-1);
      expect(component.duplicateKeyframe(4, 0)).toBe(-1);
    });

    it('should duplicate, select and focus with Ctrl+D', () => {
      const event = new KeyboardEvent('keydown', {
        key: 'd', ctrlKey: true, bubbles: true, composed: true, cancelable: true,
      });
      keyframeElement(0, 1).dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(data()[0]).toEqual([[0, 2], [5, 1], [6, 1]]);
      expect(component.getSelected().map((r) => [r.layerIndex, r.keyframeIndex])).toEqual([[0, 2]]);
    });

    it('should not duplicate on D without Ctrl', () => {
      key(keyframeElement(0, 1), 'd');
      expect(data()[0]).toEqual([[0, 2], [5, 1]]);
    });

    it('should duplicate from the context menu', async () => {
      const menu = vi.spyOn(PgOverlayContextMenu, 'open').mockResolvedValue({ value: 'duplicate' });
      bar(0, 0).dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5,
      }));
      await connected();
      const items = (menu.mock.calls[0][0] as any).items as any[];
      expect(items.map((i) => i.label)).toContain('Duplicate Key Frame');
      expect(data()[0]).toEqual([[0, 2], [2, 2], [7, 1]]);
      expect(component.getSelected().map((r) => [r.layerIndex, r.keyframeIndex])).toEqual([[0, 1]]);
      menu.mockRestore();
    });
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
    pointer(bar(0, 1), 'pointermove', 100 + FRAME_PX * 2);
    expect(data()[0]).toEqual([[0, 2], [7, 1]]);
    const change = nextEvent('change');
    key(keyframeElement(0, 1), 'Escape');
    pointer(bar(0, 1), 'pointerup', 100 + FRAME_PX * 2);
    expect(data()[0]).toEqual([[0, 2], [5, 1]]);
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
      expect(keyframeElement(0, 1).getAttribute('aria-label')).toBe('Intro, start 0.208s, duration 0.042s');
      expect(renamed()).toMatchObject({ layerIndex: 0, keyframeIndex: 1, label: 'Intro', previousLabel: '' });
    });

    it('should remove the label key when empty', () => {
      component.renameKeyframe(0, 1, 'Intro');
      const renamed = nextEvent('renamekeyframe');
      expect(component.renameKeyframe(0, 1, '')).toBe(true);
      expect('label' in component.layers[0].keyframes[1]).toBe(false);
      expect(keyframeElement(0, 1).$text.textContent).toBe('');
      expect(keyframeElement(0, 1).getAttribute('aria-label')).toBe('Key frame 2, start 0.208s, duration 0.042s');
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

  describe('scrolling to key frames', () => {
    // A 400 x 100 view at the page origin; the labels take 128px on the
    // left and the ruler 28px on top (scroll padding).
    let scroll: HTMLElement;
    let position: { left: number, top: number };

    beforeEach(() => {
      scroll = component.shadowRoot!.querySelector('[part=scroll]') as HTMLElement;
      position = { left: 0, top: 0 };
      Object.defineProperty(scroll, 'scrollLeft', { configurable: true, get: () => position.left, set: (v) => { position.left = v; } });
      Object.defineProperty(scroll, 'scrollTop', { configurable: true, get: () => position.top, set: (v) => { position.top = v; } });
      Object.defineProperty(scroll, 'clientWidth', { configurable: true, value: 400 });
      Object.defineProperty(scroll, 'clientHeight', { configurable: true, value: 100 });
      scroll.getBoundingClientRect = () => ({
        left: 0, top: 0, right: 400, bottom: 100, width: 400, height: 100, x: 0, y: 0, toJSON() {},
      });
      const computed = window.getComputedStyle;
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element: Element, pseudo?: string | null) => {
        const style = computed(element, pseudo);
        if (element !== scroll) { return style; }
        return { ...style, scrollPaddingLeft: '128px', scrollPaddingTop: '28px' } as CSSStyleDeclaration;
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    // Key frame (layerIndex, keyframeIndex) laid out at content x / y,
    // moved by the scroll position.
    function place(layerIndex: number, keyframeIndex: number, x: number, y: number, width: number, height = 24) {
      keyframeElement(layerIndex, keyframeIndex).getBoundingClientRect = () => {
        const left = x - position.left;
        const top = y - position.top;
        return { left, top, right: left + width, bottom: top + height, width, height, x: left, y: top, toJSON() {} };
      };
    }

    it('should scroll right just enough to show a key frame past the view', () => {
      place(0, 1, 600, 28, 32);
      component.scrollToKeyframe(0, 1);
      // Its right edge at the view's right edge.
      expect(position).toEqual({ left: 232, top: 0 });
    });

    it('should scroll left to clear the sticky layer labels', () => {
      position.left = 300;
      place(0, 0, 200, 28, 32);
      component.scrollToKeyframe(0, 0);
      // Its left edge just right of the labels.
      expect(position.left).toBe(72);
    });

    it('should scroll vertically to clear the ruler and show lower layers', () => {
      place(1, 0, 200, 120, 32, 40);
      component.scrollToKeyframe(1, 0);
      expect(position).toEqual({ left: 0, top: 60 });
      position.top = 60;
      place(0, 0, 200, 40, 24);
      component.scrollToKeyframe(0, 0);
      expect(position.top).toBe(12);
    });

    it('should show the start of a key frame wider than the view', () => {
      place(0, 0, 600, 28, 1000);
      component.scrollToKeyframe(0, 0);
      expect(position.left).toBe(472);
    });

    it('should not scroll for a key frame in view or one that does not exist', () => {
      place(0, 0, 200, 40, 32);
      component.scrollToKeyframe(0, 0);
      component.scrollToKeyframe(5, 0);
      component.scrollToKeyframe(0, 9);
      expect(position).toEqual({ left: 0, top: 0 });
    });

    it('should scroll when selecting with scroll, and not by default', () => {
      place(0, 1, 600, 28, 32);
      component.select(0, 1);
      expect(position.left).toBe(0);
      component.select(0, 1, { scroll: true });
      expect(position.left).toBe(232);
      expect(component.getSelected().map((ref) => ref.keyframeIndex)).toEqual([1]);
    });

    it('should scroll the key frame focused from the keyboard', () => {
      place(0, 1, 600, 28, 32);
      key(keyframeElement(0, 0), 'ArrowRight');
      expect(layerElement(0).shadowRoot!.activeElement).toBe(keyframeElement(0, 1));
      expect(position.left).toBe(232);
    });
  });

  it('should follow layer changes made directly to the data', () => {
    component.layers[1].keyframes.push({ start: 10, duration: 1 });
    expect(layerElement(1).$track.children.length).toBe(2);
    component.layers[0].keyframes[0].start = 1;
    expect(keyframeElement(0, 0).start).toBe(1);
  });
});
