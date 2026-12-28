import { Component, Part, Prop, normalizeBoolean, normalizeString } from '@pictogrammers/element';

import template from './propertyGroup.html';
import style from './propertyGroup.css';

@Component({
  selector: 'pg-property-group',
  style,
  template
})
export default class PgPropertyGroup extends HTMLElement {
  @Prop(normalizeString) label: string = '';
  @Prop(normalizeBoolean) collapsible: boolean = false;
  @Prop(normalizeBoolean) collapsed: boolean = false;

  @Part() $group: HTMLDivElement;
  @Part() $header: HTMLDivElement;
  @Part() $label: HTMLSpanElement;
  @Part() $toggle: HTMLButtonElement;
  @Part() $content: HTMLDivElement;

  #initialized: boolean = false;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    this.$toggle.addEventListener('click', this.#handleToggle.bind(this));
    // The title is a larger target than the chevron
    this.$label.addEventListener('click', this.#handleToggle.bind(this));
  }

  #handleToggle() {
    if (!this.collapsible) {
      return;
    }
    this.collapsed = !this.collapsed;
    this.dispatchEvent(
      new CustomEvent('toggle', {
        detail: {
          collapsed: this.collapsed,
        },
        bubbles: true,
      })
    );
  }

  render(changes) {
    if (changes.label) {
      this.$label.textContent = this.label;
      this.$label.title = this.label;
      this.$header.hidden = this.label === '';
      if (this.label) {
        this.$group.setAttribute('aria-labelledby', 'label');
      } else {
        this.$group.removeAttribute('aria-labelledby');
      }
    }
    if (changes.collapsible || changes.collapsed) {
      this.$toggle.hidden = !this.collapsible;
      this.$group.classList.toggle('collapsible', this.collapsible);
      // Only a collapsible group can hide its rows
      const collapsed = this.collapsible && this.collapsed;
      this.$group.classList.toggle('collapsed', collapsed);
      this.$toggle.setAttribute('aria-expanded', `${!collapsed}`);
      this.$content.hidden = collapsed;
    }
  }
}
