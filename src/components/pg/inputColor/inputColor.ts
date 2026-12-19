import { Component, Part, Prop, normalizeBoolean } from '@pictogrammers/element';

import PgOverlayColor from '../overlayColor/overlayColor';
import { Rgb, clamp, normalizeColor, parseColor, rgbToHex } from '../overlayColor/utils';

import template from './inputColor.html';
import style from './inputColor.css';

export type InputColorFormat = 'rgb' | 'hex';

function normalizeFormat(value: any): InputColorFormat {
  return `${value}`.toLowerCase() === 'hex' ? 'hex' : 'rgb';
}

@Component({
  selector: 'pg-input-color',
  style,
  template
})
export default class PgInputColor extends HTMLElement {
  @Prop() name: string = '';
  /** Always `#RRGGBB`; any format `parseColor` reads is accepted. */
  @Prop() value: string = '#000000';
  /** Which fields are shown: `rgb` (default) or `hex`. */
  @Prop(normalizeFormat) format: InputColorFormat = 'rgb';
  @Prop(normalizeBoolean) readOnly: boolean = false;
  /** Accessible name for the whole field. */
  @Prop() label: string = '';

  @Part() $layout: HTMLDivElement;
  @Part() $swatch: HTMLButtonElement;
  @Part() $swatchColor: HTMLSpanElement;
  @Part() $rgb: HTMLDivElement;
  @Part() $red: HTMLInputElement;
  @Part() $green: HTMLInputElement;
  @Part() $blue: HTMLInputElement;
  @Part() $hex: HTMLInputElement;
  @Part() $format: HTMLButtonElement;

  #hex = '#000000';
  #committed = '#000000';
  #open = false;
  #initialized = false;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    for (const $input of [this.$red, this.$green, this.$blue]) {
      $input.addEventListener('input', this.#handleRgbInput.bind(this));
      $input.addEventListener('change', this.#handleRgbChange.bind(this));
    }
    this.$hex.addEventListener('input', this.#handleHexInput.bind(this));
    this.$hex.addEventListener('change', this.#handleHexChange.bind(this));
    this.$format.addEventListener('click', this.#handleFormatClick.bind(this));
    this.$swatch.addEventListener('click', this.#handleSwatchClick.bind(this));
  }

  render(changes) {
    if (changes.value) {
      const hex = normalizeColor(this.value);
      // #input() sets #hex first, so a difference means the value was set
      // from outside: that is the new color to compare `change` against.
      // A parent echoing the value back from `input` changes nothing.
      if (hex !== this.#hex) {
        this.#hex = hex;
        this.#committed = hex;
      }
      this.#syncFields();
    }
    if (changes.format) {
      const hex = this.format === 'hex';
      this.$rgb.hidden = hex;
      this.$hex.hidden = !hex;
      this.$format.textContent = hex ? 'HEX' : 'RGB';
      this.$format.setAttribute('aria-label', hex ? 'Format hex, switch to RGB' : 'Format RGB, switch to hex');
    }
    if (changes.readOnly) {
      for (const $input of [this.$red, this.$green, this.$blue, this.$hex]) {
        $input.readOnly = this.readOnly;
      }
      this.$swatch.disabled = this.readOnly;
      this.$layout.classList.toggle('readonly', this.readOnly);
    }
    if (changes.label) {
      this.$layout.setAttribute('aria-label', this.label || 'Color');
    }
  }

  /** Writes the color into every field but the one being typed in. */
  #syncFields() {
    const rgb = parseColor(this.#hex)!;
    const active = this.shadowRoot?.activeElement;
    const set = ($input: HTMLInputElement, value: string) => {
      if ($input !== active) {
        $input.value = value;
      }
    };
    set(this.$red, `${rgb.r}`);
    set(this.$green, `${rgb.g}`);
    set(this.$blue, `${rgb.b}`);
    set(this.$hex, this.#hex);
    this.$swatchColor.style.background = this.#hex;
    this.$swatch.setAttribute('aria-label', `Choose color, current ${this.#hex}`);
  }

  #dispatch(type: 'input' | 'change') {
    this.dispatchEvent(new CustomEvent(type, {
      detail: {
        value: this.#hex,
        rgb: parseColor(this.#hex),
        name: this.name,
      }
    }));
  }

  /** Updates the value from inside the component and dispatches `input`. */
  #input(hex: string) {
    if (hex === this.#hex) return;
    this.#hex = hex;
    this.value = hex;
    this.#dispatch('input');
  }

  /** Dispatches `change` if the value moved since the last `change`. */
  #commit() {
    if (this.#hex === this.#committed) return;
    this.#committed = this.#hex;
    this.#dispatch('change');
  }

  #readRgb(): Rgb | null {
    const values = [this.$red, this.$green, this.$blue].map(($input) => $input.value.trim());
    if (values.some((v) => v === '' || !/^\d+$/.test(v))) {
      return null;
    }
    const [r, g, b] = values.map((v) => clamp(parseInt(v, 10), 0, 255));
    return { r, g, b };
  }

  #handleRgbInput(e: Event) {
    e.stopPropagation();
    const rgb = this.#readRgb();
    if (rgb) {
      this.#input(rgbToHex(rgb));
    }
  }

  #handleRgbChange(e: Event) {
    e.stopPropagation();
    // Leaving a field: show the clamped / restored number
    const rgb = parseColor(this.#hex)!;
    const $input = e.target as HTMLInputElement;
    const channel = $input === this.$red ? 'r' : $input === this.$green ? 'g' : 'b';
    $input.value = `${rgb[channel]}`;
    this.#commit();
  }

  #handleHexInput(e: Event) {
    e.stopPropagation();
    const rgb = parseColor(this.$hex.value);
    this.$hex.setAttribute('aria-invalid', rgb ? 'false' : 'true');
    if (rgb) {
      this.#input(rgbToHex(rgb));
    }
  }

  #handleHexChange(e: Event) {
    e.stopPropagation();
    // An unreadable entry goes back to the last good color
    this.$hex.value = this.#hex;
    this.$hex.setAttribute('aria-invalid', 'false');
    this.#commit();
  }

  #handleFormatClick() {
    const previous = this.format;
    this.format = previous === 'rgb' ? 'hex' : 'rgb';
    this.dispatchEvent(new CustomEvent('format', {
      detail: {
        format: this.format,
        previousFormat: previous,
      }
    }));
  }

  async #handleSwatchClick() {
    if (this.readOnly || this.#open) return;
    this.#open = true;
    this.$swatch.setAttribute('aria-expanded', 'true');
    const result = await PgOverlayColor.open({
      source: this.$swatch,
      value: this.#hex,
      onInput: (hex: string) => this.#input(hex),
    });
    this.#open = false;
    this.$swatch.setAttribute('aria-expanded', 'false');
    if (typeof result === 'string') {
      this.#input(normalizeColor(result));
    }
    // Cancelled: the overlay already restored the starting color
    this.#commit();
  }
}
