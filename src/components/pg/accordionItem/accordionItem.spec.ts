import { selectComponent, getProps } from '@pictogrammers/element';

import './accordionItem';
import PgAccordionItem from './accordionItem';

const PG_ACCORDION_ITEM = 'pg-accordion-item';

describe('pg-accordion-item', () => {

  beforeEach(() => {
    var c = document.createElement(PG_ACCORDION_ITEM);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_ACCORDION_ITEM)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_ACCORDION_ITEM);
    expect(props.length).toBe(3);
    expect(props).toContain('label');
    expect(props).toContain('open');
    expect(props).toContain('disabled');
  });

  it('should render label', () => {
    const component = selectComponent<PgAccordionItem>(PG_ACCORDION_ITEM);
    component.label = 'Hello';
    expect(component.$label.textContent).toEqual('Hello');
  });

  it('should default to collapsed', () => {
    const component = selectComponent<PgAccordionItem>(PG_ACCORDION_ITEM);
    expect(component.$header.getAttribute('aria-expanded')).toEqual('false');
  });

  it('should toggle on click and dispatch toggle', () => {
    const component = selectComponent<PgAccordionItem>(PG_ACCORDION_ITEM);
    const fn = jest.fn();
    component.addEventListener('toggle', fn);
    component.$header.click();
    expect(component.open).toBe(true);
    expect(component.$header.getAttribute('aria-expanded')).toEqual('true');
    expect(fn.mock.calls[0][0].detail.open).toBe(true);
  });

  it('should not toggle when disabled', () => {
    const component = selectComponent<PgAccordionItem>(PG_ACCORDION_ITEM);
    component.disabled = true;
    expect(component.$header.disabled).toBe(true);
    component.$header.click();
    expect(component.open).toBe(false);
  });

});
