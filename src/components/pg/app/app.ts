import { Component, Part, Prop, Local } from '@pictogrammers/element';

import template from './app.html';
import style from './app.css';

@Component({
  selector: 'pg-app',
  style,
  template
})
export default class PgApp extends HTMLElement {
  @Part() $logo: HTMLButtonElement;
  @Part() $home: HTMLDivElement;

  connectedCallback() {
    this.$logo.addEventListener('click', this.#handleClick.bind(this));
  }

  #handleClick() {
    this.$logo.classList.toggle('selected');
    this.$home.classList.toggle('hide');
  }

  /**
   * Show the `home` slot over `main`.
   */
  showHome() {
    this.$logo.classList.toggle('selected', true);
    this.$home.classList.toggle('hide', false);
  }

  /**
   * Hide the `home` slot, revealing `main`.
   */
  hideHome() {
    this.$logo.classList.toggle('selected', false);
    this.$home.classList.toggle('hide', true);
  }
}
