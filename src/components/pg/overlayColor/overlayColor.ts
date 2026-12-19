import { Component, Part, Prop } from '@pictogrammers/element';

import PgOverlay from '../overlay/overlay';
import { Hsv, clamp, hsvToRgb, normalizeColor, parseColor, rgbToHex, rgbToHsv } from './utils';

import template from './overlayColor.html';
import style from './overlayColor.css';

@Component({
  selector: 'pg-overlay-color',
  template,
  style
})
export default class PgOverlayColor extends PgOverlay {
  @Part() $overlay: HTMLDivElement;
  @Part() $wheel: HTMLDivElement;
  @Part() $ring: HTMLDivElement;
  @Part() $square: HTMLDivElement;
  @Part() $original: HTMLButtonElement;
  @Part() $current: HTMLSpanElement;
  @Part() $hex: HTMLSpanElement;

  @Prop() source: HTMLElement | null = null;
  /** Starting color, any format `parseColor` reads. */
  @Prop() value: string = '#000000';

  /**
   * Called with the `#RRGGBB` color each time it changes while the overlay is
   * open, and with the starting color again if the overlay is cancelled.
   */
  onInput: ((value: string) => void) | null = null;

  // Hue and saturation are kept as set: a grey or black color has none of
  // its own, so converting from hex every time would lose them.
  #hsv: Hsv = { h: 0, s: 0, v: 0 };
  #original = '#000000';
  #emitted = '#000000';
  #closed = false;
  #initialized = false;

