import { Component, Part } from '@pictogrammers/element';
import PgInputToggle from '../../inputToggle';

import style from './basic.css';
import template from './basic.html';

@Component({
  selector: 'x-pg-input-toggle-basic',
  style,
  template
})
export default class XPgInputToggleBasic extends HTMLElement {

  @Part() $input: PgInputToggle;
  @Part() $value: HTMLSpanElement;

  connectedCallback() {
    this.$input.addEventListener('change', this.handleChange.bind(this));
  }

  handleChange(e: CustomEvent) {
    this.$value.innerText = `${e.detail.value}`;
  }
}
