import { Component, Prop, Part, normalizeBoolean } from '@pictogrammers/element';

import MenuItemController, { normalizeChecked } from './menuItemController';

import template from './menuItem.html';
import style from './menuItem.css';

@Component({
  selector: 'pg-menu-item',
  style,
  template
})
export default class PgMenuItem extends HTMLElement {
  static delegatesFocus = true;

  @Prop() index: number;
  @Prop() label: string = '';
  /** `null`: a plain item. `true` / `false`: a checkable item, announced as checked or not. */
  @Prop(normalizeChecked) checked: boolean | null = null;
  /** With `checked`: one choice of a group (a dot), rather than a checkbox. */
  @Prop(normalizeBoolean) radio: boolean = false;
  @Prop() disabled: boolean = false;
  @Prop() items: any[] = [];

  @Part() $label: HTMLButtonElement;

  #controller: MenuItemController | null = null;

  render(changes) {
    if (changes.label) {
      this.$label.textContent = this.label;
    }
    if (changes.disabled) {
      this.$label.disabled = this.disabled;
    }
    if (changes.checked) {
      this.$label.classList.toggle('checked', this.checked === true);
    }
    if (changes.checked) {
      if (this.checked === true) {
        this.dispatchEvent(new CustomEvent('hasCheck', { bubbles: true }));
      }
    }
    if (changes.items) {
      this.$label.classList.toggle('more', this.items.length > 0);
    }
    if (changes.radio) {
      this.$label.classList.toggle('radio', this.radio);
    }
    if (changes.items || changes.disabled || changes.checked || changes.radio) {
      this.#controller?.update();
    }
  }

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#controller) return;
    this.#controller = new MenuItemController(this, this.$label);
  }

  disconnectedCallback() {
    this.closeSubMenu();
  }

  focus(options?: FocusOptions) {
    this.$label.focus(options);
  }

  getHeight(): number {
    return this.$label.getBoundingClientRect().height;
  }

  // Sub menu, used by pg-menu -------------------------------------------------

  get hasSubMenu() {
    return this.items.length > 0 && !this.disabled;
  }

  get isSubMenuOpen() {
    return this.#controller?.isOpen ?? false;
  }

  openSubMenu(focus = false) {
    return this.#controller?.open(focus);
  }

  closeSubMenu() {
    this.#controller?.close();
  }

  getSubMenuRect(): DOMRect | null {
    return this.#controller?.subMenu?.getMenuRect() ?? null;
  }
}
