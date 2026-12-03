import { Component, Part } from '@pictogrammers/element';
import PgAccordion from '../../accordion';
import PgAccordionItem from '../../../accordionItem/accordionItem';

import template from './basic.html';

@Component({
  selector: 'x-pg-accordion-basic',
  template
})
export default class XPgAccordionBasic extends HTMLElement {

  @Part() $multiple: PgAccordion;
  @Part() $value: HTMLSpanElement;

  connectedCallback() {
    this.$multiple.addEventListener('toggle', this.handleToggle.bind(this));
  }

  handleToggle(e: CustomEvent) {
    const $item = e.target as PgAccordionItem;
    this.$value.innerText = `${$item.label} ${e.detail.open ? 'opened' : 'closed'}`;
  }
}
