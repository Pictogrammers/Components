import { Component, Prop, Part } from '@pictogrammers/element';

import PgOverlayMenu from '../overlayMenu/overlayMenu';
import template from './nodeInputText.html';
import style from './nodeInputText.css';

// Calls an editor arg's onvalidate(value, index); returns '' when valid. A
// thrown error is shown as the message.
export function runValidate(validate: any, value: string, index: number | undefined): string {
  if (typeof validate !== 'function') return '';
  try {
    const message = validate(value, index);
    return message ? `${message}` : '';
  } catch (error: any) {
    return `${error?.message ?? error}`;
  }
}

@Component({
  selector: 'pg-node-input-text',
  style,
  template,
})
export default class PgNodeInputText extends HTMLElement {

  @Prop() index: number;
  @Prop() value: string = '';
  @Prop() name: string = '';
  @Prop() removable: boolean = false;
  // Validation message, '' when valid. Marks the field invalid (outline,
  // aria) and floats below it while the field is hovered or focused.
  @Prop() error: string = '';
  // (value) => string[] suggestions for the typed text, shown under the field
  @Prop() suggest: any = null;

  @Part() $input: HTMLInputElement;
  @Part() $remove: HTMLButtonElement;
  @Part() $error: HTMLSpanElement;

  #initialized = false;
  #menu: PgOverlayMenu | null = null;

  connectedCallback() {
    if (this.#initialized) return;
    this.#initialized = true;
    this.$input.addEventListener('change', (e: any) => {
      e.stopPropagation();
      this.#emit('change');
    });
    this.$input.addEventListener('input', (e: any) => {
      e.stopPropagation();
      this.#emit('input');
      this.#showSuggestions();
    });
    this.$input.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.#menu) {
        e.preventDefault();
        e.stopPropagation();
        this.#closeMenu();
      } else if (e.key === 'ArrowDown' && this.#menu) {
        // Into the open suggestions instead of the next field
        e.preventDefault();
        this.#menu.$menu.focus(0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.dispatchEvent(new CustomEvent('inputprevious', {
          detail: {
            index: this.index,
            selectionIndex: this.$input.selectionDirection === 'forward'
              ? this.$input.selectionStart
              : this.$input.selectionEnd,
          }
        }));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.dispatchEvent(new CustomEvent('inputnext', {
          detail: {
            index: this.index,
            selectionIndex: this.$input.selectionDirection === 'forward'
              ? this.$input.selectionStart
              : this.$input.selectionEnd,
          }
        }));
      } else if (e.key === 'Enter' && this.$input.value !== '') {
        e.preventDefault();
        this.dispatchEvent(new CustomEvent('enter', {
          detail: {
            index: this.index,
          }
        }));
      }
    });
    this.$remove.addEventListener('click', (e: any) => {
      this.dispatchEvent(new CustomEvent('remove', {
        detail: {
          index: this.index,
        }
      }));
    });
    // Leaving the field (not into the suggestions) closes them
    this.addEventListener('focusout', () => {
      setTimeout(() => {
        if (!this.#menu) return;
        if (document.activeElement !== this.#menu && !this.matches(':focus-within')) {
          this.#closeMenu();
        }
      });
    });
  }

  disconnectedCallback() {
    this.#closeMenu();
  }

  render(changes: any) {
    if (changes.value) {
      this.$input.value = this.value;
    }
    if (changes.removable) {
      this.$remove.classList.toggle('hide', !this.removable);
    }
    if (changes.error) {
      const invalid = !!this.error;
      this.$input.classList.toggle('invalid', invalid);
      this.$error.textContent = invalid ? this.error : '';
      if (invalid) {
        this.$input.setAttribute('aria-invalid', 'true');
        this.$input.setAttribute('aria-description', this.error);
      } else {
        this.$input.removeAttribute('aria-invalid');
        this.$input.removeAttribute('aria-description');
      }
    }
  }

  #emit(type: 'input' | 'change') {
    this.dispatchEvent(new CustomEvent(type, {
      detail: {
        index: this.index,
        value: this.$input.value,
      }
    }));
  }

  // Suggestions shown under the field without taking focus; updated in place
  // while open. ArrowDown moves into them, Escape closes them.
  #showSuggestions() {
    const text = this.$input.value;
    const list = typeof this.suggest === 'function' ? (this.suggest(text) ?? []) : [];
    const items = list
      .filter((name: any) => `${name}` !== text)
      .map((name: any) => ({ label: `${name}`, value: `${name}` }));
    if (items.length === 0) {
      this.#closeMenu();
      return;
    }
    if (this.#menu) {
      const current = this.#menu.$menu.items;
      current.splice(0, current.length, ...items);
      return;
    }
    this.#openMenu(items);
  }

  async #openMenu(items: any[]) {
    const before = new Set(Array.from(document.querySelectorAll('pg-overlay-menu')));
    const promise = PgOverlayMenu.open({
      source: this,
      items,
      preventFocus: true,
    });
    const menu = (Array.from(document.querySelectorAll('pg-overlay-menu'))
      .find((el) => !before.has(el)) ?? null) as PgOverlayMenu | null;
    this.#menu = menu;
    // Typing while in the list goes back to the field (capture: before the
    // menu item handles the key)
    menu?.addEventListener('keydown', (e: KeyboardEvent) => {
      const printable = e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (printable || e.key === 'Backspace' || e.key === 'Delete') {
        this.$input.focus();
      }
    }, true);
    // ArrowUp on the first suggestion returns to the field
    menu?.$menu.addEventListener('wrap', (e: CustomEvent) => {
      if (e.detail.direction === 'up') {
        e.preventDefault();
        this.$input.focus();
      }
    });
    const result = await promise;
    if (this.#menu === menu) {
      this.#menu = null;
    }
    if (result?.item) {
      this.#pick(`${result.item.value}`);
    }
  }

  #closeMenu() {
    const menu = this.#menu;
    this.#menu = null;
    menu?.close();
  }

  // A picked suggestion is entered as if typed and committed
  #pick(value: string) {
    this.$input.value = value;
    this.#emit('input');
    this.#emit('change');
    this.$input.focus();
  }

  focus() {
    this.$input.focus();
  }

  get selectionStart(){
    return this.$input.selectionStart || 0;
  }
  set selectionStart(value: number) {
    this.$input.selectionStart = value;
  }

  get selectionEnd(){
    return this.$input.selectionEnd || 0;
  }
  set selectionEnd(value: number) {
    this.$input.selectionEnd = value;
  }
}
