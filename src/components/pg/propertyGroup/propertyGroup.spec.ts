import { selectComponent, getProps } from '@pictogrammers/element';

import './propertyGroup';
import PgPropertyGroup from './propertyGroup';

const PG_PROPERTY_GROUP = 'pg-property-group';

describe('pg-property-group', () => {

  beforeEach(() => {
    var c = document.createElement(PG_PROPERTY_GROUP);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_PROPERTY_GROUP)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_PROPERTY_GROUP);
    expect(props.length).toBe(3);
    expect(props).toContain('label');
    expect(props).toContain('collapsible');
    expect(props).toContain('collapsed');
  });

  it('should hide the header without a label', () => {
    const component = selectComponent<PgPropertyGroup>(PG_PROPERTY_GROUP);
    expect(component.$header.hidden).toBe(true);
    expect(component.$group.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('should render the label and name the group with it', () => {
    const component = selectComponent<PgPropertyGroup>(PG_PROPERTY_GROUP);
    component.label = 'Layout';
    expect(component.$header.hidden).toBe(false);
    expect(component.$label.textContent).toEqual('Layout');
    expect(component.$group.getAttribute('aria-labelledby')).toEqual('label');
  });

  it('should not be collapsible by default', () => {
    const component = selectComponent<PgPropertyGroup>(PG_PROPERTY_GROUP);
    const fn = vi.fn();
    component.addEventListener('toggle', fn);
    expect(component.$toggle.hidden).toBe(true);
    component.$label.click();
    expect(component.collapsed).toBe(false);
    expect(component.$content.hidden).toBe(false);
    expect(fn).not.toHaveBeenCalled();
  });

  it('should ignore collapsed unless collapsible', () => {
    const component = selectComponent<PgPropertyGroup>(PG_PROPERTY_GROUP);
    component.collapsed = true;
    expect(component.$content.hidden).toBe(false);
    component.collapsible = true;
    expect(component.$content.hidden).toBe(true);
    expect(component.$toggle.getAttribute('aria-expanded')).toEqual('false');
  });

  it('should toggle from the button and dispatch toggle', () => {
    const component = selectComponent<PgPropertyGroup>(PG_PROPERTY_GROUP);
    component.collapsible = true;
    const fn = vi.fn();
    component.addEventListener('toggle', fn);
    expect(component.$toggle.hidden).toBe(false);
    expect(component.$toggle.getAttribute('aria-expanded')).toEqual('true');
    component.$toggle.click();
    expect(component.collapsed).toBe(true);
    expect(component.$content.hidden).toBe(true);
    expect(component.$toggle.getAttribute('aria-expanded')).toEqual('false');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0].detail.collapsed).toBe(true);
    expect(fn.mock.calls[0][0].bubbles).toBe(true);
  });

  it('should toggle from the label', () => {
    const component = selectComponent<PgPropertyGroup>(PG_PROPERTY_GROUP);
    component.collapsible = true;
    component.$label.click();
    expect(component.collapsed).toBe(true);
    component.$label.click();
    expect(component.collapsed).toBe(false);
    expect(component.$content.hidden).toBe(false);
  });

  it('should read collapsible and collapsed from attributes', () => {
    const component = selectComponent<PgPropertyGroup>(PG_PROPERTY_GROUP);
    component.setAttribute('collapsible', '');
    component.setAttribute('collapsed', '');
    expect(component.collapsible).toBe(true);
    expect(component.collapsed).toBe(true);
    expect(component.$content.hidden).toBe(true);
  });

});
