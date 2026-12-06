import { Component, Prop, Part } from '@pictogrammers/element';

import PgNodeInputText from '../nodeInputText/nodeInputText';
import PgOverlayMenu from '../overlayMenu/overlayMenu';
import template from './nodeEditorText.html';
import style from './nodeEditorText.css';

@Component({
  selector: 'pg-node-editor-text',
  style,
  template,
})
export default class PgNodeEditorText extends HTMLElement {

  static type = 'Text';

  @Prop() label: string = '';
  @Prop() value: string = '';
  @Prop() name: string = '';
  // (value) => string[] of suggestions for the typed text (arg `oninput`)
  @Prop() suggest: any = null;
  // (value) => string | null error message (arg `onvalidate`)
  @Prop() validate: any = null;

  @Part() $label: HTMLSpanElement;
  @Part() $input: PgNodeInputText;
  @Part() $error: HTMLSpanElement;

  #initialized = false;
  // The text as typed; this.value is the value set from outside
  #text = '';
  #menu: PgOverlayMenu | null = null;

  connectedCallback() {
    if (this.#initialized) return;
    this.#initialized = true;
    this.$input.addEventListener('change', (e: any) => {
      e.stopPropagation();
      this.#text = e.detail.value;
      this.#runValidate();
      this.dispatchEvent(new CustomEvent('change', {
        detail: {
          value: e.detail.value,
        }
      }));
    });
    this.$input.addEventListener('input', (e: any) => {
      e.stopPropagation();
      this.#text = e.detail.value;
      this.#runValidate();
      this.#showSuggestions();
      this.dispatchEvent(new CustomEvent('input', {
        detail: {
          value: e.detail.value,
        }
      }));
    });
    // ArrowDown in the field (pg-node-input-text emits inputnext) moves into
    // the suggestions when they are open.
    this.$input.addEventListener('inputnext', () => {
      this.#menu?.$menu.focus(0);
    });
    this.$input.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.#menu) {
        e.preventDefault();
        e.stopPropagation();
        this.#closeMenu();
      }
    });
    // Leaving the field (not into the suggestions) closes them
    this.addEventListener('focusout', () => {
      setTimeout(() => {
        if (!this.#menu) return;
        const active = document.activeElement;
        if (active !== this.#menu && !this.matches(':focus-within')) {
          this.#closeMenu();
        }
      });
    });
  }

  disconnectedCallback() {
    this.#closeMenu();
  }

  render(changes: any) {
    if (changes.label) {
      this.$label.textContent = this.label;
    }
    if (changes.value) {
      this.$input.value = this.value;
      this.#text = this.value;
    }
    if (changes.value || changes.validate) {
      this.#runValidate();
    }
  }

  #runValidate() {
    let message: string | null = null;
    if (typeof this.validate === 'function') {
      try {
        message = this.validate(this.#text) ?? null;
      } catch (error: any) {
        message = `${error?.message ?? error}`;
      }
    }
    const text = message ? `${message}` : '';
    this.$error.textContent = text;
    this.$error.parentElement?.classList.toggle('invalid', text !== '');
    this.$input.error = text;
  }

  // Suggestions from the arg's oninput, shown under the field without taking
  // focus. Updated in place while open.
  #showSuggestions() {
    const list = typeof this.suggest === 'function' ? (this.suggest(this.#text) ?? []) : [];
    const items = list
      .filter((name: any) => `${name}` !== this.#text)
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
      source: this.$input,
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

  #pick(value: string) {
    this.#text = value;
    this.$input.value = value;
    this.#runValidate();
    this.dispatchEvent(new CustomEvent('input', { detail: { value } }));
    this.dispatchEvent(new CustomEvent('change', { detail: { value } }));
    this.$input.focus();
  }

  get height() {
    return 2;
  }

  focus() {
    this.$input.focus();
  }
}
