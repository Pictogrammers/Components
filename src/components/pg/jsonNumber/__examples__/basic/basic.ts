import { Component, Part } from '@pictogrammers/element';

import PgJsonNumber from '../../jsonNumber';

import template from './basic.html';

@Component({
  selector: 'x-pg-json-number-basic',
  template
})
export default class XPgJsonNumberBasic extends HTMLElement {
  @Part() $json: PgJsonNumber;
  @Part() $output: HTMLSpanElement;

  connectedCallback() {
    this.$json.key = 'age';
    this.$json.value = 12;
    this.$json.addEventListener('update', (e: any) => {
      const { key, value } = e.detail;
      this.$output.textContent = `${key}: ${value}`;
    });
  }
}
