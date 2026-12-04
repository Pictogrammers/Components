import { Component, Prop, Part, normalizeBoolean, normalizeString } from '@pictogrammers/element';

import template from './accordionItem.html';
import style from './accordionItem.css';

// @pictogrammers/element <= 0.0.87 normalizeBoolean passes "true" / "false" strings through.
const isTrue = (value: any) => [true, 'true'].includes(value);

@Component({
  selector: 'pg-accordion-item',
  style,
  template
})
export default class PgAccordionItem extends HTMLElement {
  @Prop(normalizeString) label: string = '';
  @Prop(normalizeBoolean) open: boolean = false;
  @Prop(normalizeBoolean) disabled: boolean = false;

  @Part() $item: HTMLDivElement;
  @Part() $header: HTMLButtonElement;
  @Part() $label: HTMLSpanElement;
  @Part() $panel: HTMLDivElement;

  #initialized: boolean = false;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    this.$header.addEventListener('click', this.#handleClick.bind(this));
  }

  focus() {
    this.$header.focus();
  }

  #handleClick() {
    if (isTrue(this.disabled)) {
      return;
    }
    this.open = !isTrue(this.open);
    this.dispatchEvent(
      new CustomEvent('toggle', {
        detail: {
          open: this.open,
        },
        bubbles: true,
      })
    );
  }

  render(changes) {
    if (changes.label) {
      this.$label.textContent = this.label;
    }
    if (changes.open) {
      const open = isTrue(this.open);
      this.$item.classList.toggle('open', open);
      this.$header.setAttribute('aria-expanded', `${open}`);
    }
    if (changes.disabled) {
      this.$header.disabled = isTrue(this.disabled);
    }
  }
}
