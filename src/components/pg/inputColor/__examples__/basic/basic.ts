import { Component, Part } from '@pictogrammers/element';
import PgInputColor from '../../inputColor';

import template from './basic.html';
import style from './basic.css';

@Component({
  selector: 'x-pg-input-color-basic',
  template,
  style
})
export default class XPgInputColorBasic extends HTMLElement {
  @Part() $input: PgInputColor;
  @Part() $input1: HTMLSpanElement;
  @Part() $change1: HTMLSpanElement;
  @Part() $format1: HTMLSpanElement;

  connectedCallback() {
    this.$input.addEventListener('input', (e: any) => {
      const { value, rgb } = e.detail;
      this.$input1.textContent = `${value} rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    });
    this.$input.addEventListener('change', (e: any) => {
      this.$change1.textContent = e.detail.value;
    });
    this.$input.addEventListener('format', (e: any) => {
      this.$format1.textContent = e.detail.format;
    });
  }
}
