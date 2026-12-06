import { Component, Prop, Part } from '@pictogrammers/element';

import PgNodeInputText, { runValidate } from '../nodeInputText/nodeInputText';
import template from './nodeEditorText.html';
import style from './nodeEditorText.css';

@Component({
  selector: 'pg-node-editor-text',
  style,
  template,
})
export default class PgNodeEditorText extends HTMLElement {

  static type = 'Text';

  @Prop() label: string = '';
  @Prop() value: string = '';
  @Prop() name: string = '';
  // (value, index) => string[] of suggestions for the typed text (arg
  // `oninput`); index is always undefined for a single field
  @Prop() suggest: any = null;
  // (value, index) => string | null error message (arg `onvalidate`)
  @Prop() validate: any = null;

  @Part() $label: HTMLSpanElement;
  @Part() $input: PgNodeInputText;

  #initialized = false;
  // The text as typed; this.value is the value set from outside
  #text = '';

  connectedCallback() {
    if (this.#initialized) return;
    this.#initialized = true;
    // The field shows the suggestions and the message; this editor supplies them
    this.$input.suggest = (value: string) => typeof this.suggest === 'function'
      ? this.suggest(value, undefined)
      : [];
    this.$input.addEventListener('change', (e: any) => {
      e.stopPropagation();
      this.#text = e.detail.value;
      this.#runValidate();
      this.dispatchEvent(new CustomEvent('change', {
        detail: {
          value: e.detail.value,
        }
      }));
    });
    this.$input.addEventListener('input', (e: any) => {
      e.stopPropagation();
      this.#text = e.detail.value;
      this.#runValidate();
      this.dispatchEvent(new CustomEvent('input', {
        detail: {
          value: e.detail.value,
        }
      }));
    });
  }

  render(changes: any) {
    if (changes.label) {
      this.$label.textContent = this.label;
    }
    if (changes.value) {
      this.$input.value = this.value;
      this.#text = this.value;
    }
    if (changes.value || changes.validate) {
      this.#runValidate();
    }
  }

  #runValidate() {
    this.$input.error = runValidate(this.validate, this.#text, undefined);
  }

  get height() {
    return 2;
  }

  focus() {
    this.$input.focus();
  }
}
