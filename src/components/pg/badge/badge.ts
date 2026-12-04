import { Component, Prop, Part, normalizeBoolean, normalizeInt, normalizeString } from '@pictogrammers/element';

import template from './badge.html';
import style from './badge.css';

const variants = ['neutral', 'brand', 'info', 'success', 'warning', 'danger'];

// @pictogrammers/element <= 0.0.87 normalizeBoolean passes "true" / "false" strings through.
const isTrue = (value: any) => [true, 'true'].includes(value);

@Component({
  selector: 'pg-badge',
  style,
  template
})
export default class PgBadge extends HTMLElement {
  @Prop(normalizeString) variant: string = 'neutral';
  @Prop(normalizeString) value: string = '';
  @Prop(normalizeInt) max: number = 0;
  @Prop(normalizeBoolean) dot: boolean = false;
  @Prop(normalizeString) label: string = '';

  @Part() $badge: HTMLSpanElement;
  @Part() $value: HTMLSpanElement;

  render(changes) {
    if (changes.variant) {
      if (!variants.includes(this.variant)) {
        throw new Error(`invalid variant ${this.variant}`);
      }
      for (const variant of variants) {
        this.$badge.classList.toggle(variant, this.variant === variant);
      }
    }
    if (changes.value || changes.max || changes.dot) {
      const dot = isTrue(this.dot);
      this.$badge.classList.toggle('dot', dot);
      this.$badge.classList.toggle('has-value', !dot && this.value !== '');
      this.$value.textContent = dot ? '' : this.#formatValue();
    }
    if (changes.label) {
      if (this.label) {
        this.$badge.setAttribute('aria-label', this.label);
        this.$badge.setAttribute('role', 'img');
      } else {
        this.$badge.removeAttribute('aria-label');
        this.$badge.removeAttribute('role');
      }
    }
  }

  #formatValue() {
    const { value, max } = this;
    // Only numeric values are capped, ex: max=99 renders "99+"
    if (max > 0 && /^\d+$/.test(value) && parseInt(value, 10) > max) {
      return `${max}+`;
    }
    return value;
  }
}
