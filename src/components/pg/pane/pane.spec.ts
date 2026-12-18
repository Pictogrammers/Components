import { selectComponent, getProps } from '@pictogrammers/element';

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
    expect(props.length).toBe(5);
    expect(props).toContain('label');
    expect(props).toContain('minSize');
    expect(props).toContain('defaultSize');
    expect(props).toContain('size');
    expect(props).toContain('hide');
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
