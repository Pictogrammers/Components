import PgOverlaySubMenu from '../overlaySubMenu/overlaySubMenu';

/** What a menu item component provides to the controller. */
export interface MenuItemHost extends HTMLElement {
  index: number;
  items: any[];
  disabled: boolean;
  checked: boolean | null;
  radio?: boolean;
}

/**
 * For the `checked` prop: `null` / `undefined` is a plain item, `true` /
 * `false` (or `'true'` / `'false'` / `''`) a checkable one.
 */
export function normalizeChecked(value: any): boolean | null {
  if (value === null || value === undefined) {
    return null;
  }
  return value === true || value === 'true' || value === '';
}

/**
 * Shared behavior of menu items (`pg-menu-item`, `pg-menu-item-icon`):
 * activation, keyboard, ARIA state and the item's sub menu.
 *
 * Events dispatched on the host, handled by `pg-menu`:
 * - `select` `{ indexes, item }`
 * - `up` / `down` `{ index }` ArrowUp / ArrowDown
 * - `close` `{ depth: 1 }` Escape (close this menu),
 *   `{ depth: -1, key: 'Tab' }` Tab (close every menu)
 * - `collapse` ArrowLeft (only a sub menu closes on it)
 * - `submenuopen` / `submenuclose` this item's sub menu opened or closed
 */
export default class MenuItemController {
  #host: MenuItemHost;
  #source: HTMLElement;
  #overlay: PgOverlaySubMenu | null = null;
  // Sub menus closed by close(): their result is ignored
  #closedByParent: WeakSet<PgOverlaySubMenu> = new WeakSet();

  constructor(host: MenuItemHost, source: HTMLElement) {
    this.#host = host;
    this.#source = source;
    source.addEventListener('click', this.#handleClick.bind(this));
    source.addEventListener('keydown', this.#handleKeyDown.bind(this));
    this.update();
  }

  get hasSubMenu() {
    return (this.#host.items?.length ?? 0) > 0;
  }

  get isOpen() {
    return this.#overlay !== null;
  }

  /** The open sub menu, or null. */
  get subMenu() {
    return this.#overlay;
  }

  /** Sync ARIA with the host. Call when `items`, `disabled` or `checked` change. */
  update() {
    // A checkable item is announced as checked / not checked, as a checkbox
    // or, with radio, as one choice of a group
    const checked = normalizeChecked(this.#host.checked);
    if (checked === null) {
      this.#source.setAttribute('role', 'menuitem');
      this.#source.removeAttribute('aria-checked');
    } else {
      this.#source.setAttribute('role', this.#host.radio ? 'menuitemradio' : 'menuitemcheckbox');
      this.#source.setAttribute('aria-checked', `${checked}`);
    }
    if (this.hasSubMenu) {
      this.#source.setAttribute('aria-haspopup', 'menu');
      this.#source.setAttribute('aria-expanded', `${this.isOpen}`);
    } else {
      this.#source.removeAttribute('aria-haspopup');
      this.#source.removeAttribute('aria-expanded');
    }
    if (this.isOpen && (this.#host.disabled || !this.hasSubMenu)) {
      this.close();
    }
  }

  #dispatch(type: string, detail?: any) {
    this.#host.dispatchEvent(new CustomEvent(type, { detail }));
  }

  #handleClick(e: MouseEvent) {
    if (this.#host.disabled) return;
    if (this.hasSubMenu) {
      // Enter / Space click (detail 0) moves into the sub menu; a pointer
      // click opens it and leaves focus on the item, like hover.
      this.open(e.detail === 0);
      return;
    }
    this.#dispatch('select', {
      indexes: [this.#host.index],
      item: undefined, // determined by parent
    });
  }

  #handleKeyDown(e: KeyboardEvent) {
    switch (e.key) {
      case 'ArrowDown':
        this.#dispatch('down', { index: this.#host.index });
        break;
      case 'ArrowUp':
        this.#dispatch('up', { index: this.#host.index });
        break;
      case 'ArrowRight':
        if (!this.hasSubMenu || this.#host.disabled) return;
        this.open(true);
        break;
      case 'ArrowLeft':
        this.#dispatch('collapse');
        break;
      case 'Escape':
        this.#dispatch('close', { depth: 1 });
        break;
      case 'Tab':
        // Close every menu. The root menu gives focus back to what opened
        // it during this keydown, so the browser's Tab (not prevented)
        // carries on from there instead of from the end of the page.
        this.#dispatch('close', { depth: -1, key: 'Tab' });
        return;
      default:
        return;
    }
    e.preventDefault();
  }

  /**
   * Open the sub menu. With `focus` its first item takes focus; when it is
   * already open that moves focus into it.
   */
  async open(focus = false) {
    if (!this.hasSubMenu || this.#host.disabled) return;
    if (this.#overlay) {
      if (focus) {
        this.#overlay.focusFirst();
      }
      return;
    }
    // pg-menu closes any other open sub menu
    this.#dispatch('submenuopen');
    const items = this.#host.items;
    const promise = PgOverlaySubMenu.open({
      source: this.#source,
      value: items[0],
      items,
      preventFocus: !focus,
      // Close every menu now, not after this promise settles: Tab needs
      // focus back on the root menu's source during the keydown.
      onCloseAll: (detail: any) => {
        this.close();
        this.#dispatch('close', { ...detail, depth: -1 });
      },
    });
    const overlay = PgOverlaySubMenu.forSource(this.#source);
    this.#overlay = overlay;
    this.update();
    const result = await promise;
    if (overlay === null || this.#closedByParent.has(overlay)) return;
    this.#closed(overlay);
    if (result === null) {
      // Escape / ArrowLeft in the sub menu
      this.#host.focus();
    } else if (result) {
      const { indexes, item } = result;
      this.#dispatch('select', {
        indexes: [...indexes, this.#host.index],
        item,
      });
    } else if (result === undefined) {
      this.#dispatch('close', { depth: -1 });
    }
    // false: dismissed by a click elsewhere, nothing else to do
  }

  /** Close the sub menu (and its own sub menus) without closing this menu. */
  close() {
    const overlay = this.#overlay;
    if (!overlay) return;
    this.#closedByParent.add(overlay);
    this.#closed(overlay);
    overlay.close(false);
    // Focus was in the sub menu (now removed): keep it in this menu
    if (this.#host.isConnected && (!document.activeElement || document.activeElement === document.body)) {
      this.#host.focus({ preventScroll: true });
    }
  }

  #closed(overlay: PgOverlaySubMenu) {
    if (this.#overlay !== overlay) return;
    this.#overlay = null;
    this.update();
    this.#dispatch('submenuclose');
  }
}
