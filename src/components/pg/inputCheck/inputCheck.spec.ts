import { selectComponent } from '@pictogrammers/element';

import './inputCheck';
import PgInputCheck from './inputCheck';

const PG_INPUT_CHECK = 'pg-input-check';

describe('pg-input-check', () => {

  beforeEach(() => {
    var c = document.createElement(PG_INPUT_CHECK);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_INPUT_CHECK)).toBeDefined();
  });

  it('should toggle value on click', () => {
    const component = selectComponent<PgInputCheck>(PG_INPUT_CHECK);
    const change = vi.fn();
    component.addEventListener('change', change);
    component.$button.click();
    expect(component.value).toBe(true);
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('should be read-only with the read-only attribute', () => {
    const component = selectComponent<PgInputCheck>(PG_INPUT_CHECK);
    const { $button } = component;
    component.setAttribute('read-only', '');
    expect(component.readOnly).toBe(true);
    expect($button.classList.contains('readonly')).toBe(true);
    component.setAttribute('read-only', 'false');
    expect(component.readOnly).toBe(false);
    expect($button.classList.contains('readonly')).toBe(false);
    component.setAttribute('read-only', '');
    component.removeAttribute('read-only');
    expect(component.readOnly).toBe(false);
    expect($button.classList.contains('readonly')).toBe(false);
  });

  it('should not toggle when read-only', () => {
    const component = selectComponent<PgInputCheck>(PG_INPUT_CHECK);
    const change = vi.fn();
    component.addEventListener('change', change);
    component.setAttribute('read-only', '');
    component.$button.click();
    expect(component.value).toBe(false);
    expect(change).not.toHaveBeenCalled();
  });

});
