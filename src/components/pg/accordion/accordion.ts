import { Component, Prop, Part, normalizeBoolean } from '@pictogrammers/element';
import PgAccordionItem from '../accordionItem/accordionItem';

import template from './accordion.html';
import style from './accordion.css';

// @pictogrammers/element <= 0.0.87 normalizeBoolean passes "true" / "false" strings through.
const isTrue = (value: any) => [true, 'true'].includes(value);

const ACCORDION_ITEM = 'pg-accordion-item';

@Component({
  selector: 'pg-accordion',
  style,
  template
})
export default class PgAccordion extends HTMLElement {
  @Prop(normalizeBoolean) multiple: boolean = false;

  @Part() $slot: HTMLSlotElement;

  #initialized: boolean = false;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    this.addEventListener('toggle', this.#handleToggle.bind(this));
    this.addEventListener('keydown', this.#handleKeyDown.bind(this));
  }

  #getItems(): PgAccordionItem[] {
    return this.$slot.assignedElements()
      .filter(($ele) => $ele.localName === ACCORDION_ITEM) as PgAccordionItem[];
  }

  #handleToggle(e: Event) {
    const $target = e.target as PgAccordionItem;
    if ($target.parentElement !== this || $target.localName !== ACCORDION_ITEM) {
      return;
    }
    if (isTrue(this.multiple) || !isTrue($target.open)) {
      return;
    }
    // Single mode: opening one item closes the others
    for (const $item of this.#getItems()) {
      if ($item !== $target && isTrue($item.open)) {
        $item.open = false;
      }
    }
  }

  #handleKeyDown(e: KeyboardEvent) {
    const $target = e.target as PgAccordionItem;
    // Only headers, not focusable content inside an open panel
    if ($target.parentElement !== this || $target.localName !== ACCORDION_ITEM) {
      return;
    }
    const items = this.#getItems().filter(($item) => !isTrue($item.disabled));
    const index = items.indexOf($target);
    if (index === -1) {
      return;
    }
    let next: number;
    switch (e.key) {
      case 'ArrowDown':
        next = (index + 1) % items.length;
        break;
      case 'ArrowUp':
        next = (index - 1 + items.length) % items.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = items.length - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    items[next].focus();
  }
}
