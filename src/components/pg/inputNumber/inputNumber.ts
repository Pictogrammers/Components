import { Component, Prop, Part, normalizeBoolean, normalizeFloat } from '@pictogrammers/element';

import template from './inputNumber.html';
import style from './inputNumber.css';
import PgButtonIncrement from '../buttonIncrement/buttonIncrement';
import type PgIcon from '../icon/icon';

// Dragging the prefix: how far the pointer moves before it counts as a
// drag (not a click), and how many pixels make one step.
const SCRUB_THRESHOLD = 3;
const SCRUB_PIXELS_PER_STEP = 1;
// Shift scrubs this many steps per pixel
const SCRUB_SHIFT_MULTIPLIER = 10;

interface Scrub {
  pointerId: number;
  startX: number;
  lastX: number;
  startValue: number;
  value: number;
  // In steps from startValue; fractional until rounded
  offset: number;
  active: boolean;
}

function decimalsOf(step: number) {
  const [, decimals = ''] = `${step}`.split('.');
  return decimals.length;
}

@Component({
  selector: 'pg-input-number',
  style,
  template,
})
export default class PgInputNumber extends HTMLElement {
  // Focusing the host (or autofocus on it) focuses the inner <input>
  static delegatesFocus = true;

  @Prop() name: string = '';
  @Prop(normalizeFloat) value: number = 0;
  @Prop(normalizeFloat) min: number = -1 * Number.MAX_SAFE_INTEGER;
  @Prop(normalizeFloat) max: number = Number.MAX_SAFE_INTEGER;
  @Prop(normalizeFloat) step: number = 1;
  @Prop() placeholder: string = '';
  @Prop(normalizeBoolean) readOnly: boolean = false;
  @Prop(normalizeBoolean) disableButtons: boolean = false;
  @Prop() label: string = '';
  // Shown inside the field before the value, ex: "W". Not named `prefix`,
  // which is a built-in Element property (the namespace prefix).
  @Prop() prefixText: string = '';
  @Prop() prefixPath: string = '';

  @Part() $layout: HTMLDivElement;
  @Part() $prefix: HTMLLabelElement;
  @Part() $prefixIcon: PgIcon;
  @Part() $prefixText: HTMLSpanElement;
  @Part() $input: HTMLInputElement;
  @Part() $buttons: HTMLDivElement;
  @Part() $buttonMinus: PgButtonIncrement;
  @Part() $buttonPlus: PgButtonIncrement;

