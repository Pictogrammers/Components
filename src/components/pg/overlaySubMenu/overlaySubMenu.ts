import { Component, Part, Prop } from '@pictogrammers/element';

import PgMenu from '../menu/menu';
import PgOverlay from '../overlay/overlay';

import template from './overlaySubMenu.html';
import style from './overlaySubMenu.css';

// Only allow a single open context menu
const stack: PgOverlaySubMenu[] = [];
const stack2: PgOverlaySubMenu[] = [];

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

  render(changes) {
    if (changes.items) {
      //if (this.value !== null) {
      //  this.items.forEach(item => item.checked = false);
      //  this.items.find(item => item.value === this.value.value).checked = true;
      //}
      this.$menu.items = this.items;
    }
  }

  connectedCallback() {
    stack.pop()?.close();
    stack.push(this);
    stack2.push(this);
    this.$menu.addEventListener('select', this.#handleSelect.bind(this));
    this.$menu.addEventListener('close', this.#handleClose.bind(this));
    this.$overlay.popover = 'auto';
    if (this.source !== null) {
      // @ts-ignore
      this.$overlay.showPopover({
        source: this.source
      });
    }
    this.$overlay.addEventListener('toggle', this.#toggle.bind(this));
    // Position
    const rect = this.source?.getBoundingClientRect();
    const x = 0, y = 0; // this.x - (rect?.left || 0),
    //  y = this.y - (rect?.top || 0);
    // ToDo: update to CSS Variables
    this.$overlay.style.setProperty('--pg-overlay-menu-_x', `${x}px`);
    this.$overlay.style.setProperty('--pg-overlay-menu-_y', `${y}px`);
    // Focus
    this.$menu.focus(0);
    this.scrollFocusIntoView();
    // Should return focus
    this.#handleDown = this.#down.bind(this);
    document.addEventListener('pointerdown', this.#handleDown);
  }

  #ignore = false;
  #handleDown;
  #down(e: MouseEvent) {
    this.#ignore = e.composedPath().includes(this.source as any);
  }

  #toggle(e: ToggleEvent) {
    if (e.newState === 'closed') {
      //this.close();
      if (stack2.length === 0 && this.#ignore) {
        console.log(e);
        this.source?.focus();
      }
    }
  }

  disconnectedCallback() {
    stack2.pop();
    document.removeEventListener('pointerdown', this.#handleDown);
  }

  #handleClose(e: any) {
    const { depth } = e.detail;
    console.log('close', depth);
    if (depth === 1) {
      this.close(null);
    } else {
      this.close();
    }
  }

  #handleSelect(e: any) {
    const { item, indexes } = e.detail;
    //e.detail.item.index = e.detail.indexes;
    this.close({
      indexes,
      item,
    });
    this.source?.focus();
  }
}