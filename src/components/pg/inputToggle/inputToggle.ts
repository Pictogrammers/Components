import { Component, Prop, Part, normalizeBoolean, normalizeString } from '@pictogrammers/element';

import template from './inputToggle.html';
import style from './inputToggle.css';

// @pictogrammers/element <= 0.0.87 normalizeBoolean passes "true" / "false" strings through.
const isTrue = (value: any) => [true, 'true'].includes(value);

@Component({
  selector: 'pg-input-toggle',
  style,
  template
})
export default class PgInputToggle extends HTMLElement {
  @Prop(normalizeBoolean) value: boolean = false;
  @Prop(normalizeBoolean) disabled: boolean = false;
  @Prop(normalizeBoolean) readOnly: boolean = false;
  @Prop(normalizeString) name: string = '';

  @Part() $button: HTMLButtonElement;

  #initialized: boolean = false;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    this.$button.addEventListener('click', this.#handleClick.bind(this));
  }

  focus() {
    this.$button.focus();
  }

  #handleClick() {
    // CSS pointer-events only blocks the mouse; also ignore keyboard activation
    if (isTrue(this.readOnly) || isTrue(this.disabled)) {
      return;
    }
    this.value = !isTrue(this.value);
    this.dispatchEvent(
      new CustomEvent('change', {
        detail: {
          value: this.value,
          name: this.name,
        }
      })
    );
  }

  render(changes) {
    if (changes.value) {
      const value = isTrue(this.value);
      this.$button.setAttribute('aria-checked', `${value}`);
      this.$button.classList.toggle('checked', value);
    }
    if (changes.disabled) {
      this.$button.disabled = isTrue(this.disabled);
    }
    if (changes.readOnly) {
      const readOnly = isTrue(this.readOnly);
      this.$button.classList.toggle('readonly', readOnly);
      if (readOnly) {
        this.$button.setAttribute('aria-readonly', 'true');
      } else {
        this.$button.removeAttribute('aria-readonly');
      }
    }
  }
}
