import { Component, Part, Prop, normalizeBoolean, normalizeString } from '@pictogrammers/element';

import template from './button.html';
import style from './button.css';

const variants = ['neutral', 'brand'];

@Component({
  selector: 'pg-button',
  style,
  template
})
export default class PgButton extends HTMLElement {
  // Focusing the host (or autofocus on it) focuses the inner <button>
  static delegatesFocus = true;

  @Prop(normalizeString) variant: string = 'neutral';
  @Prop(normalizeBoolean) active: boolean = false;
  @Prop(normalizeBoolean) block: boolean = false;
  @Prop(normalizeBoolean) start: boolean = false;
  @Prop(normalizeBoolean) center: boolean = false;
  @Prop(normalizeBoolean) end: boolean = false;
  @Prop(normalizeString) label: string = '';

  @Part() $button: HTMLButtonElement;

  connectedCallback() {
    this.$button.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dispatchEvent(new CustomEvent('click'));
    });
  }

  render(changes) {
    if (changes.variant) {
      if (!variants.includes(this.variant)) {
        throw new Error(`invalid variant ${this.variant}`);
      }
      this.$button.classList.toggle('neutral', this.variant === 'neutral');
      this.$button.classList.toggle('brand', this.variant === 'brand');
    }
    if (changes.active) {
      this.$button.classList.toggle('active', this.active);
    }
    if (changes.start) {
      this.$button.classList.toggle('start', this.start);
    }
    if (changes.end) {
      this.$button.classList.toggle('end', this.end);
    }
    if (changes.center) {
      this.$button.classList.toggle('center', this.center);
    }
    if (changes.block) {
      this.$button.classList.toggle('block', this.block);
    }
    if (changes.label) {
      // Names icon only buttons; an aria-label on the host would not reach
      // the inner <button>.
      if (this.label) {
        this.$button.setAttribute('aria-label', this.label);
      } else {
        this.$button.removeAttribute('aria-label');
      }
    }
  }

  focus(options?: FocusOptions) {
    this.$button.focus(options);
  }

  getBoundingClientRect(): DOMRect {
    return this.$button.getBoundingClientRect();
  }
}