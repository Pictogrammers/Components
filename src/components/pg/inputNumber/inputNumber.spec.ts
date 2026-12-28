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
    expect(props.length).toBe(11);
    expect(props).toContain('name');
    expect(props).toContain('value');
    expect(props).toContain('min');
    expect(props).toContain('max');
    expect(props).toContain('step');
    expect(props).toContain('placeholder');
    expect(props).toContain('readOnly');
    expect(props).toContain('disableButtons');
    expect(props).toContain('label');
    expect(props).toContain('prefixText');
    expect(props).toContain('prefixPath');
  });

  it('should hide the prefix by default', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    const { $prefix, $layout } = component;
    expect($prefix.hidden).toBe(true);
    expect($layout.classList.contains('prefix')).toBe(false);
  });

  it('should show prefix text', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.prefixText = 'W';
    const { $prefix, $prefixText, $prefixIcon, $layout } = component;
    expect($prefix.hidden).toBe(false);
    expect($prefixText.hidden).toBe(false);
    expect($prefixText.textContent).toEqual('W');
    expect($prefixIcon.hidden).toBe(true);
    expect($layout.classList.contains('prefix')).toBe(true);
  });

  it('should show a prefix icon from prefix-path', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.setAttribute('prefix-path', 'M3,3V21H21V3');
    const { $prefix, $prefixText, $prefixIcon } = component;
    expect(component.prefixPath).toEqual('M3,3V21H21V3');
    expect($prefix.hidden).toBe(false);
    expect($prefixIcon.hidden).toBe(false);
    expect($prefixIcon.path).toEqual('M3,3V21H21V3');
    expect($prefixText.hidden).toBe(true);
  });

  it('should hide the prefix again when cleared', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    component.prefixText = 'X';
    component.prefixText = '';
    expect(component.$prefix.hidden).toBe(true);
    expect(component.$layout.classList.contains('prefix')).toBe(false);
  });

  describe('scrub', () => {
    // MouseEvent with a pointerId, so it doesn't rely on jsdom's PointerEvent
    const pointer = ($el: Element, type: string, init: MouseEventInit = {}) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init });
      Object.defineProperty(e, 'pointerId', { value: 1 });
      $el.dispatchEvent(e);
      return e;
    };
    const setup = () => {
      const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
      component.prefixText = 'X';
      component.value = 5;
      const input = vi.fn();
      const change = vi.fn();
      component.addEventListener('input', input);
      component.addEventListener('change', change);
      return { component, $prefix: component.$prefix, input, change };
    };

    it('should step by dragging the prefix', () => {
      const { $prefix, input, change } = setup();
      pointer($prefix, 'pointerdown', { clientX: 100 });
      pointer($prefix, 'pointermove', { clientX: 105 });
      pointer($prefix, 'pointermove', { clientX: 110 });
      expect(input).toHaveBeenCalledTimes(2);
      expect(input.mock.calls[1][0].detail.value).toBe(15);
      expect(change).not.toHaveBeenCalled();
      pointer($prefix, 'pointerup', { clientX: 110 });
      expect(change).toHaveBeenCalledTimes(1);
      expect(change.mock.calls[0][0].detail.value).toBe(15);
    });

    it('should step down dragging left', () => {
      const { $prefix, input } = setup();
      pointer($prefix, 'pointerdown', { clientX: 100 });
      pointer($prefix, 'pointermove', { clientX: 96 });
      expect(input.mock.calls[0][0].detail.value).toBe(1);
    });

    it('should not scrub before the pointer moves past the threshold', () => {
      const { $prefix, input, change } = setup();
      pointer($prefix, 'pointerdown', { clientX: 100 });
      pointer($prefix, 'pointermove', { clientX: 102 });
      pointer($prefix, 'pointerup', { clientX: 102 });
      expect(input).not.toHaveBeenCalled();
      expect(change).not.toHaveBeenCalled();
      // A click still focuses the input through the label
      const click = pointer($prefix, 'click');
      expect(click.defaultPrevented).toBe(false);
    });

    it('should swallow the click that ends a drag', () => {
      const { $prefix } = setup();
      pointer($prefix, 'pointerdown', { clientX: 100 });
      pointer($prefix, 'pointermove', { clientX: 120 });
      pointer($prefix, 'pointerup', { clientX: 120 });
      expect(pointer($prefix, 'click').defaultPrevented).toBe(true);
      // Only that one
      expect(pointer($prefix, 'click').defaultPrevented).toBe(false);
    });

    it('should scrub 10 steps per pixel with shift', () => {
      const { $prefix, input } = setup();
      pointer($prefix, 'pointerdown', { clientX: 100 });
      pointer($prefix, 'pointermove', { clientX: 103, shiftKey: true });
      expect(input.mock.calls[0][0].detail.value).toBe(35);
    });

    it('should stop at max and respond at once when moving back', () => {
      const { component, $prefix, input } = setup();
      component.max = 10;
      pointer($prefix, 'pointerdown', { clientX: 100 });
      pointer($prefix, 'pointermove', { clientX: 200 });
      expect(input.mock.calls.at(-1)![0].detail.value).toBe(10);
      pointer($prefix, 'pointermove', { clientX: 199 });
      expect(input.mock.calls.at(-1)![0].detail.value).toBe(9);
    });

    it('should round decimal steps', () => {
      const { component, $prefix, input } = setup();
      component.value = 0;
      component.step = 0.1;
      pointer($prefix, 'pointerdown', { clientX: 100 });
      pointer($prefix, 'pointermove', { clientX: 103 });
      expect(input.mock.calls[0][0].detail.value).toBe(0.3);
    });

    it('should not scrub when read-only', () => {
      const { component, $prefix, input } = setup();
      component.readOnly = true;
      pointer($prefix, 'pointerdown', { clientX: 100 });
      pointer($prefix, 'pointermove', { clientX: 120 });
      expect(input).not.toHaveBeenCalled();
    });

    it('should ignore buttons other than the primary', () => {
      const { $prefix, input } = setup();
      pointer($prefix, 'pointerdown', { clientX: 100, button: 2 });
      pointer($prefix, 'pointermove', { clientX: 120 });
      expect(input).not.toHaveBeenCalled();
    });

    it('should not dispatch change when it ends where it started', () => {
      const { $prefix, input, change } = setup();
      pointer($prefix, 'pointerdown', { clientX: 100 });
      pointer($prefix, 'pointermove', { clientX: 110 });
      pointer($prefix, 'pointermove', { clientX: 100 });
      pointer($prefix, 'pointerup', { clientX: 100 });
      expect(input).toHaveBeenCalledTimes(2);
      expect(change).not.toHaveBeenCalled();
    });
  });

  it('should make the prefix a label for the input', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    const { $prefix, $input } = component;
    expect($prefix.htmlFor).toEqual($input.id);
    // Stays before the input, so the buttons still follow it
    expect($prefix.nextElementSibling).toBe($input);
  });

  it('should name the input with label', () => {
    const component = selectComponent<PgInputNumber>(PG_INPUT_NUMBER);
    const { $input } = component;
    expect($input.hasAttribute('aria-label')).toBe(false);
    component.label = 'Width';
    expect($input.getAttribute('aria-label')).toEqual('Width');
    component.label = '';
    expect($input.hasAttribute('aria-label')).toBe(false);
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
