import { selectComponent, getProps } from '@pictogrammers/element';

import './inputColor';
import PgInputColor from './inputColor';
import PgOverlayColor from '../overlayColor/overlayColor';

const PG_INPUT_COLOR = 'pg-input-color';

function type($input: HTMLInputElement, value: string) {
  $input.focus();
  $input.value = value;
  $input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

function leave($input: HTMLInputElement) {
  $input.dispatchEvent(new Event('change', { bubbles: true }));
  $input.blur();
}

describe('pg-input-color', () => {

  beforeEach(() => {
    var c = document.createElement(PG_INPUT_COLOR);
    document.body.appendChild(c);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  function setup() {
    const component = selectComponent<PgInputColor>(PG_INPUT_COLOR);
    const input = vi.fn();
    const change = vi.fn();
    component.addEventListener('input', input);
    component.addEventListener('change', change);
    return { component, input, change };
  }

  it('should be registered', () => {
    expect(customElements.get(PG_INPUT_COLOR)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_INPUT_COLOR);
    expect(props.sort()).toEqual(['format', 'label', 'name', 'readOnly', 'value']);
  });

  it('should default to RGB with the toggle on the right', () => {
    const { component } = setup();
    const { $rgb, $hex, $format, $layout } = component;
    expect(component.format).toBe('rgb');
    expect($rgb.hidden).toBe(false);
    expect($hex.hidden).toBe(true);
    expect($format.textContent).toBe('RGB');
    expect($layout.lastElementChild).toBe($format);
    expect(component.$red.value).toBe('0');
  });

  it('should show the value in every field', () => {
    const { component } = setup();
    component.value = '#4f8ff9';
    expect(component.$red.value).toBe('79');
    expect(component.$green.value).toBe('143');
    expect(component.$blue.value).toBe('249');
    expect(component.$hex.value).toBe('#4F8FF9');
    expect(component.$swatchColor.style.background).toContain('rgb(79, 143, 249)');
    expect(component.$swatch.getAttribute('aria-label')).toBe('Choose color, current #4F8FF9');
  });

  it('should switch format with the toggle and dispatch format', () => {
    const { component } = setup();
    const format = vi.fn();
    component.addEventListener('format', format);
    component.$format.click();
    expect(component.format).toBe('hex');
    expect(component.$rgb.hidden).toBe(true);
    expect(component.$hex.hidden).toBe(false);
    expect(component.$format.textContent).toBe('HEX');
    expect(component.$format.getAttribute('aria-label')).toBe('Format hex, switch to RGB');
    expect(format.mock.calls[0][0].detail).toEqual({ format: 'hex', previousFormat: 'rgb' });
    component.$format.click();
    expect(component.format).toBe('rgb');
    expect(component.$format.getAttribute('aria-label')).toBe('Format RGB, switch to hex');
  });

  it('should not dispatch format when the prop is set', () => {
    const { component } = setup();
    const format = vi.fn();
    component.addEventListener('format', format);
    component.format = 'hex';
    expect(component.$hex.hidden).toBe(false);
    component.setAttribute('format', 'HEX');
    expect(component.format).toBe('hex');
    component.setAttribute('format', 'nonsense');
    expect(component.format).toBe('rgb');
    expect(format).not.toHaveBeenCalled();
  });

  it('should dispatch input while typing RGB and change on leaving', () => {
    const { component, input, change } = setup();
    component.name = 'accent';
    type(component.$red, '255');
    expect(input).toHaveBeenCalledTimes(1);
    expect(input.mock.calls[0][0].detail).toEqual({
      value: '#FF0000', rgb: { r: 255, g: 0, b: 0 }, name: 'accent',
    });
    expect(component.value).toBe('#FF0000');
    expect(component.$hex.value).toBe('#FF0000');
    expect(change).not.toHaveBeenCalled();
    leave(component.$red);
    expect(change).toHaveBeenCalledTimes(1);
    expect(change.mock.calls[0][0].detail.value).toBe('#FF0000');
    // Leaving again without a change sends nothing
    leave(component.$red);
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('should still send change when a parent echoes the value from input', () => {
    const { component, change } = setup();
    component.addEventListener('input', (e: any) => {
      component.value = e.detail.value;
    });
    type(component.$blue, '255');
    leave(component.$blue);
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('should not send change for a value set from outside', () => {
    const { component, change } = setup();
    component.value = '#FFFFFF';
    leave(component.$red);
    expect(change).not.toHaveBeenCalled();
  });

  it('should clamp RGB above 255 and ignore empty fields', () => {
    const { component, input } = setup();
    type(component.$green, '999');
    expect(component.value).toBe('#00FF00');
    leave(component.$green);
    expect(component.$green.value).toBe('255');
    type(component.$green, '');
    expect(input).toHaveBeenCalledTimes(1);
    leave(component.$green);
    expect(component.$green.value).toBe('255');
  });

  it('should not rewrite the field being typed in', () => {
    const { component } = setup();
    component.format = 'hex';
    type(component.$hex, '#abc');
    expect(component.value).toBe('#AABBCC');
    expect(component.$hex.value).toBe('#abc');
    leave(component.$hex);
    expect(component.$hex.value).toBe('#AABBCC');
  });

  it('should mark an invalid hex and restore the last color on leaving', () => {
    const { component, input, change } = setup();
    component.value = '#123456';
    component.format = 'hex';
    type(component.$hex, '#12');
    expect(component.$hex.getAttribute('aria-invalid')).toBe('true');
    expect(input).not.toHaveBeenCalled();
    leave(component.$hex);
    expect(component.$hex.value).toBe('#123456');
    expect(component.$hex.getAttribute('aria-invalid')).toBe('false');
    expect(change).not.toHaveBeenCalled();
  });

  it('should be read-only with the read-only attribute', () => {
    const { component } = setup();
    component.setAttribute('read-only', '');
    expect(component.readOnly).toBe(true);
    expect(component.$red.readOnly).toBe(true);
    expect(component.$hex.readOnly).toBe(true);
    expect(component.$swatch.disabled).toBe(true);
    component.removeAttribute('read-only');
    expect(component.$red.readOnly).toBe(false);
    expect(component.$swatch.disabled).toBe(false);
  });

  it('should name the group with label', () => {
    const { component } = setup();
    expect(component.$layout.getAttribute('role')).toBe('group');
    expect(component.$layout.getAttribute('aria-label')).toBe('Color');
    component.label = 'Accent color';
    expect(component.$layout.getAttribute('aria-label')).toBe('Accent color');
    expect(component.$red.getAttribute('aria-label')).toBe('Red');
    expect(component.$hex.getAttribute('aria-label')).toBe('Hex');
  });

  describe('picker', () => {

    function mockOpen(result: string | undefined, live: string[] = []) {
      let resolve: (value: any) => void = () => {};
      const open = vi.spyOn(PgOverlayColor, 'open').mockImplementation((props: any) => {
        live.forEach((hex) => props.onInput(hex));
        return new Promise((r) => { resolve = r; });
      });
      return { open, finish: () => resolve(result) };
    }

    it('should open from the swatch with the current color', async () => {
      const { component, change } = setup();
      component.value = '#123456';
      const { open, finish } = mockOpen('#ABCDEF');
      component.$swatch.click();
      expect(open).toHaveBeenCalledTimes(1);
      const props = open.mock.calls[0][0] as any;
      expect(props.source).toBe(component.$swatch);
      expect(props.value).toBe('#123456');
      expect(component.$swatch.getAttribute('aria-expanded')).toBe('true');
      // A second click while open does nothing
      component.$swatch.click();
      expect(open).toHaveBeenCalledTimes(1);
      finish();
      await vi.waitFor(() => expect(change).toHaveBeenCalledTimes(1));
      expect(component.value).toBe('#ABCDEF');
      expect(change.mock.calls[0][0].detail.value).toBe('#ABCDEF');
      expect(component.$swatch.getAttribute('aria-expanded')).toBe('false');
    });

    it('should update live and send one change when the picker closes', async () => {
      const { component, input, change } = setup();
      const { finish } = mockOpen('#00FF00', ['#110000', '#00FF00']);
      component.$swatch.click();
      expect(input).toHaveBeenCalledTimes(2);
      expect(component.value).toBe('#00FF00');
      expect(change).not.toHaveBeenCalled();
      finish();
      await vi.waitFor(() => expect(change).toHaveBeenCalledTimes(1));
      expect(input).toHaveBeenCalledTimes(2);
    });

    it('should send no change when the picker is cancelled', async () => {
      const { component, input, change } = setup();
      component.value = '#123456';
      // The overlay restores the starting color before resolving undefined
      const { finish } = mockOpen(undefined, ['#FFFFFF', '#123456']);
      component.$swatch.click();
      finish();
      await vi.waitFor(() => expect(component.$swatch.getAttribute('aria-expanded')).toBe('false'));
      expect(component.value).toBe('#123456');
      expect(input).toHaveBeenCalledTimes(2);
      expect(change).not.toHaveBeenCalled();
    });

    it('should not open when read-only', () => {
      const { component } = setup();
      const { open } = mockOpen('#FFFFFF');
      component.readOnly = true;
      component.$swatch.click();
      expect(open).not.toHaveBeenCalled();
    });

  });

});