  connectedCallback() {
    if (this.#initialized) return;
    this.#initialized = true;

    this.#original = normalizeColor(this.value);
    this.#emitted = this.#original;
    this.#hsv = rgbToHsv(parseColor(this.#original)!);
    this.$original.style.background = this.#original;
    this.$original.setAttribute('aria-label', `Original color ${this.#original}`);
    this.$original.title = 'Revert to the original color';
    this.#update();

    this.$ring.addEventListener('pointerdown', this.#handleRingDown.bind(this));
    this.$square.addEventListener('pointerdown', this.#handleSquareDown.bind(this));
    this.$ring.addEventListener('keydown', this.#handleRingKey.bind(this));
    this.$square.addEventListener('keydown', this.#handleSquareKey.bind(this));
    this.$original.addEventListener('click', () => this.#setHex(this.#original));
    this.$overlay.addEventListener('keydown', this.#handleOverlayKey.bind(this));
    this.$overlay.addEventListener('toggle', this.#handleToggle.bind(this) as EventListener);

    this.$overlay.popover = 'auto';
    if (typeof this.$overlay.showPopover === 'function') {
      // @ts-ignore source (implicit anchor) is not in the DOM typings yet
      this.$overlay.showPopover({ source: this.source });
    }
    this.$square.focus();
  }

  /** The color as `#RRGGBB`. */
  getValue() {
    return rgbToHex(hsvToRgb(this.#hsv));
  }

  #setHsv(hsv: Partial<Hsv>) {
    this.#hsv = { ...this.#hsv, ...hsv };
    this.#update();
  }

  #setHex(hex: string) {
    const rgb = parseColor(hex);
    if (!rgb) return;
    this.#hsv = rgbToHsv(rgb);
    this.#update();
  }

  #update() {
    const { h, s, v } = this.#hsv;
    const hex = this.getValue();
    const style = this.$overlay.style;
    style.setProperty('--pg-_overlay-color-hue', `${h}`);
    style.setProperty('--pg-_overlay-color-saturation', `${s}`);
    style.setProperty('--pg-_overlay-color-value', `${v}`);
    style.setProperty('--pg-_overlay-color-color', hex);

    const hue = Math.round(h) % 360;
    this.$ring.setAttribute('aria-valuenow', `${hue}`);
    this.$ring.setAttribute('aria-valuetext', `${hue} degrees`);
    const saturation = Math.round(s * 100);
    const brightness = Math.round(v * 100);
    this.$square.setAttribute('aria-valuenow', `${saturation}`);
    this.$square.setAttribute('aria-valuetext', `Saturation ${saturation}%, brightness ${brightness}%`);

    this.$current.style.background = hex;
    this.$hex.textContent = hex;

    if (hex !== this.#emitted) {
      this.#emitted = hex;
      this.onInput?.(hex);
    }
  }

  // Pointer ------------------------------------------------------------------

  #drag(e: PointerEvent, target: HTMLElement, move: (e: PointerEvent) => void) {
    if (e.button !== 0) return;
    e.preventDefault();
    target.focus();
    target.setPointerCapture?.(e.pointerId);
    move(e);
    const handleMove = (ev: PointerEvent) => move(ev);
    const handleUp = () => {
      target.removeEventListener('pointermove', handleMove);
      target.removeEventListener('pointerup', handleUp);
      target.removeEventListener('pointercancel', handleUp);
    };
    target.addEventListener('pointermove', handleMove);
    target.addEventListener('pointerup', handleUp);
    target.addEventListener('pointercancel', handleUp);
  }

  #handleRingDown(e: PointerEvent) {
    // Only the band outside the square's corners picks a hue
    const wheel = this.$wheel.getBoundingClientRect();
    const square = this.$square.getBoundingClientRect();
    const dx = e.clientX - (wheel.left + wheel.width / 2);
    const dy = e.clientY - (wheel.top + wheel.height / 2);
    if (Math.hypot(dx, dy) < (square.width * Math.SQRT2) / 2) return;
    this.#drag(e, this.$ring, (ev) => {
      const rect = this.$wheel.getBoundingClientRect();
      const x = ev.clientX - (rect.left + rect.width / 2);
      const y = ev.clientY - (rect.top + rect.height / 2);
      // 0deg at the top, clockwise, to match the conic-gradient
      const angle = (Math.atan2(x, -y) * 180) / Math.PI;
      this.#setHsv({ h: (angle + 360) % 360 });
    });
  }

  #handleSquareDown(e: PointerEvent) {
    this.#drag(e, this.$square, (ev) => {
      const rect = this.$square.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      this.#setHsv({
        s: clamp((ev.clientX - rect.left) / rect.width, 0, 1),
        v: clamp(1 - (ev.clientY - rect.top) / rect.height, 0, 1),
      });
    });
  }

  // Keyboard -----------------------------------------------------------------

  #handleRingKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 10 : 1;
    const h = Math.round(this.#hsv.h);
    let next: number;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = h + step;
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = h - step;
        break;
      case 'PageUp':
        next = h + 10;
        break;
      case 'PageDown':
        next = h - 10;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = 359;
        break;
      default:
        return;
    }
    e.preventDefault();
    // Hue goes around the circle
    this.#setHsv({ h: ((next % 360) + 360) % 360 });
  }

  #handleSquareKey(e: KeyboardEvent) {
    const step = (e.shiftKey ? 10 : 1) / 100;
    const { s, v } = this.#hsv;
    const round = (n: number) => clamp(Math.round(n * 100) / 100, 0, 1);
    switch (e.key) {
      case 'ArrowRight':
        this.#setHsv({ s: round(s + step) });
        break;
      case 'ArrowLeft':
        this.#setHsv({ s: round(s - step) });
        break;
      case 'ArrowUp':
        this.#setHsv({ v: round(v + step) });
        break;
      case 'ArrowDown':
        this.#setHsv({ v: round(v - step) });
        break;
      case 'PageUp':
        this.#setHsv({ v: round(v + 0.1) });
        break;
      case 'PageDown':
        this.#setHsv({ v: round(v - 0.1) });
        break;
      case 'Home':
        this.#setHsv({ s: 0 });
        break;
      case 'End':
        this.#setHsv({ s: 1 });
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  #handleOverlayKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      // Handled here so the popover's own Escape does not commit the color
      e.preventDefault();
      e.stopPropagation();
      this.#cancel();
    } else if (e.key === 'Enter' && e.target !== this.$original) {
      e.preventDefault();
      this.#finish(this.getValue(), true);
    }
  }

  // Closing ------------------------------------------------------------------

  #handleToggle(e: ToggleEvent) {
    // Light dismiss (a click elsewhere) keeps the color; focus stays where
    // the user clicked.
    if (e.newState === 'closed') {
      this.#finish(this.getValue(), false);
    }
  }

  #cancel() {
    if (this.#closed) return;
    this.#setHex(this.#original);
    this.#finish(undefined, true);
  }

  #finish(result: string | undefined, restoreFocus: boolean) {
    if (this.#closed) return;
    this.#closed = true;
    try {
      // Already hidden after a light dismiss; older browsers throw then
      this.$overlay.hidePopover?.();
    } catch {
      // ignore
    }
    this.close(result);
    if (restoreFocus) {
      this.source?.focus();
    }
  }
}
