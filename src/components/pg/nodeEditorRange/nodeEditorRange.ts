import { Component, Prop, Part } from '@pictogrammers/element';

import template from './nodeEditorRange.html';
import style from './nodeEditorRange.css';

@Component({
  selector: 'pg-node-editor-range',
  style,
  template,
})
export default class PgNodeEditorRange extends HTMLElement {

  static type = 'Range';

  @Prop() label: string = '';
  @Prop() value: number = 0;
  @Prop() name: string = '';
  @Prop() min: number = 0;
  @Prop() max: number = 100;
  @Prop() step: number = 1;

  @Part() $label: HTMLSpanElement;
  @Part() $range: HTMLInputElement;
  @Part() $number: HTMLInputElement;
  @Part() $decrement: HTMLButtonElement;
  @Part() $increment: HTMLButtonElement;

  #initialized = false;

  connectedCallback() {
    if (this.#initialized) return;
    this.#initialized = true;
    // Native input/change events are composed; keep them inside and emit
    // { detail: { value } } like the other editors.
    this.$range.addEventListener('input', (e) => {
      e.stopPropagation();
      this.#set(this.$range.valueAsNumber, 'input');
    });
    this.$range.addEventListener('change', (e) => {
      e.stopPropagation();
      this.#emit('change');
    });
    this.$number.addEventListener('input', (e) => {
      e.stopPropagation();
      // Partial entries ("", "-") are left alone until they parse.
      const value = this.$number.valueAsNumber;
      if (Number.isNaN(value)) return;
      this.#set(value, 'input', false);
    });
    this.$number.addEventListener('change', (e) => {
      e.stopPropagation();
      const value = this.$number.valueAsNumber;
      this.#set(Number.isNaN(value) ? this.value : value, 'change');
    });
    this.$decrement.addEventListener('click', () => {
      this.#set(this.value - this.step, 'change');
    });
    this.$increment.addEventListener('click', () => {
      this.#set(this.value + this.step, 'change');
    });
  }

  // Clamp to min/max and snap to the step grid that starts at min.
  #normalize(value: number): number {
    const { min, max } = this;
    const step = this.step > 0 ? this.step : 1;
    const decimals = (`${step}`.split('.')[1] ?? '').length;
    const snapped = Math.round((value - min) / step) * step + min;
    const clamped = Math.min(Math.max(snapped, min), max);
    return Number(clamped.toFixed(decimals));
  }

  #set(value: number, type: 'input' | 'change', syncNumber = true) {
    this.value = this.#normalize(value);
    this.$range.value = `${this.value}`;
    if (syncNumber) {
      this.$number.value = `${this.value}`;
    }
    this.#emit(type);
  }

  #emit(type: 'input' | 'change') {
    this.dispatchEvent(new CustomEvent(type, {
      detail: {
        value: this.value,
      }
    }));
  }

  #syncButtons() {
    this.$decrement.disabled = this.value <= this.min;
    this.$increment.disabled = this.value >= this.max;
  }

  render(changes: any) {
    if (changes.label) {
      this.$label.textContent = this.label;
    }
    if (changes.min || changes.max || changes.step) {
      for (const $input of [this.$range, this.$number]) {
        $input.min = `${this.min}`;
        $input.max = `${this.max}`;
        $input.step = `${this.step}`;
      }
    }
    if (changes.value || changes.min || changes.max || changes.step) {
      this.$range.value = `${this.value}`;
      // Don't rewrite the text while the user is typing in it
      if (this.shadowRoot?.activeElement !== this.$number) {
        this.$number.value = `${this.value}`;
      }
      this.#syncButtons();
    }
  }

  get height() {
    return 2;
  }

  focus() {
    this.$range.focus();
  }
}
