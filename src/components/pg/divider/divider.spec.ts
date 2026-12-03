import { selectComponent, getProps } from '@pictogrammers/element';

import './divider';
import PgDivider from './divider';

const PG_DIVIDER = 'pg-divider';

describe('pg-divider', () => {

  beforeEach(() => {
    var c = document.createElement(PG_DIVIDER);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_DIVIDER)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_DIVIDER);
    expect(props.length).toBe(1);
    expect(props).toContain('orientation');
  });

  it('should default to a horizontal separator', () => {
    const component = selectComponent<PgDivider>(PG_DIVIDER);
    const { $divider } = component;
    expect($divider.getAttribute('role')).toEqual('separator');
    expect($divider.getAttribute('aria-orientation')).toEqual('horizontal');
    expect($divider.classList.contains('horizontal')).toBe(true);
  });

  it('should support vertical', () => {
    const component = selectComponent<PgDivider>(PG_DIVIDER);
    component.orientation = 'vertical';
    const { $divider } = component;
    expect($divider.getAttribute('aria-orientation')).toEqual('vertical');
    expect($divider.classList.contains('vertical')).toBe(true);
  });

  it('should throw on invalid orientation', () => {
    const component = selectComponent<PgDivider>(PG_DIVIDER);
    expect(() => { component.orientation = 'diagonal'; }).toThrow();
  });

});
