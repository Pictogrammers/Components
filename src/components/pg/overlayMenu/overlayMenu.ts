import { Component, Part, Prop } from '@pictogrammers/element';

// Registers pg-menu: the template waits for it before connecting
import '../menu/menu';
import PgMenu from '../menu/menu';
import PgOverlay from '../overlay/overlay';

import template from './overlayMenu.html';
import style from './overlayMenu.css';

@Component({
  selector: 'pg-overlay-menu',
  template,
  style
})
export default class PgOverlayMenu extends PgOverlay {
  @Part() $overlay: HTMLDivElement;
  @Part() $menu: PgMenu;

  @Prop() source: HTMLElement | null = null;
  @Prop() default: any = null;
  @Prop() items: any[] = [];
  @Prop() value: any = null;
  @Prop() preventFocus: boolean = false;

  render(changes) {

  }

  connectedCallback() {
    this.$menu.items = this.items;
    this.$menu.addEventListener('select', this.#handleSelect.bind(this));
    this.$menu.addEventListener('close', this.#handleMenuClose.bind(this));
    this.$overlay.popover = 'auto';
    if (this.source !== null) {
      // @ts-ignore
      this.$overlay.showPopover({
        source: this.source,
      });
    }
    this.$overlay.addEventListener('toggle', this.#toggle.bind(this));
    // Position
    const rect = this.source?.getBoundingClientRect();
    let x = 0, y = 0;
    const value = this.value === null || typeof this.value !== 'object'
      ? this.value
      : this.value.value;
    // value is an item in the items list
    const index = this.value === null
      ? 0
      : this.items.findIndex(x => x.value === value);
    // Focus
    if (!this.preventFocus) {
      this.$menu.focus(index);
      this.scrollFocusIntoView();
    }
    // Overlay
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        console.log(entry);
        // entry.isIntersecting will be false if it is entirely outside the viewport
        if (!entry.isIntersecting) {
          console.log('Element is completely outside the viewport');
        } else {
          console.log('Element is at least partially inside the viewport');
        }
      });
    }, {
      // @ts-ignore
      trackVisibility: true,
      delay: 100,
      root: null,      // Defaults to the browser viewport
      threshold: 0     // Triggers as soon as even 1 pixel enters or leaves
    });

    observer.observe(this.$overlay);
  }

  #toggle(e: ToggleEvent) {
    // Light dismiss (a click elsewhere): focus stays where the user clicked.
    // Selecting and Escape return focus to the source in their own handlers.
    if (e.newState === 'closed') {
      this.close();
    }
  }

  disconnectedCallback() {
  }

  #handleSelect(e: any) {
    // e.detail.item.index = e.detail.index;
    const { indexes, item } = e.detail;
    this.close({
      indexes,
      item
    });
    this.source?.focus();
  }

  #handleMenuClose() {
    this.close();
    this.source?.focus();
  }
}