import { Component, Prop, Part, normalizeBoolean } from '@pictogrammers/element';

import MenuItemController, { normalizeChecked } from '../menuItem/menuItemController';
// Registers pg-icon: the template waits for it before connecting
import '../icon/icon';
import PgIcon from '../icon/icon';

import template from './menuItemIcon.html';
import style from './menuItemIcon.css';

@Component({
  selector: 'pg-menu-item-icon',
  style,
  template
})
export default class PgMenuItemIcon extends HTMLElement {
  static delegatesFocus = true;

  @Prop() index: number;
  @Prop() icon: string = 'M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z';
  @Prop() label: string = '';
  /** `null`: a plain item. `true` / `false`: a checkable item, announced as checked or not. */
  @Prop(normalizeChecked) checked: boolean | null = null;
  /** With `checked`: one choice of a group (a dot), rather than a checkbox. */
  @Prop(normalizeBoolean) radio: boolean = false;
  @Prop() disabled: boolean = false;
  @Prop() items: any[] = [];

  @Part() $icon: PgIcon;
  @Part() $button: HTMLButtonElement;
  @Part() $label: HTMLSpanElement;

  #controller: MenuItemController | null = null;

  render(changes) {
    if (changes.icon) {
      this.$icon.path = this.icon;
    }
    if (changes.label) {
      this.$label.textContent = this.label;
    }
    if (changes.disabled) {
      this.$button.disabled = this.disabled;
    }
    if (changes.checked) {
      this.$button.classList.toggle('checked', this.checked === true);
    }
    if (changes.items) {
      this.$button.classList.toggle('more', this.items.length > 0);
    }
    if (changes.checked) {
      if (this.checked === true) {
        this.dispatchEvent(new CustomEvent('hasCheck', { bubbles: true }));
      }
    }
    if (changes.radio) {
      this.$button.classList.toggle('radio', this.radio);
    }
    if (changes.items || changes.disabled || changes.checked || changes.radio) {
      this.#controller?.update();
    }
  }

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#controller) return;
    this.#controller = new MenuItemController(this, this.$button);
  }

  disconnectedCallback() {
    this.closeSubMenu();
  }

  focus(options?: FocusOptions) {
    this.$button.focus(options);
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
