import { Component, Prop, Part, forEach } from '@pictogrammers/element';
import PgMenuItem from '../menuItem/menuItem';

import template from './menu.html';
import style from './menu.css';

/** What pg-menu uses on an item; dividers and custom items may lack some. */
interface MenuItemElement extends HTMLElement {
  focusable?: boolean;
  disabled?: boolean;
  hasSubMenu?: boolean;
  isSubMenuOpen?: boolean;
  openSubMenu?(focus?: boolean): void;
  closeSubMenu?(): void;
  getSubMenuRect?(): DOMRect | null;
}

interface Point {
  x: number;
  y: number;
}

const TYPEAHEAD_RESET = 500;

function deepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

/** Focus is on an item of some pg-menu (this one, a parent or a sub menu). */
function isMenuItemFocused(): boolean {
  let node: Element | null = deepActiveElement();
  while (node) {
    const root = node.getRootNode();
    if (!(root instanceof ShadowRoot)) return false;
    const host = root.host;
    const container = host.parentElement;
    if (container?.getAttribute('part') === 'items') {
      const menuRoot = container.getRootNode();
      if (menuRoot instanceof ShadowRoot && menuRoot.host instanceof PgMenu) {
        return true;
      }
    }
    node = host;
  }
  return false;
}

function sign(p: Point, a: Point, b: Point) {
  return (p.x - b.x) * (a.y - b.y) - (a.x - b.x) * (p.y - b.y);
}

function pointInTriangle(p: Point, a: Point, b: Point, c: Point) {
  const d1 = sign(p, a, b);
  const d2 = sign(p, b, c);
  const d3 = sign(p, c, a);
  const negative = d1 < 0 || d2 < 0 || d3 < 0;
  const positive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(negative && positive);
}

@Component({
  selector: 'pg-menu',
  style,
  template
})
export default class PgMenu extends HTMLElement {
  /** Milliseconds the pointer rests on an item before its sub menu opens, or the open one closes. */
  static hoverDelay = 150;
  /** Milliseconds of grace while the pointer crosses other items on its way to the open sub menu. */
  static aimDelay = 300;

  @Prop() items: any[] = [];

  @Part() $items: HTMLDivElement;

  #initialized = false;
  #openItem: MenuItemElement | null = null;
  #hoverItem: MenuItemElement | null = null;
  // Last pointer position over the open item: the tip of the "safe triangle"
  #exitPoint: Point | null = null;
  #lastPoint: Point | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #timerAiming = false;
  #pointerFocus = false;
  #typeahead = '';
  #typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

