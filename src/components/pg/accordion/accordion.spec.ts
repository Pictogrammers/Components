import { getProps } from '@pictogrammers/element';

import './accordion';
import '../accordionItem/accordionItem';
import PgAccordion from './accordion';
import PgAccordionItem from '../accordionItem/accordionItem';

const PG_ACCORDION = 'pg-accordion';

describe('pg-accordion', () => {

  let $accordion: PgAccordion;
  let items: PgAccordionItem[];

  beforeEach(() => {
    document.body.innerHTML = `
      <pg-accordion>
        <pg-accordion-item label="One" open>1</pg-accordion-item>
        <pg-accordion-item label="Two">2</pg-accordion-item>
        <pg-accordion-item label="Three" disabled>3</pg-accordion-item>
        <pg-accordion-item label="Four">4</pg-accordion-item>
      </pg-accordion>
    `;
    $accordion = document.querySelector(PG_ACCORDION) as PgAccordion;
    items = Array.from(document.querySelectorAll('pg-accordion-item')) as PgAccordionItem[];
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_ACCORDION)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_ACCORDION);
    expect(props.length).toBe(1);
    expect(props).toContain('multiple');
  });

  it('should close other items in single mode', () => {
    items[1].$header.click();
    expect(items[1].open).toBe(true);
    expect(items[0].open).toBe(false);
  });

  it('should keep other items open in multiple mode', () => {
    $accordion.multiple = true;
    items[1].$header.click();
    expect(items[1].open).toBe(true);
    expect(items[0].open).toBe(true);
  });

  it('should move focus with arrow keys and skip disabled', () => {
    items[1].$header.focus();
    items[1].$header.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }));
    expect(items[3].shadowRoot?.activeElement).toBe(items[3].$header);
    items[3].$header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, composed: true }));
    expect(items[0].shadowRoot?.activeElement).toBe(items[0].$header);
  });

});
