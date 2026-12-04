import { Component, Prop, Part, normalizeBoolean, normalizeFloat, normalizeInt, normalizeString } from '@pictogrammers/element';

import template from './inputRating.html';
import style from './inputRating.css';

const PATH_STAR = 'M12,17.27L18.18,21L16.54,13.97L22,9.24L14.81,8.62L12,2L9.19,8.62L2,9.24L7.45,13.97L5.82,21L12,17.27Z';
const PATH_STAR_HALF = 'M12,15.4V6.1L13.71,10.13L18.09,10.5L14.77,13.38L15.76,17.66M22,9.24L14.81,8.62L12,2L9.19,8.62L2,9.24L7.45,13.97L5.82,21L12,17.27L18.18,21L16.54,13.97L22,9.24Z';
const PATH_STAR_OUTLINE = 'M12,15.39L8.24,17.66L9.23,13.38L5.91,10.5L10.29,10.13L12,6.09L13.71,10.13L18.09,10.5L14.77,13.38L15.76,17.66M22,9.24L14.81,8.62L12,2L9.19,8.62L2,9.24L7.45,13.97L5.82,21L12,17.27L18.18,21L16.54,13.97L22,9.24Z';

const SVG_NS = 'http://www.w3.org/2000/svg';

// @pictogrammers/element <= 0.0.87 normalizeBoolean passes "true" / "false" strings through.
const isTrue = (value: any) => [true, 'true'].includes(value);

@Component({
  selector: 'pg-input-rating',
  style,
  template
})
export default class PgInputRating extends HTMLElement {
  @Prop(normalizeFloat) value: number = 0;
  @Prop(normalizeInt) max: number = 5;
  @Prop(normalizeBoolean) readOnly: boolean = false;
  @Prop(normalizeBoolean) disabled: boolean = false;
  @Prop(normalizeString) name: string = '';
  @Prop(normalizeString) label: string = 'Rating';

  @Part() $rating: HTMLDivElement;

  #initialized: boolean = false;
  #hoverValue: number | null = null;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    this.$rating.addEventListener('click', this.#handleClick.bind(this));
    this.$rating.addEventListener('mousemove', this.#handleMouseMove.bind(this));
    this.$rating.addEventListener('mouseleave', this.#handleMouseLeave.bind(this));
    this.$rating.addEventListener('keydown', this.#handleKeyDown.bind(this));
  }

  focus() {
    this.$rating.focus();
  }

  get #interactive() {
    return !isTrue(this.readOnly) && !isTrue(this.disabled);
  }

  get #max() {
    return Number.isFinite(this.max) && this.max > 0 ? this.max : 0;
  }

  get #value() {
    const value = Number.isFinite(this.value) ? this.value : 0;
    return Math.min(Math.max(value, 0), this.#max);
  }

  #getStarValue(e: Event): number | null {
    const $star = (e.target as Element).closest?.('[data-value]');
    return $star ? parseInt($star.getAttribute('data-value') as string, 10) : null;
  }

  #handleClick(e: MouseEvent) {
    if (!this.#interactive) {
      return;
    }
    const value = this.#getStarValue(e);
    if (value !== null) {
      this.#select(value);
    }
  }

  #handleMouseMove(e: MouseEvent) {
    if (!this.#interactive) {
      return;
    }
    const value = this.#getStarValue(e);
    if (value !== this.#hoverValue) {
      this.#hoverValue = value;
      this.#paint();
    }
  }

  #handleMouseLeave() {
    if (this.#hoverValue !== null) {
      this.#hoverValue = null;
      this.#paint();
    }
  }

  #handleKeyDown(e: KeyboardEvent) {
    if (!this.#interactive) {
      return;
    }
    const value = this.#value;
    let next: number;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = Math.min(Math.floor(value) + 1, this.#max);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = Math.max(Math.ceil(value) - 1, 0);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = this.#max;
        break;
      default:
        return;
    }
    e.preventDefault();
    if (next !== value) {
      this.#select(next);
    }
  }

  #select(value: number) {
    this.value = value;
    this.dispatchEvent(
      new CustomEvent('change', {
        detail: {
          value,
          name: this.name,
        }
      })
    );
  }

  #buildStars() {
    this.$rating.replaceChildren();
    for (let i = 1; i <= this.#max; i++) {
      const $star = document.createElement('span');
      $star.setAttribute('part', 'star');
      $star.setAttribute('data-value', `${i}`);
      const $svg = document.createElementNS(SVG_NS, 'svg');
      $svg.setAttribute('viewBox', '0 0 24 24');
      $svg.setAttribute('aria-hidden', 'true');
      const $path = document.createElementNS(SVG_NS, 'path');
      $path.setAttribute('fill', 'currentColor');
      $path.setAttribute('d', PATH_STAR_OUTLINE);
      $svg.appendChild($path);
      $star.appendChild($svg);
      this.$rating.appendChild($star);
    }
  }

  #paint() {
    const hovering = this.#hoverValue !== null;
    // Fractional values display to the nearest half star
    const display = hovering
      ? this.#hoverValue as number
      : Math.round(this.#value * 2) / 2;
    this.$rating.classList.toggle('hover', hovering);
    const stars = Array.from(this.$rating.children) as HTMLSpanElement[];
    stars.forEach(($star, i) => {
      const position = i + 1;
      const full = display >= position;
      const half = !full && display >= position - 0.5;
      $star.classList.toggle('full', full);
      $star.classList.toggle('half', half);
      $star.querySelector('path')?.setAttribute('d', full ? PATH_STAR : half ? PATH_STAR_HALF : PATH_STAR_OUTLINE);
    });
  }

  #updateA11y() {
    const $rating = this.$rating;
    const value = this.#value;
    const text = `${value} out of ${this.#max}`;
    const readOnly = isTrue(this.readOnly);
    const disabled = isTrue(this.disabled);
    $rating.classList.toggle('readonly', readOnly);
    $rating.classList.toggle('disabled', disabled);
    if (readOnly) {
      // Static display, nothing to interact with
      $rating.setAttribute('role', 'img');
      $rating.setAttribute('aria-label', `${this.label}: ${text}`);
      $rating.removeAttribute('tabindex');
      for (const attr of ['aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext', 'aria-disabled']) {
        $rating.removeAttribute(attr);
      }
      return;
    }
    $rating.setAttribute('role', 'slider');
    $rating.setAttribute('aria-label', this.label);
    $rating.setAttribute('aria-valuemin', '0');
    $rating.setAttribute('aria-valuemax', `${this.#max}`);
    $rating.setAttribute('aria-valuenow', `${value}`);
    $rating.setAttribute('aria-valuetext', text);
    if (disabled) {
      $rating.setAttribute('aria-disabled', 'true');
      $rating.removeAttribute('tabindex');
    } else {
      $rating.removeAttribute('aria-disabled');
      $rating.setAttribute('tabindex', '0');
    }
  }

  render(changes) {
    if (changes.max) {
      this.#buildStars();
    }
    if (changes.readOnly || changes.disabled) {
      if (!this.#interactive) {
        this.#hoverValue = null;
      }
    }
    if (changes.max || changes.value || changes.readOnly || changes.disabled) {
      this.#paint();
    }
    if (changes.max || changes.value || changes.readOnly || changes.disabled || changes.label) {
      this.#updateA11y();
    }
  }
}
