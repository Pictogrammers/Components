import { selectComponent, getProps } from '@pictogrammers/element';

import './inputNumber';
import '../buttonIncrement/buttonIncrement';
import '../icon/icon';
import PgInputNumber from './inputNumber';

const PG_INPUT_NUMBER = 'pg-input-number';

describe('pg-input-number', () => {

  beforeEach(() => {
    var c = document.createElement(PG_INPUT_NUMBER);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_INPUT_NUMBER)).toBeDefined();
  });

  it('should delegate focus to the inner input', () => {
    expect(PgInputNumber.delegatesFocus).toBe(true);
  });

  it('should only expose known props', () => {
    const props = getProps(PG_INPUT_NUMBER);
    expect(props.length).toBe(8);
    expect(props).toContain('name');
    expect(props).toContain('value');
    expect(props).toContain('min');
    expect(props).toContain('max');
    expect(props).toContain('step');
    expect(props).toContain('placeholder');
    expect(props).toContain('readOnly');
    expect(props).toContain('disableButtons');
  });

  it('should default value to 0', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    const { $input } = component;
    expect($input.value).toEqual('0');
  });

  it('should set value to 42', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.value = 42;
    const { $input } = component;
    expect($input.value).toEqual('42');
  });

  it('should set min and max', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.min = 1;
    component.max = 10;
    const { $input } = component;
    expect($input.min).toEqual('1');
    expect($input.max).toEqual('10');
  });

  it('should default placeholder to empty', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    const { $input } = component;
    expect($input.placeholder).toEqual('');
  });

  it('should set placeholder to "Hello World!"', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.placeholder = 'Hello World!';
    const { $input } = component;
    expect($input.placeholder).toEqual('Hello World!');
  });

  it('should stack plus above minus after the input', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    const { $input, $buttonPlus, $buttonMinus } = component;
    const $buttons = $input.nextElementSibling as HTMLElement;
    expect($buttons.getAttribute('part')).toBe('buttons');
    // Tab order matches the visual order: plus, then minus.
    expect([...$buttons.children]).toEqual([$buttonPlus, $buttonMinus]);
  });

  it('should name the plus and minus buttons', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    const { $buttonPlus, $buttonMinus } = component;
    expect($buttonPlus.$button.getAttribute('aria-label')).toBe('Increase');
    expect($buttonMinus.$button.getAttribute('aria-label')).toBe('Decrease');
  });

  it('should show the buttons by default', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    expect(component.disableButtons).toBe(false);
    expect(component.$buttons.hidden).toBe(false);
  });

  it('should hide the buttons with disableButtons', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.disableButtons = true;
    expect(component.$buttons.hidden).toBe(true);
    component.disableButtons = false;
    expect(component.$buttons.hidden).toBe(false);
  });

  it('should hide the buttons when readOnly', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.readOnly = true;
    expect(component.$buttons.hidden).toBe(true);
    component.readOnly = false;
    expect(component.$buttons.hidden).toBe(false);
  });

  it('should be read-only with the read-only attribute', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.setAttribute('read-only', '');
    expect(component.readOnly).toBe(true);
    expect(component.$input.readOnly).toBe(true);
    expect(component.$buttons.hidden).toBe(true);
    component.setAttribute('read-only', 'false');
    expect(component.readOnly).toBe(false);
    expect(component.$input.readOnly).toBe(false);
    expect(component.$buttons.hidden).toBe(false);
    component.setAttribute('read-only', '');
    component.removeAttribute('read-only');
    expect(component.readOnly).toBe(false);
    expect(component.$input.readOnly).toBe(false);
  });

  it('should keep the buttons hidden when disableButtons outlives readOnly', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.disableButtons = true;
    component.readOnly = true;
    component.readOnly = false;
    expect(component.$buttons.hidden).toBe(true);
  });

  it('should hide the buttons with the disable-buttons attribute', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.setAttribute('disable-buttons', '');
    expect(component.disableButtons).toBe(true);
    expect(component.$buttons.hidden).toBe(true);
    component.removeAttribute('disable-buttons');
    expect(component.disableButtons).toBe(false);
    expect(component.$buttons.hidden).toBe(false);
  });

});
