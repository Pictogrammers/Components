import { selectComponent, getProps } from '@pictogrammers/element';

import './badge';
import PgBadge from './badge';

const PG_BADGE = 'pg-badge';

describe('pg-badge', () => {

  beforeEach(() => {
    var c = document.createElement(PG_BADGE);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_BADGE)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_BADGE);
    expect(props.length).toBe(5);
    expect(props).toContain('variant');
    expect(props).toContain('value');
    expect(props).toContain('max');
    expect(props).toContain('dot');
    expect(props).toContain('label');
  });

  it('should default to neutral', () => {
    const component = selectComponent<PgBadge>(PG_BADGE);
    expect(component.$badge.classList.contains('neutral')).toBe(true);
  });

  it('should render value', () => {
    const component = selectComponent<PgBadge>(PG_BADGE);
    component.value = '5';
    expect(component.$value.textContent).toEqual('5');
  });

  it('should cap numeric value at max', () => {
    const component = selectComponent<PgBadge>(PG_BADGE);
    component.max = 99;
    component.value = '120';
    expect(component.$value.textContent).toEqual('99+');
    component.value = '99';
    expect(component.$value.textContent).toEqual('99');
  });

  it('should hide content for dot', () => {
    const component = selectComponent<PgBadge>(PG_BADGE);
    component.value = '5';
    component.dot = true;
    expect(component.$badge.classList.contains('dot')).toBe(true);
    expect(component.$value.textContent).toEqual('');
  });

  it('should set accessible label', () => {
    const component = selectComponent<PgBadge>(PG_BADGE);
    component.label = 'Online';
    expect(component.$badge.getAttribute('aria-label')).toEqual('Online');
    expect(component.$badge.getAttribute('role')).toEqual('img');
  });

  it('should throw on invalid variant', () => {
    const component = selectComponent<PgBadge>(PG_BADGE);
    expect(() => { component.variant = 'nope'; }).toThrow();
  });

});
