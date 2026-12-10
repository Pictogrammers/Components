import { Component, Prop, Part } from '@pictogrammers/element';

import template from './modalPrompt.html';
import style from './modalPrompt.css';

import PgModal from '../modal/modal';
import PgButton from '../button/button';
import PgInputText from '../inputText/inputText';
import PgModalHeader from '../modalHeader/modalHeader';

// Side effect imports register the elements; type-only imports are dropped.
import '../button/button';
import '../inputText/inputText';
import '../modalHeader/modalHeader';
import '../modalBody/modalBody';
import '../modalFooter/modalFooter';

@Component({
  selector: 'pg-modal-prompt',
  template,
  style
})
export default class PgModalPrompt extends PgModal {
  @Prop() header: string = 'Please provide a value';
  @Prop() message: string = '';
  @Prop() value: string = '';
  @Prop() placeholder: string = '';
  @Prop() cancel: string = 'Cancel';
  @Prop() okay: string = 'Okay';

  @Part() $header: PgModalHeader;
  @Part() $headerText: HTMLHeadingElement;
  @Part() $message: HTMLParagraphElement;
  @Part() $input: PgInputText;
  @Part() $okay: PgButton;
  @Part() $cancel: PgButton;

  openCallback() {
    this.$dialog.setAttribute('aria-describedby', 'message');
    super.openCallback();
  }

  connectedCallback() {
    this.$okay.addEventListener('click', this.#handleOkay.bind(this));
    this.$cancel.addEventListener('click', this.#handleCancel.bind(this));
    this.$input.addEventListener('keydown', this.#handleInputKeyDown.bind(this));
  }

  #handleInputKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Enter') {
      return;
    }
    e.preventDefault();
    // Enter also confirms IME composition (Japanese, Chinese, Korean...).
    // keyCode 229 catches Safari, where isComposing is already false.
    if (e.isComposing || e.keyCode === 229) {
      return;
    }
    this.#handleOkay();
  }

  #handleOkay() {
    this.close(this.$input.value);
  }

  #handleCancel() {
    this.close(null);
  }

  render(changes) {
    if (changes.header) {
      this.$headerText.textContent = this.header;
      // The heading lives in another shadow root, so aria-labelledby
      // cannot reach the field. Name it directly.
      this.$input.label = this.header;
    }
    if (changes.message) {
      this.$message.textContent = this.message;
    }
    if (changes.value) {
      this.$input.value = this.value;
    }
    if (changes.placeholder) {
      this.$input.placeholder = this.placeholder;
    }
    if (changes.okay) {
      this.$okay.textContent = this.okay;
    }
    if (changes.cancel) {
      this.$cancel.textContent = this.cancel;
    }
  }
}
