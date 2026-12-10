import { selectComponent, getProps } from '@pictogrammers/element';

import './button';
import PgButton from './button';

const PG_BUTTON = 'pg-button';

describe('pg-button', () => {

  beforeEach(() => {
    var c = document.createElement(PG_BUTTON);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_BUTTON)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_BUTTON);
    expect(props.length).toBe(6);
    expect(props).toContain('variant');
    expect(props).toContain('active');
    expect(props).toContain('block');
    expect(props).toContain('start');
    expect(props).toContain('center');
    expect(props).toContain('end');
  });

  it('should delegate focus to the inner button', () => {
    expect(PgButton.delegatesFocus).toBe(true);
  });

  it('should focus the inner button', () => {
    const component = selectComponent<PgButton>(PG_BUTTON);
    component.focus();
    expect(component.shadowRoot!.activeElement).toBe(component.$button);
  });

});
