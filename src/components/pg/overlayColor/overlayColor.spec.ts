import PgOverlayColor from './overlayColor';

const PG_OVERLAY_COLOR = 'pg-overlay-color';

function key($el: HTMLElement, key: string, init: KeyboardEventInit = {}) {
  $el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, ...init }));
}

describe('pg-overlay-color', () => {

  let source: HTMLButtonElement;

  beforeEach(() => {
    source = document.createElement('button');
    document.body.appendChild(source);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  function open(value = '#FF0000', onInput = vi.fn()) {
    const promise = PgOverlayColor.open({ source, value, onInput });
    const overlay = document.querySelector(PG_OVERLAY_COLOR) as PgOverlayColor;
    return { promise, overlay, onInput };
  }

  it('should be registered', () => {
    expect(customElements.get(PG_OVERLAY_COLOR)).toBeDefined();
  });

  it('should start from the value and focus the square', () => {
    const { overlay, onInput } = open('#00FF00');
    expect(overlay.getValue()).toBe('#00FF00');
    expect(overlay.$ring.getAttribute('aria-valuenow')).toBe('120');
    expect(overlay.$ring.getAttribute('aria-valuetext')).toBe('120 degrees');
    expect(overlay.$square.getAttribute('aria-valuetext')).toBe('Saturation 100%, brightness 100%');
    expect(overlay.$hex.textContent).toBe('#00FF00');
    expect(overlay.shadowRoot!.activeElement).toBe(overlay.$square);
    expect(overlay.$overlay.style.getPropertyValue('--pg-_overlay-color-hue')).toBe('120');
    // Opening is not a change
    expect(onInput).not.toHaveBeenCalled();
  });

  it('should label the parts', () => {
    const { overlay } = open();
    expect(overlay.$overlay.getAttribute('role')).toBe('dialog');
    expect(overlay.$overlay.getAttribute('aria-label')).toBe('Color picker');
    expect(overlay.$ring.getAttribute('role')).toBe('slider');
    expect(overlay.$ring.getAttribute('aria-label')).toBe('Hue');
    expect(overlay.$square.getAttribute('role')).toBe('slider');
    expect(overlay.$square.getAttribute('aria-label')).toBe('Saturation and brightness');
    expect(overlay.$original.getAttribute('aria-label')).toBe('Original color #FF0000');
  });

  it('should change hue with the keyboard on the wheel, wrapping around', () => {
    const { overlay, onInput } = open('#FF0000');
    key(overlay.$ring, 'ArrowRight');
    expect(overlay.$ring.getAttribute('aria-valuenow')).toBe('1');
    key(overlay.$ring, 'ArrowUp', { shiftKey: true });
    expect(overlay.$ring.getAttribute('aria-valuenow')).toBe('11');
    key(overlay.$ring, 'Home');
    key(overlay.$ring, 'ArrowLeft');
    expect(overlay.$ring.getAttribute('aria-valuenow')).toBe('359');
    key(overlay.$ring, 'PageDown');
    expect(overlay.$ring.getAttribute('aria-valuenow')).toBe('349');
    key(overlay.$ring, 'Home');
    expect(overlay.getValue()).toBe('#FF0000');
    expect(onInput).toHaveBeenLastCalledWith('#FF0000');
  });

  it('should change saturation and brightness with the keyboard on the square', () => {
    const { overlay, onInput } = open('#FF0000');
    key(overlay.$square, 'ArrowDown', { shiftKey: true });
    expect(overlay.$square.getAttribute('aria-valuetext')).toBe('Saturation 100%, brightness 90%');
    key(overlay.$square, 'ArrowLeft');
    expect(overlay.$square.getAttribute('aria-valuetext')).toBe('Saturation 99%, brightness 90%');
    key(overlay.$square, 'Home');
    expect(overlay.getValue()).toBe('#E6E6E6');
    expect(onInput).toHaveBeenLastCalledWith('#E6E6E6');
    key(overlay.$square, 'End');
    key(overlay.$square, 'PageUp');
    expect(overlay.getValue()).toBe('#FF0000');
  });

  it('should keep the hue while the color is black', () => {
    const { overlay } = open('#FF0000');
    key(overlay.$ring, 'Home');
    for (let i = 0; i < 12; i++) key(overlay.$ring, 'PageUp');
    expect(overlay.$ring.getAttribute('aria-valuenow')).toBe('120');
    // Brightness to 0 then back: still green
    for (let i = 0; i < 11; i++) key(overlay.$square, 'PageDown');
    expect(overlay.getValue()).toBe('#000000');
    for (let i = 0; i < 11; i++) key(overlay.$square, 'PageUp');
    expect(overlay.getValue()).toBe('#00FF00');
  });

  it('should resolve the color on Enter and focus the source', async () => {
    const { promise, overlay } = open('#FF0000');
    key(overlay.$ring, 'PageUp');
    key(overlay.$square, 'Enter');
    await expect(promise).resolves.toBe('#FF2A00');
    expect(overlay.isConnected).toBe(false);
    expect(document.activeElement).toBe(source);
  });

  it('should resolve undefined on Escape and restore the starting color', async () => {
    const { promise, overlay, onInput } = open('#FF0000');
    key(overlay.$ring, 'PageUp');
    expect(onInput).toHaveBeenLastCalledWith('#FF2A00');
    key(overlay.$ring, 'Escape');
    await expect(promise).resolves.toBeUndefined();
    expect(onInput).toHaveBeenLastCalledWith('#FF0000');
    expect(overlay.isConnected).toBe(false);
    expect(document.activeElement).toBe(source);
  });

  it('should keep the color on light dismiss', async () => {
    const { promise, overlay } = open('#FF0000');
    key(overlay.$square, 'ArrowDown', { shiftKey: true });
    const toggle = new Event('toggle') as any;
    toggle.newState = 'closed';
    overlay.$overlay.dispatchEvent(toggle);
    await expect(promise).resolves.toBe('#E60000');
  });

  it('should go back to the original color from its swatch', () => {
    const { overlay, onInput } = open('#FF0000');
    key(overlay.$ring, 'PageUp');
    overlay.$original.click();
    expect(overlay.getValue()).toBe('#FF0000');
    expect(onInput).toHaveBeenLastCalledWith('#FF0000');
  });

  it('should pick from the square with the pointer', () => {
    const { overlay } = open('#FF0000');
    vi.spyOn(overlay.$square, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0 } as DOMRect
    );
    const down = new MouseEvent('pointerdown', { clientX: 50, clientY: 25, button: 0, bubbles: true });
    overlay.$square.dispatchEvent(down);
    expect(overlay.$square.getAttribute('aria-valuetext')).toBe('Saturation 50%, brightness 75%');
    overlay.$square.dispatchEvent(new MouseEvent('pointermove', { clientX: 200, clientY: -10 }));
    expect(overlay.$square.getAttribute('aria-valuetext')).toBe('Saturation 100%, brightness 100%');
    overlay.$square.dispatchEvent(new MouseEvent('pointerup'));
    overlay.$square.dispatchEvent(new MouseEvent('pointermove', { clientX: 0, clientY: 100 }));
    expect(overlay.getValue()).toBe('#FF0000');
  });

  it('should pick hue from the ring but not from inside it', () => {
    const { overlay } = open('#FF0000');
    const box = (size: number, offset: number) => ({
      left: offset, top: offset, width: size, height: size,
      right: offset + size, bottom: offset + size, x: offset, y: offset,
    }) as DOMRect;
    vi.spyOn(overlay.$wheel, 'getBoundingClientRect').mockReturnValue(box(200, 0));
    vi.spyOn(overlay.$square, 'getBoundingClientRect').mockReturnValue(box(100, 50));
    // Inside the square's circle: ignored
    overlay.$ring.dispatchEvent(new MouseEvent('pointerdown', { clientX: 150, clientY: 100, button: 0 }));
    expect(overlay.$ring.getAttribute('aria-valuenow')).toBe('0');
    // Right of center on the ring: 90 degrees
    overlay.$ring.dispatchEvent(new MouseEvent('pointerdown', { clientX: 195, clientY: 100, button: 0 }));
    expect(overlay.$ring.getAttribute('aria-valuenow')).toBe('90');
    overlay.$ring.dispatchEvent(new MouseEvent('pointermove', { clientX: 100, clientY: 195 }));
    expect(overlay.$ring.getAttribute('aria-valuenow')).toBe('180');
  });

});
