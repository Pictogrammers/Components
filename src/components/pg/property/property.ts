import { Component, Part, Prop, normalizeInt, normalizeString } from '@pictogrammers/element';

import template from './property.html';
import style from './property.css';

@Component({
  selector: 'pg-property',
  style,
  template
})
export default class PgProperty extends HTMLElement {
  @Prop(normalizeString) label: string = '';
  // 0 = one column per field
  @Prop(normalizeInt) columns: number = 0;

  @Part() $property: HTMLDivElement;
  @Part() $label: HTMLDivElement;
  @Part() $fields: HTMLDivElement;
  @Part() $slot: HTMLSlotElement;

  #initialized: boolean = false;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    this.$slot.addEventListener('slotchange', this.#updateColumns.bind(this));
  }

  render(changes) {
    if (changes.label) {
      const hasLabel = this.label !== '';
      this.$label.textContent = this.label;
      // Truncated labels can still be read on hover
      this.$label.title = this.label;
      this.$label.hidden = !hasLabel;
      this.$property.classList.toggle('no-label', !hasLabel);
      if (hasLabel) {
        this.$property.setAttribute('role', 'group');
        this.$property.setAttribute('aria-labelledby', 'label');
      } else {
        this.$property.removeAttribute('role');
        this.$property.removeAttribute('aria-labelledby');
      }
    }
    if (changes.columns) {
      this.#updateColumns();
    }
  }

  #updateColumns() {
    const columns = this.columns > 0
      ? this.columns
      : Math.max(1, this.$slot.assignedElements().length);
    this.$fields.style.setProperty('--pg-property-columns', `${columns}`);
  }
}
