import { Component, Prop, Part, normalizeBoolean, normalizeFloat } from '@pictogrammers/element';

import template from './inputNumber.html';
import style from './inputNumber.css';
import PgButtonIncrement from '../buttonIncrement/buttonIncrement';

@Component({
  selector: 'pg-input-number',
  style,
  template,
})
export default class PgInputNumber extends HTMLElement {
  // Focusing the host (or autofocus on it) focuses the inner <input>
  static delegatesFocus = true;

  @Prop() name: string = '';
  @Prop(normalizeFloat) value: number = 0;
  @Prop(normalizeFloat) min: number = -1 * Number.MAX_SAFE_INTEGER;
  @Prop(normalizeFloat) max: number = Number.MAX_SAFE_INTEGER;
  @Prop(normalizeFloat) step: number = 1;
  @Prop() placeholder: string = '';
  @Prop(normalizeBoolean) readOnly: boolean = false;
  @Prop(normalizeBoolean) disableButtons: boolean = false;

  @Part() $input: HTMLInputElement;
  @Part() $buttons: HTMLDivElement;
  @Part() $buttonMinus: PgButtonIncrement;
  @Part() $buttonPlus: PgButtonIncrement;

  connectedCallback() {
    // The buttons only hold icons, so name the inner <button> elements.
    // A label on the pg-button-increment host would not reach them.
    this.$buttonPlus.$button.setAttribute('aria-label', 'Increase');
    this.$buttonMinus.$button.setAttribute('aria-label', 'Decrease');
    this.$input.addEventListener('input', this.handleInput.bind(this));
    this.$input.addEventListener('change', this.handleChange.bind(this));
    this.$input.addEventListener('beforeinput', (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowUp':
          this.#triggerInput(this.value + this.step);
          break;
        case 'ArrowDown':
          this.#triggerInput(this.value - this.step);
          break;
      }
    });
    this.$buttonMinus.addEventListener('increment', (e: any) => {
      this.#triggerInput(this.value - this.step);
    });
    this.$buttonPlus.addEventListener('increment', (e: any) => {
      this.#triggerInput(this.value + this.step);
    });
    this.$buttonMinus.addEventListener('finish', (e: any) => {
      this.#triggerChange(this.value);
    });
    this.$buttonPlus.addEventListener('finish', (e: any) => {
      this.#triggerChange(this.value);
    });
  }

  focus(options?: FocusOptions) {
    this.$input.focus(options);
  }

  skipValue = false;

  render(changes) {
    if (changes.value && !this.skipValue) {
      this.$input.value = `${this.value}`;
    }
    if (changes.min) {
      this.$input.min = `${this.min}`;
    }
    if (changes.max) {
      this.$input.max = `${this.max}`;
    }
    if (changes.placeholder) {
      this.$input.placeholder = this.placeholder;
    }
    if (changes.readOnly) {
      this.$input.readOnly = this.readOnly;
    }
    if (changes.disableButtons || changes.readOnly) {
      // A read-only value can't be stepped, so the buttons go too
      this.$buttons.hidden = this.disableButtons || this.readOnly;
    }
    this.skipValue = false;
  }

  #triggerInput(value) {
    if (value < this.min || value > this.max) {
      return;
    }
    this.dispatchEvent(
      new CustomEvent('input', {
        detail: {
          value: value,
          name: this.name,
        }
      })
    );
  }

  handleInput(e) {
    e.stopPropagation();
    this.skipValue = true;
    const value = parseInt(e.target.value ?? '0', 10);
    this.#triggerInput(value);
  }

  #triggerChange(value) {
    if (value < this.min || value > this.max) {
      return;
    }
    this.dispatchEvent(
      new CustomEvent('change', {
        detail: {
          value: value,
          name: this.name,
        }
      })
    );
  }

  handleChange(e) {
    this.#triggerChange(e.target.value);
  }
}
