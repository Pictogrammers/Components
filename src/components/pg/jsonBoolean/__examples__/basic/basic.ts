import { Component, Part } from '@pictogrammers/element';

import PgJsonBoolean from '../../jsonBoolean';

import template from './basic.html';

@Component({
  selector: 'x-pg-json-boolean-basic',
  template
})
export default class XPgJsonBooleanBasic extends HTMLElement {
  @Part() $json: PgJsonBoolean;
  @Part() $output: HTMLSpanElement;

  connectedCallback() {
    this.$json.key = 'active';
    this.$json.value = true;
    this.$json.addEventListener('update', (e: any) => {
      const { key, value } = e.detail;
      this.$output.textContent = `${key}: ${value}`;
    });
  }
}
