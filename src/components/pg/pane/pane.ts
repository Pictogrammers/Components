import { Component, Part, Prop, normalizeBoolean, normalizeFloat, normalizeString } from '@pictogrammers/element';

import template from './pane.html';
import style from './pane.css';

// mdi open-in-new, close
const ICON_POPOUT = 'M14,3V5H17.59L7.76,14.83L9.17,16.24L19,6.41V10H21V3M19,19H5V5H12V3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12H19V19Z';
const ICON_CLOSE = 'M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z';

@Component({
  selector: 'pg-pane',
  style,
  template
})
export default class PgPane extends HTMLElement {

  @Prop(normalizeString) label: string = '';
  @Prop(normalizeFloat) minSize: number = 0;
  @Prop(normalizeFloat) defaultSize: number = 0;
  @Prop(normalizeFloat) size: number = 0;
  @Prop(normalizeBoolean) hide: boolean = false;
  // Shows a header with the label and a button that pops the pane out of
  // its pg-split-panes into a floating panel.
  @Prop(normalizeBoolean) popout: boolean = false;
  // Whether the pane floats, see pg-split-panes. Set by the header's
  // button, or to pop the pane out or back in.
  @Prop(normalizeBoolean) floating: boolean = false;

  @Part() $header: HTMLDivElement;
  @Part() $label: HTMLSpanElement;
  @Part() $popout: HTMLButtonElement;
  @Part() $popoutIcon: SVGPathElement;

  #lastSize: number = 0;
  #lastHide: boolean = false;
  #lastFloating: boolean = false;

  connectedCallback() {
    this.$popout.addEventListener('click', () => {
      this.floating = !this.floating;
    });
    this.$header.addEventListener('pointerdown', this.#handleHeaderPointerDown.bind(this));
  }

  render(changes: any) {
    if (changes.hide) {
      // Not `hidden`: :host's display would override it.
      this.classList.toggle('hide', this.hide);
      if (this.hide !== this.#lastHide) {
        this.#lastHide = this.hide;
        // pg-split-panes hides the divider that goes with this pane.
        this.dispatchEvent(new CustomEvent('hidechange', {
          detail: { hide: this.hide },
          bubbles: true
        }));
      }
    }
    if (changes.label || changes.popout || changes.floating) {
      this.#renderHeader();
    }
    if (changes.label || changes.popout) {
      // pg-split-panes labels the divider before this pane, unless its
      // header (`popout`) shows the label.
      this.dispatchEvent(new CustomEvent('labelchange', {
        detail: { label: this.label, popout: this.popout },
        bubbles: true
      }));
    }
    if (changes.floating && this.floating !== this.#lastFloating) {
      this.#lastFloating = this.floating;
      // pg-split-panes floats the pane, or puts it back.
      this.dispatchEvent(new CustomEvent('floatingchange', {
        detail: { floating: this.floating },
        bubbles: true
      }));
    }
    if (changes.size || changes.defaultSize || changes.minSize) {
      const effectiveSize = this.size > 0 ? this.size : this.defaultSize;

      this.classList.toggle('fixed', effectiveSize > 0);
      if (effectiveSize > 0) {
        this.style.setProperty('--pg-pane-size', `${effectiveSize}rem`);
      } else {
        this.style.removeProperty('--pg-pane-size');
      }

      if (this.minSize > 0) {
        this.style.setProperty('--pg-pane-min-size', `${this.minSize}rem`);
      } else {
        this.style.removeProperty('--pg-pane-min-size');
      }

      if (effectiveSize !== this.#lastSize) {
        this.#lastSize = effectiveSize;
        this.dispatchEvent(new CustomEvent('resize', {
          detail: { size: effectiveSize },
          bubbles: true
        }));
      }
    }
  }

  /**
   * The header shows with `popout`, and always while floating so the panel
   * can be closed. Its button pops the pane out, or closes the floating
   * panel to put it back.
   */
  #renderHeader() {
    const floating = this.floating;
    this.$header.classList.toggle('hide', !this.popout && !floating);
    this.$label.textContent = this.label;
    const name = this.label ? ` ${this.label}` : '';
    this.$popout.title = floating ? 'Close, back into the panel' : 'Pop out';
    this.$popout.setAttribute('aria-label', floating ? `Close${name}` : `Pop out${name}`);
    this.$popoutIcon.setAttribute('d', floating ? ICON_CLOSE : ICON_POPOUT);
    // A floating panel is a non-modal dialog, named by its label.
    if (floating) {
      this.setAttribute('role', 'dialog');
      if (this.label) {
        this.setAttribute('aria-label', this.label);
      } else {
        this.removeAttribute('aria-label');
      }
    } else if (this.getAttribute('role') === 'dialog') {
      this.removeAttribute('role');
      this.removeAttribute('aria-label');
    }
  }

  /**
   * Dragging the header of a floating pane moves it: pg-split-panes places
   * it from `floatdrag`'s `{ dx, dy }`, the distance from where the drag
   * started (`floatdragstart`, `floatdragend`).
   */
  #handleHeaderPointerDown(e: PointerEvent) {
    if (!this.floating || e.button !== 0) { return; }
    // The button closes, it doesn't drag.
    if ((e.target as Element).closest?.('[part~=popout]')) { return; }
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const $header = this.$header;
    $header.setPointerCapture?.(e.pointerId);
    this.classList.add('moving');
    this.dispatchEvent(new CustomEvent('floatdragstart'));

    const handlePointerMove = (ee: PointerEvent) => {
      this.dispatchEvent(new CustomEvent('floatdrag', {
        detail: { dx: ee.clientX - startX, dy: ee.clientY - startY }
      }));
    };
    const handlePointerUp = () => {
      $header.releasePointerCapture?.(e.pointerId);
      $header.removeEventListener('pointermove', handlePointerMove);
      $header.removeEventListener('pointerup', handlePointerUp);
      $header.removeEventListener('pointercancel', handlePointerUp);
      this.classList.remove('moving');
      this.dispatchEvent(new CustomEvent('floatdragend'));
    };

    $header.addEventListener('pointermove', handlePointerMove);
    $header.addEventListener('pointerup', handlePointerUp);
    $header.addEventListener('pointercancel', handlePointerUp);
  }
}