  connectedCallback() {
    // Reconnects re-invoke connectedCallback; guard against duplicate listeners.
    if (this.#initialized) return;
    this.#initialized = true;
    forEach({
      container: this.$items,
      items: this.items,
      type: (item) => {
        return item.type ?? PgMenuItem;
      },
      create: ($item: any, item) => {
        $item.addEventListener('close', (e: any) => {
          const depth = e.detail ? e.detail.depth : 1;
          this.dispatchEvent(new CustomEvent('close', {
            detail: {
              ...e.detail,
              depth
            }
          }));
        });
        // ArrowLeft: only a sub menu (pg-overlay-sub-menu) closes on it
        $item.addEventListener('collapse', () => {
          this.dispatchEvent(new CustomEvent('collapse'));
        });
        $item.addEventListener('select', (e: any) => {
          const { indexes, item } = e.detail;
          const lastIndex = indexes[indexes.length - 1];
          // An item of this menu (a sub menu's items check in their own menu)
          if (indexes.length === 1) {
            this.#checkRadio(lastIndex);
          }
          this.dispatchEvent(new CustomEvent('select', {
            detail: {
              indexes,
              item: item ? item : this.items[lastIndex],
            }
          }));
        });
        $item.addEventListener('up', (e: any) => {
          const { index } = e.detail;
          if (index <= this.#firstFocusable() && !this.#wrap('up')) {
            return;
          }
          this.#focus(index - 1, -1, index);
        });
        $item.addEventListener('down', (e: any) => {
          const { index } = e.detail;
          if (index >= this.#lastFocusable() && !this.#wrap('down')) {
            return;
          }
          this.#focus(index + 1, 1, index);
        });
        $item.addEventListener('submenuopen', () => this.#handleSubMenuOpen($item));
        $item.addEventListener('submenuclose', () => this.#handleSubMenuClose($item));
      }
    });
    this.$items.addEventListener('hasCheck', (e: any) => {
      e.stopPropagation();
      this.$items.classList.toggle('check', true);
    });
    this.$items.addEventListener('pointermove', this.#handlePointerMove.bind(this));
    this.$items.addEventListener('pointerleave', this.#handlePointerLeave.bind(this));
    this.$items.addEventListener('focusin', this.#handleFocusIn.bind(this));
    this.$items.addEventListener('keydown', this.#handleKeyDown.bind(this));
  }

  disconnectedCallback() {
    this.#clearTimer();
    clearTimeout(this.#typeaheadTimer);
    this.#hoverItem = null;
    this.closeSubMenu();
  }

  /**
   * A selected radio item checks itself and unchecks the other radio items
   * of its group: the run of adjacent radio items around it. A divider or a
   * non-radio item ends the group.
   */
  #checkRadio(index: number) {
    const isRadio = (i: number) => this.items[i]?.radio === true;
    if (!isRadio(index)) return;
    let start = index;
    while (isRadio(start - 1)) start--;
    let end = index;
    while (isRadio(end + 1)) end++;
    for (let i = start; i <= end; i++) {
      const checked = i === index;
      // Through the items data, so it stays checked when the menu reopens
      if (this.items[i].checked !== checked) {
        this.items[i].checked = checked;
      }
    }
  }

  /** Close the open sub menu, if any. */
  closeSubMenu() {
    this.#openItem?.closeSubMenu?.();
  }

  #children() {
    return Array.from(this.$items.children) as MenuItemElement[];
  }

  #itemFromEvent(e: Event): MenuItemElement | null {
    for (const node of e.composedPath()) {
      if (node === this.$items) break;
      if (node instanceof HTMLElement && node.parentElement === this.$items) {
        return node as MenuItemElement;
      }
    }
    return null;
  }

  #canFocus($item: MenuItemElement) {
    const index = this.#children().indexOf($item);
    return $item.focusable !== false && !$item.disabled && !this.items[index]?.disabled;
  }

  // Sub menus ----------------------------------------------------------------

  #handleSubMenuOpen($item: MenuItemElement) {
    // One open sub menu per menu
    if (this.#openItem && this.#openItem !== $item) {
      this.#openItem.closeSubMenu?.();
    }
    this.#openItem = $item;
    // Opened under the pointer: that is where it will leave from
    this.#exitPoint = $item === this.#hoverItem ? this.#lastPoint : null;
  }

  #handleSubMenuClose($item: MenuItemElement) {
    if (this.#openItem === $item) {
      this.#openItem = null;
      this.#exitPoint = null;
    }
  }

  // Pointer ------------------------------------------------------------------

  #handlePointerMove(e: PointerEvent) {
    // Touch has no hover: a tap opens the sub menu
    if (e.pointerType === 'touch') return;
    const point = { x: e.clientX, y: e.clientY };
    this.#lastPoint = point;
    const $item = this.#itemFromEvent(e);
    if ($item && $item === this.#openItem) {
      this.#exitPoint = point;
    }
    const changed = $item !== this.#hoverItem;
    if (changed) {
      this.#hoverItem = $item;
      if ($item && this.#canFocus($item)) {
        this.#focusFromPointer($item);
      }
    }
    this.#schedule(point, changed);
  }

  #handlePointerLeave(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    // Into the sub menu, or out of the menu: the open sub menu stays
    this.#clearTimer();
    this.#hoverItem = null;
  }

  /**
   * After the pointer has been on an item for a moment: close the open sub
   * menu if it belongs to another item, and open this item's sub menu.
   * Moving within the item keeps the timer running; only heading toward
   * the open sub menu postpones it.
   */
  #schedule(point: Point, changed: boolean) {
    const $item = this.#hoverItem;
    // Padding, dividers and the open item itself change nothing
    if (!$item || $item === this.#openItem || $item.focusable === false
      || (!this.#openItem && !$item.hasSubMenu)) {
      this.#clearTimer();
      return;
    }
    const aiming = this.#isAiming(point);
    if (!changed && this.#timer !== undefined && !aiming && !this.#timerAiming) return;
    this.#clearTimer();
    this.#timerAiming = aiming;
    this.#timer = setTimeout(() => this.#activate($item), aiming ? PgMenu.aimDelay : PgMenu.hoverDelay);
  }

  #clearTimer() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#timerAiming = false;
  }

  #activate($item: MenuItemElement) {
    this.#timer = undefined;
    this.#timerAiming = false;
    if ($item !== this.#hoverItem || !$item.isConnected) return;
    if (this.#openItem && this.#openItem !== $item) {
      this.#openItem.closeSubMenu?.();
    }
    if ($item.hasSubMenu && !$item.isSubMenuOpen) {
      $item.openSubMenu?.(false);
    }
  }

