import { Component, Part } from '@pictogrammers/element';
import PgInputRating from '../../inputRating';

import style from './basic.css';
import template from './basic.html';

@Component({
  selector: 'x-pg-input-rating-basic',
  style,
  template
})
export default class XPgInputRatingBasic extends HTMLElement {

  @Part() $input: PgInputRating;
  @Part() $value: HTMLSpanElement;

  connectedCallback() {
    this.$input.addEventListener('change', this.handleChange.bind(this));
  }

  handleChange(e: CustomEvent) {
    this.$value.innerText = `${e.detail.value}`;
  }
}
