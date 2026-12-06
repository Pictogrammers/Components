import { Component, Prop, Part } from '@pictogrammers/element';

import template from './nodeInputText.html';
import style from './nodeInputText.css';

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
  // Validation message, '' when valid. Shown by the parent editor; here it
  // marks the field invalid for styling and assistive tech.
  @Prop() error: string = '';

  @Part() $input: HTMLInputElement;
  @Part() $remove: HTMLButtonElement;

  connectedCallback() {
    this.$input.addEventListener('change', (e: any) => {
      e.stopPropagation();
      this.dispatchEvent(new CustomEvent('change', {
        detail: {
          index: this.index,
          value: this.$input.value,
        }
      }));
    });
    this.$input.addEventListener('input', (e: any) => {
      e.stopPropagation();
      this.dispatchEvent(new CustomEvent('input', {
        detail: {
          index: this.index,
          value: this.$input.value,
        }
      }));
    });
    this.$input.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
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
      if (invalid) {
        this.$input.setAttribute('aria-invalid', 'true');
        this.$input.setAttribute('aria-description', this.error);
      } else {
        this.$input.removeAttribute('aria-invalid');
        this.$input.removeAttribute('aria-description');
      }
    }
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