  /**
   * The pointer left the open item and is inside the triangle between where
   * it left and the near edge of the sub menu: it is heading there, so the
   * items it crosses on the way should not close the sub menu.
   */
  #isAiming(point: Point) {
    const apex = this.#exitPoint;
    const rect = this.#openItem?.getSubMenuRect?.();
    if (!apex || !rect || rect.height === 0) return false;
    const x = rect.left >= apex.x
      ? rect.left
      : rect.right <= apex.x
        ? rect.right
        : null;
    if (x === null) return false;
    return pointInTriangle(point, apex, { x, y: rect.top }, { x, y: rect.bottom });
  }

  /**
   * Focus follows the pointer, so the keyboard carries on from the hovered
   * item, but only when focus is already on a menu item: a filter field or a
   * combobox input keeps its focus.
   */
  #focusFromPointer($item: MenuItemElement) {
    if (!isMenuItemFocused() || $item.shadowRoot?.activeElement) return;
    this.#pointerFocus = true;
    try {
      $item.focus({ preventScroll: true });
    } finally {
      this.#pointerFocus = false;
    }
  }

  // Keyboard -----------------------------------------------------------------

  #handleFocusIn(e: FocusEvent) {
    if (this.#pointerFocus) return;
    // The keyboard moved to another item: the open sub menu was the old one's
    const $item = this.#itemFromEvent(e);
    if ($item && this.#openItem && $item !== this.#openItem) {
      this.#openItem.closeSubMenu?.();
    }
  }

  #handleKeyDown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key) {
      case 'Home':
        this.#focusIndex(this.#firstFocusable());
        e.preventDefault();
        return;
      case 'End':
        this.#focusIndex(this.#lastFocusable());
        e.preventDefault();
        return;
    }
    // Space activates the item unless it continues a typed search
    if (e.key.length === 1 && (e.key !== ' ' || this.#typeahead !== '')) {
      const $item = this.#itemFromEvent(e);
      const index = $item ? this.#children().indexOf($item) : -1;
      if (this.#typeAhead(e.key, index)) {
        e.preventDefault();
      }
    }
  }

  /** Move focus to the next item whose label starts with the typed text. */
  #typeAhead(key: string, fromIndex: number) {
    clearTimeout(this.#typeaheadTimer);
    this.#typeahead += key.toLowerCase();
    this.#typeaheadTimer = setTimeout(() => this.#typeahead = '', TYPEAHEAD_RESET);
    const search = this.#typeahead;
    // Pressing one letter again cycles through the items starting with it
    const repeated = [...search].every((c) => c === search[0]);
    const query = repeated ? search[0] : search;
    const start = repeated ? fromIndex + 1 : Math.max(fromIndex, 0);
    const count = this.items.length;
    for (let n = 0; n < count; n++) {
      const i = (start + n) % count;
      const label = `${this.items[i]?.label ?? ''}`.trim().toLowerCase();
      if (label.startsWith(query) && this.#isFocusable(i)) {
        this.#focusIndex(i);
        return true;
      }
    }
    return false;
  }

  #isFocusable(index: number) {
    const item = this.$items.children[index] as any;
    return !!item && item.focusable !== false && !this.items[index]?.disabled;
  }

  #firstFocusable() {
    for (let i = 0; i < this.items.length; i++) {
      if (this.#isFocusable(i)) { return i; }
    }
    return -1;
  }

  #lastFocusable() {
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.#isFocusable(i)) { return i; }
    }
    return -1;
  }

  #focusIndex(index: number) {
    if (index === -1) return;
    (this.$items.children[index] as HTMLElement)?.focus();
  }

  /**
   * Focus is about to wrap past the first or last item.
   * @returns false when a listener called preventDefault() to stop it.
   */
  #wrap(direction: 'up' | 'down') {
    return this.dispatchEvent(new CustomEvent('wrap', {
      detail: { direction },
      cancelable: true,
    }));
  }

  #focus(index, fallback, initIndex) {
    if (index === initIndex) {
      return;
    }
    if (index === -1) {
      return this.#focus(this.items.length - 1, fallback, initIndex);
    }
    if (index >= this.items.length) {
      return this.#focus(0, fallback, initIndex);
    }
    const item = this.$items.children[index] as any;
    if (item.focusable === false || this.items[index].disabled) {
      return this.#focus(index + fallback, fallback, initIndex);
    }
    item?.focus();
  }

  /** Focus an item by index; -1 focuses the first item that can take focus. */
  focus(index) {
    if (index === -1) {
      this.#focusIndex(this.#firstFocusable());
    } else {
      const item = this.$items.children[index] as HTMLElement;
      item?.focus();
    }
  }

  /**
   * Calculate height of items + gap + padding
   * @param startIndex Start index.
   * @param endIndex End index.
   */
  getItemOffset(startIndex, endIndex): number {
    const computedStyle = getComputedStyle(this.$items);
    let height = parseInt(computedStyle.getPropertyValue('padding-top'), 10);
    const total = this.items.length;
    if (startIndex > total || endIndex > total) {
      throw new Error('startIndex or endIndex not within range of items');
    }
    for (let i = startIndex; i < endIndex; i++) {
      const ele = this.$items.children[i] as any;
      height += ele.getHeight();
    }
    return height;
  }

  /**
   * Get the height of an individiaual item.
   * @param index Item index
   * @returns {number} Item height
   */
  getItemHeight(index) {
    if (index > this.items.length) {
      throw new Error('index outside range of items');
    }
    const ele = this.$items.children[index] as any;
    return ele.getHeight();
  }

}
