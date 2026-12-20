import { Component, Part, Prop } from '@pictogrammers/element';

// Registers pg-menu: the template waits for it before connecting
import '../menu/menu';
import PgMenu from '../menu/menu';
import PgOverlay from '../overlay/overlay';

import template from './overlaySubMenu.html';
import style from './overlaySubMenu.css';

// The open sub menu for each parent item (source)
const registry: WeakMap<HTMLElement, PgOverlaySubMenu> = new WeakMap();

/**
 * Resolves with:
 * - `{ indexes, item }` an item was selected.
 * - `null` Escape or ArrowLeft: focus goes back to the parent item.
 * - `false` dismissed by a click elsewhere, or closed by its parent menu.
 * - `undefined` close every menu.
 */
@Component({
  selector: 'pg-overlay-sub-menu',
  template,
  style
})
export default class PgOverlaySubMenu extends PgOverlay {
  @Part() $overlay: HTMLDivElement;
  @Part() $menu: PgMenu;

  @Prop() source: HTMLElement | null = null;
  @Prop() x: number = 0;
  @Prop() y: number = 0;
  @Prop() default: any = null;
  @Prop() items: any[] = [];
  @Prop() value: any = null;
  /** Leave focus on the parent item, for sub menus opened by hover. */
  @Prop() preventFocus: boolean = false;

  /**
   * Called (instead of resolving `undefined`) when every menu should close,
   * such as on Tab. Being synchronous lets the root menu restore focus
   * before the keydown's default action.
   */
  onCloseAll: ((detail: any) => void) | null = null;

  /** The open sub menu of a parent item, if any. */
  static forSource(source: HTMLElement): PgOverlaySubMenu | null {
    return registry.get(source) ?? null;
  }

  #initialized = false;
  #closed = false;
  #sourcePressed = false;
  #handleDocumentDown = (e: PointerEvent) => {
    this.#sourcePressed = !!this.source && e.composedPath().includes(this.source);
  };

  openCallback() {
    if (this.source) {
      registry.set(this.source, this);
    }
  }

  render(changes) {
    if (changes.items) {
      this.$menu.items = this.items;
    }
  }

  connectedCallback() {
    // The pg-menu in the template delays this a microtask after open();
    // a quick hover may already have closed the sub menu.
    if (this.#closed || !this.isConnected || this.#initialized) return;
    this.#initialized = true;
    this.$menu.addEventListener('select', this.#handleSelect.bind(this));
    this.$menu.addEventListener('close', this.#handleClose.bind(this));
    this.$menu.addEventListener('collapse', this.#handleCollapse.bind(this));
    this.$overlay.popover = 'auto';
    this.$overlay.addEventListener('toggle', this.#handleToggle.bind(this) as EventListener);
    document.addEventListener('pointerdown', this.#handleDocumentDown, true);
    this.#show();
    if (!this.preventFocus) {
      // render() hands the items to the menu right after this
      queueMicrotask(() => {
        if (!this.#closed) {
          this.focusFirst();
        }
      });
    }
  }

  disconnectedCallback() {
    document.removeEventListener('pointerdown', this.#handleDocumentDown, true);
  }

  #show() {
    if (typeof this.$overlay.showPopover === 'function') {
      // @ts-ignore source (implicit anchor) is not in the DOM typings yet
      this.$overlay.showPopover({ source: this.source });
    }
  }

  /** Focus the first item that can take focus. */
  focusFirst() {
    this.$menu.focus(-1);
    this.scrollFocusIntoView();
  }

  getMenuRect(): DOMRect {
    return this.$overlay.getBoundingClientRect();
  }

  close(result?: any) {
    if (this.#closed) return;
    this.#closed = true;
    if (this.source && registry.get(this.source) === this) {
      registry.delete(this.source);
    }
    super.close(result);
  }

  #handleToggle(e: ToggleEvent) {
    if (e.newState !== 'closed' || this.#closed) return;
    // Pressing the parent item light dismisses its own sub menu (it is
    // outside the sub menu's popover). Keep it open, as native menus do.
    if (this.#sourcePressed) {
      this.#sourcePressed = false;
      this.#show();
      return;
    }
    this.close(false);
  }

  // Escape: close this level, focus returns to the parent item.
  // depth -1 (Tab): close every menu.
  #handleClose(e: CustomEvent) {
    const depth = e.detail?.depth ?? 1;
    if (depth === 1) {
      this.close(null);
    } else if (this.onCloseAll) {
      this.onCloseAll(e.detail);
    } else {
      this.close();
    }
  }

  // ArrowLeft: back to the parent item
  #handleCollapse() {
    this.close(null);
  }

  #handleSelect(e: CustomEvent) {
    const { item, indexes } = e.detail;
    this.close({
      indexes,
      item,
    });
  }
}
