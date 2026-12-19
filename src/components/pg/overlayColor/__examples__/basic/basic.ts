import { Component, Part } from '@pictogrammers/element';

import PgOverlayColor from '../../overlayColor';

import template from './basic.html';
import style from './basic.css';

@Component({
  selector: 'x-pg-overlay-color-basic',
  template,
  style
})
export default class XPgOverlayColorBasic extends HTMLElement {
  @Part() $button: HTMLButtonElement;
  @Part() $swatch: HTMLSpanElement;
  @Part() $live: HTMLElement;
  @Part() $result: HTMLElement;

  #value = '#4F8FF9';
  #open = false;

  connectedCallback() {
    this.$swatch.style.background = this.#value;
    this.$button.addEventListener('click', this.#handleClick.bind(this));
  }

  async #handleClick() {
    if (this.#open) return;
    this.#open = true;
    const result = await PgOverlayColor.open({
      source: this.$button,
      value: this.#value,
      onInput: (value: string) => {
        this.$live.textContent = value;
        this.$swatch.style.background = value;
      },
    });
    this.#open = false;
    // undefined: cancelled with Escape
    if (result !== undefined) {
      this.#value = result;
    }
    this.$result.textContent = `${result}`;
  }
}