  #initialized: boolean = false;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    // The buttons only hold icons, so name the inner <button> elements.
    // A label on the pg-button-increment host would not reach them.
    this.$buttonPlus.$button.setAttribute('aria-label', 'Increase');
    this.$buttonMinus.$button.setAttribute('aria-label', 'Decrease');
    this.$input.addEventListener('input', this.handleInput.bind(this));
    this.$input.addEventListener('change', this.handleChange.bind(this));
    this.$input.addEventListener('beforeinput', (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowUp':
          this.#triggerInput(this.value + this.step);
          break;
        case 'ArrowDown':
          this.#triggerInput(this.value - this.step);
          break;
      }
    });
    this.$buttonMinus.addEventListener('increment', (e: any) => {
      this.#triggerInput(this.value - this.step);
    });
    this.$buttonPlus.addEventListener('increment', (e: any) => {
      this.#triggerInput(this.value + this.step);
    });
    this.$buttonMinus.addEventListener('finish', (e: any) => {
      this.#triggerChange(this.value);
    });
    this.$buttonPlus.addEventListener('finish', (e: any) => {
      this.#triggerChange(this.value);
    });
    this.$prefix.addEventListener('pointerdown', this.#handleScrubStart.bind(this));
    this.$prefix.addEventListener('pointermove', this.#handleScrubMove.bind(this));
    this.$prefix.addEventListener('pointerup', this.#handleScrubEnd.bind(this));
    this.$prefix.addEventListener('pointercancel', this.#handleScrubEnd.bind(this));
    this.$prefix.addEventListener('click', this.#handlePrefixClick.bind(this));
  }

  #scrub: Scrub | null = null;
  // A drag ends with a click on the label; it must not focus the input
  #swallowClick = false;

  #handleScrubStart(e: PointerEvent) {
    if (e.button !== 0 || this.readOnly) {
      return;
    }
    // No text selection while dragging. The click that follows still fires,
    // so a click without a drag focuses the input as before.
    e.preventDefault();
    this.#swallowClick = false;
    this.#scrub = {
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      startValue: this.value,
      value: this.value,
      offset: 0,
      active: false,
    };
    try {
      // Keep receiving moves when the pointer leaves the prefix
      this.$prefix.setPointerCapture(e.pointerId);
    } catch {
      // Not supported, or the pointer is already gone
    }
  }

  #handleScrubMove(e: PointerEvent) {
    const scrub = this.#scrub;
    if (!scrub || e.pointerId !== scrub.pointerId) {
      return;
    }
    if (!scrub.active) {
      if (Math.abs(e.clientX - scrub.startX) < SCRUB_THRESHOLD) {
        return;
      }
      scrub.active = true;
      this.$layout.classList.add('scrubbing');
    }
    // Added up move by move, so pressing or releasing Shift mid drag
    // changes the speed from here on, not the value already reached.
    const multiplier = e.shiftKey ? SCRUB_SHIFT_MULTIPLIER : 1;
    scrub.offset += (e.clientX - scrub.lastX) / SCRUB_PIXELS_PER_STEP * multiplier;
    scrub.lastX = e.clientX;
    // Stop at min / max, so moving back responds at once
    const step = this.step || 1;
    scrub.offset = Math.min(
      Math.max(scrub.offset, (this.min - scrub.startValue) / step),
      (this.max - scrub.startValue) / step
    );
    const raw = scrub.startValue + Math.round(scrub.offset) * step;
    // Round off floating point noise, ex: 0.30000000000000004
    const value = Math.min(
      Math.max(
        parseFloat(raw.toFixed(Math.max(decimalsOf(step), decimalsOf(scrub.startValue)))),
        this.min
      ),
      this.max
    );
    if (value !== scrub.value) {
      scrub.value = value;
      this.#triggerInput(value);
    }
  }

  #handleScrubEnd(e: PointerEvent) {
    const scrub = this.#scrub;
    if (!scrub || e.pointerId !== scrub.pointerId) {
      return;
    }
    this.#scrub = null;
    this.$layout.classList.remove('scrubbing');
    try {
      this.$prefix.releasePointerCapture(e.pointerId);
    } catch {
      // Not supported, or already released
    }
    if (scrub.active) {
      this.#swallowClick = true;
      if (scrub.value !== scrub.startValue) {
        this.#triggerChange(scrub.value);
      }
    }
  }

  #handlePrefixClick(e: MouseEvent) {
    if (this.#swallowClick) {
      e.preventDefault();
      this.#swallowClick = false;
    }
  }

  focus(options?: FocusOptions) {
    this.$input.focus(options);
  }

  skipValue = false;

  render(changes) {
    if (changes.value && !this.skipValue) {
      this.$input.value = `${this.value}`;
    }
    if (changes.min) {
      this.$input.min = `${this.min}`;
    }
    if (changes.max) {
      this.$input.max = `${this.max}`;
    }
    if (changes.placeholder) {
      this.$input.placeholder = this.placeholder;
    }
    if (changes.readOnly) {
      this.$input.readOnly = this.readOnly;
    }
    if (changes.label) {
      if (this.label) {
        this.$input.setAttribute('aria-label', this.label);
      } else {
        this.$input.removeAttribute('aria-label');
      }
    }
    if (changes.prefixText || changes.prefixPath) {
      const hasText = this.prefixText !== '';
      const hasIcon = this.prefixPath !== '';
      this.$prefixText.textContent = this.prefixText;
      this.$prefixText.hidden = !hasText;
      if (hasIcon) {
        this.$prefixIcon.path = this.prefixPath;
      }
      this.$prefixIcon.hidden = !hasIcon;
      this.$prefix.hidden = !hasText && !hasIcon;
      this.$layout.classList.toggle('prefix', hasText || hasIcon);
    }
    if (changes.disableButtons || changes.readOnly) {
      // A read-only value can't be stepped, so the buttons go too
      this.$buttons.hidden = this.disableButtons || this.readOnly;
    }
    this.skipValue = false;
  }

  #triggerInput(value) {
    if (value < this.min || value > this.max) {
      return;
    }
    this.dispatchEvent(
      new CustomEvent('input', {
        detail: {
          value: value,
          name: this.name,
        }
      })
    );
  }

  handleInput(e) {
    e.stopPropagation();
    this.skipValue = true;
    const value = parseInt(e.target.value ?? '0', 10);
    this.#triggerInput(value);
  }

  #triggerChange(value) {
    if (value < this.min || value > this.max) {
      return;
    }
    this.dispatchEvent(
      new CustomEvent('change', {
        detail: {
          value: value,
          name: this.name,
        }
      })
    );
  }

  handleChange(e) {
    this.#triggerChange(e.target.value);
  }
}
