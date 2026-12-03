import { Component, Prop, Part, normalizeString } from '@pictogrammers/element';

import template from './divider.html';
import style from './divider.css';

const orientations = ['horizontal', 'vertical'];

@Component({
  selector: 'pg-divider',
  style,
  template
})
export default class PgDivider extends HTMLElement {
  @Prop(normalizeString) orientation: string = 'horizontal';

  @Part() $divider: HTMLDivElement;
  @Part() $slot: HTMLSlotElement;

  #initialized: boolean = false;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    this.$slot.addEventListener('slotchange', this.#handleSlotChange.bind(this));
  }

  #handleSlotChange() {
    const hasLabel = this.$slot.assignedNodes().some((node) => {
      return node.nodeType === Node.ELEMENT_NODE
        || (node.nodeType === Node.TEXT_NODE && node.textContent?.trim() !== '');
    });
    this.$divider.classList.toggle('labeled', hasLabel);
    // A separator's children are presentational, so a labeled divider
    // drops the role to keep the label text readable by screen readers.
    if (hasLabel) {
      this.$divider.removeAttribute('role');
      this.$divider.removeAttribute('aria-orientation');
    } else {
      this.$divider.setAttribute('role', 'separator');
      this.$divider.setAttribute('aria-orientation', this.orientation);
    }
  }

  render(changes) {
    if (changes.orientation) {
      if (!orientations.includes(this.orientation)) {
        throw new Error(`invalid orientation ${this.orientation}`);
      }
      const vertical = this.orientation === 'vertical';
      this.$divider.classList.toggle('vertical', vertical);
      this.$divider.classList.toggle('horizontal', !vertical);
      if (this.$divider.hasAttribute('role')) {
        this.$divider.setAttribute('aria-orientation', this.orientation);
      }
    }
  }
}
