import { Component, Part } from '@pictogrammers/element';

import template from './properties.html';
import style from './properties.css';

@Component({
  selector: 'pg-properties',
  style,
  template
})
export default class PgProperties extends HTMLElement {
  @Part() $properties: HTMLDivElement;
}
