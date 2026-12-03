import { selectComponent, getProps } from '@pictogrammers/element';

import './inputToggle';
import PgInputToggle from './inputToggle';

const PG_INPUT_TOGGLE = 'pg-input-toggle';

describe('pg-input-toggle', () => {

  beforeEach(() => {
    var c = document.createElement(PG_INPUT_TOGGLE);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_INPUT_TOGGLE)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_INPUT_TOGGLE);
    expect(props.length).toBe(4);
    expect(props).toContain('value');
    expect(props).toContain('disabled');
    expect(props).toContain('readOnly');
    expect(props).toContain('name');
  });

  it('should default to off', () => {
    const component = selectComponent<PgInputToggle>(PG_INPUT_TOGGLE);
    const { $button } = component;
    expect($button.getAttribute('role')).toEqual('switch');
    expect($button.getAttribute('aria-checked')).toEqual('false');
  });

  it('should toggle on click and dispatch change', () => {
    const component = selectComponent<PgInputToggle>(PG_INPUT_TOGGLE);
    const { $button } = component;
    const fn = jest.fn();
    component.addEventListener('change', fn);
    $button.click();
    expect(component.value).toBe(true);
    expect($button.getAttribute('aria-checked')).toEqual('true');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0].detail.value).toBe(true);
    $button.click();
    expect(component.value).toBe(false);
  });

  it('should ignore clicks when read-only', () => {
    const component = selectComponent<PgInputToggle>(PG_INPUT_TOGGLE);
    const fn = jest.fn();
    component.addEventListener('change', fn);
    component.readOnly = true;
    component.$button.click();
    expect(component.value).toBe(false);
    expect(fn).not.toHaveBeenCalled();
    expect(component.$button.getAttribute('aria-readonly')).toEqual('true');
  });

  it('should disable the button', () => {
    const component = selectComponent<PgInputToggle>(PG_INPUT_TOGGLE);
    component.disabled = true;
    expect(component.$button.disabled).toBe(true);
  });

});
