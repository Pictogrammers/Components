import { selectComponent, getProps } from '@pictogrammers/element';

import './property';
import PgProperty from './property';

const PG_PROPERTY = 'pg-property';

// slotchange is dispatched asynchronously
const nextTick = () => new Promise((resolve) => setTimeout(resolve));

describe('pg-property', () => {

  beforeEach(() => {
    var c = document.createElement(PG_PROPERTY);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_PROPERTY)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_PROPERTY);
    expect(props.length).toBe(2);
    expect(props).toContain('label');
    expect(props).toContain('columns');
  });

  it('should render the label and name the group with it', () => {
    const component = selectComponent<PgProperty>(PG_PROPERTY);
    component.label = 'Size';
    const { $label, $property } = component;
    expect($label.textContent).toEqual('Size');
    expect($label.title).toEqual('Size');
    expect($label.hidden).toBe(false);
    expect($property.getAttribute('role')).toEqual('group');
    expect($property.getAttribute('aria-labelledby')).toEqual('label');
  });

  it('should span the whole row without a label', () => {
    const component = selectComponent<PgProperty>(PG_PROPERTY);
    const { $label, $property } = component;
    expect($label.hidden).toBe(true);
    expect($property.classList.contains('no-label')).toBe(true);
    expect($property.hasAttribute('role')).toBe(false);
    expect($property.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('should default to one column', () => {
    const component = selectComponent<PgProperty>(PG_PROPERTY);
    expect(component.$fields.style.getPropertyValue('--pg-property-columns')).toEqual('1');
  });

  it('should make one column per field', async () => {
    const component = selectComponent<PgProperty>(PG_PROPERTY);
    component.appendChild(document.createElement('input'));
    component.appendChild(document.createElement('input'));
    await nextTick();
    expect(component.$fields.style.getPropertyValue('--pg-property-columns')).toEqual('2');
  });

  it('should use columns over the field count', async () => {
    const component = selectComponent<PgProperty>(PG_PROPERTY);
    component.appendChild(document.createElement('div'));
    component.appendChild(document.createElement('div'));
    component.columns = 1;
    await nextTick();
    expect(component.$fields.style.getPropertyValue('--pg-property-columns')).toEqual('1');
  });

  it('should read columns from the attribute', () => {
    const component = selectComponent<PgProperty>(PG_PROPERTY);
    component.setAttribute('columns', '3');
    expect(component.columns).toBe(3);
    expect(component.$fields.style.getPropertyValue('--pg-property-columns')).toEqual('3');
  });

});
