import { selectComponent, selectPart, getProps } from '@pictogrammers/element';

import './pane';
import PgPane from './pane';

const PG_PANE = 'pg-pane';

describe('pg-pane', () => {

  beforeEach(() => {
    var c = document.createElement(PG_PANE);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_PANE)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_PANE);
    expect(props.length).toBe(7);
    expect(props).toContain('label');
    expect(props).toContain('minSize');
    expect(props).toContain('defaultSize');
    expect(props).toContain('size');
    expect(props).toContain('hide');
    expect(props).toContain('popout');
    expect(props).toContain('floating');
  });

  it('should have no header without popout', () => {
    const component = selectComponent<PgPane>(PG_PANE);
    component.label = 'Layers';
    expect(selectPart<HTMLElement>(component, 'header').classList.contains('hide')).toBe(true);
  });

  it('should show the label and a pop out button with popout', () => {
    const component = selectComponent<PgPane>(PG_PANE);
    component.label = 'Layers';
    component.popout = true;
    expect(selectPart<HTMLElement>(component, 'header').classList.contains('hide')).toBe(false);
    expect(selectPart<HTMLElement>(component, 'label').textContent).toBe('Layers');
    const button = selectPart<HTMLButtonElement>(component, 'popout');
    expect(button.getAttribute('aria-label')).toBe('Pop out Layers');
    expect(button.title).toBe('Pop out');
  });

  it('should float with its button and dispatch floatingchange', () => {
    const component = selectComponent<PgPane>(PG_PANE);
    component.label = 'Layers';
    component.popout = true;
    const fn = vi.fn();
    component.addEventListener('floatingchange', fn);
    const button = selectPart<HTMLButtonElement>(component, 'popout');
    button.click();
    expect(component.floating).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0].detail).toEqual({ floating: true });
    expect(fn.mock.calls[0][0].bubbles).toBe(true);
    // Floating: the button closes the panel, which is a dialog.
    expect(button.getAttribute('aria-label')).toBe('Close Layers');
    expect(component.getAttribute('role')).toBe('dialog');
    expect(component.getAttribute('aria-label')).toBe('Layers');
    button.click();
    expect(component.floating).toBe(false);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn.mock.calls[1][0].detail).toEqual({ floating: false });
    expect(button.getAttribute('aria-label')).toBe('Pop out Layers');
    expect(component.hasAttribute('role')).toBe(false);
  });

  it('should dispatch labelchange when its label or popout changes', () => {
    const component = selectComponent<PgPane>(PG_PANE);
    const fn = vi.fn();
    component.addEventListener('labelchange', fn);
    component.label = 'Layers';
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0].detail).toEqual({ label: 'Layers', popout: false });
    expect(fn.mock.calls[0][0].bubbles).toBe(true);
    component.popout = true;
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn.mock.calls[1][0].detail).toEqual({ label: 'Layers', popout: true });
  });

  it('should show its header while floating, even without popout', () => {
    const component = selectComponent<PgPane>(PG_PANE);
    component.floating = true;
    expect(selectPart<HTMLElement>(component, 'header').classList.contains('hide')).toBe(false);
    component.floating = false;
    expect(selectPart<HTMLElement>(component, 'header').classList.contains('hide')).toBe(true);
  });

  it('should report header drags only while floating', () => {
    const component = selectComponent<PgPane>(PG_PANE);
    component.popout = true;
    const header = selectPart<HTMLElement>(component, 'header');
    const Pointer = (window as any).PointerEvent ?? MouseEvent;
    const pointer = (target: Element, type: string, x: number, y: number) => {
      target.dispatchEvent(new Pointer(type, { bubbles: true, cancelable: true, composed: true, button: 0, clientX: x, clientY: y }));
    };
    const events: string[] = [];
    const moves: any[] = [];
    component.addEventListener('floatdragstart', () => events.push('start'));
    component.addEventListener('floatdrag', (e: any) => moves.push(e.detail));
    component.addEventListener('floatdragend', () => events.push('end'));

    pointer(header, 'pointerdown', 10, 10);
    pointer(header, 'pointermove', 30, 15);
    pointer(header, 'pointerup', 30, 15);
    expect(events).toEqual([]);

    component.floating = true;
    pointer(header, 'pointerdown', 10, 10);
    expect(component.classList.contains('moving')).toBe(true);
    pointer(header, 'pointermove', 30, 15);
    pointer(header, 'pointerup', 30, 15);
    expect(events).toEqual(['start', 'end']);
    expect(moves).toEqual([{ dx: 20, dy: 5 }]);
    expect(component.classList.contains('moving')).toBe(false);

    // The close button doesn't drag.
    pointer(selectPart<HTMLElement>(component, 'popout'), 'pointerdown', 10, 10);
    expect(events).toEqual(['start', 'end']);
  });

  it('should default to shown', () => {
    const component = selectComponent<PgPane>(PG_PANE);
    expect(component.hide).toBe(false);
    expect(component.classList.contains('hide')).toBe(false);
  });

  it('should hide and dispatch hidechange', () => {
    const component = selectComponent<PgPane>(PG_PANE);
    const fn = vi.fn();
    component.addEventListener('hidechange', fn);
    component.hide = true;
    expect(component.classList.contains('hide')).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0].detail).toEqual({ hide: true });
    component.hide = false;
    expect(component.classList.contains('hide')).toBe(false);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn.mock.calls[1][0].detail).toEqual({ hide: false });
  });

});
