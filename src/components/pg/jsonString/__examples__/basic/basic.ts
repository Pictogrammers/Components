import { Component, Part } from '@pictogrammers/element';

import PgJsonString from '../../jsonString';

import template from './basic.html';

@Component({
  selector: 'x-pg-json-string-basic',
  template
})
export default class XPgJsonStringBasic extends HTMLElement {
  @Part() $json: PgJsonString;
  @Part() $output: HTMLSpanElement;

  connectedCallback() {
    this.$json.key = 'name';
    this.$json.value = 'Dipper Pines';
    this.$json.addEventListener('update', (e: any) => {
      const { key, value } = e.detail;
      this.$output.textContent = `${key}: ${value}`;
    });
  }
}
