import { Component, Prop, Part } from '@pictogrammers/element';

import template from './modalConfirm.html';
import style from './modalConfirm.css';

import PgModal from '../modal/modal';
import PgButton from '../button/button';
import PgModalHeader from '../modalHeader/modalHeader';

// Side effect imports register the elements; type-only imports are dropped.
import '../button/button';
import '../modalHeader/modalHeader';
import '../modalBody/modalBody';
import '../modalFooter/modalFooter';

@Component({
  selector: 'pg-modal-confirm',
  template,
  style
})
export default class PgModalConfirm extends PgModal {
  @Prop() header: string = 'Are you sure?';
  @Prop() message: string = 'Are you sure?';
  @Prop() cancel: string = 'Cancel';
  @Prop() okay: string = 'Okay';

  @Part() $header: PgModalHeader;
  @Part() $headerText: HTMLHeadingElement;
  @Part() $message: HTMLDivElement;
  @Part() $okay: PgButton;
  @Part() $cancel: PgButton;

  openCallback() {
    this.$dialog.setAttribute('aria-describedby', 'message');
    super.openCallback();
  }

  connectedCallback() {
    this.$okay.addEventListener('click', this.#handleOkay.bind(this));
    this.$cancel.addEventListener('click', this.#handleCancel.bind(this));
  }

  #handleOkay() {
    this.close(true);
  }

  #handleCancel() {
    this.close(false);
  }

  render(changes) {
    if (changes.header) {
      this.$headerText.textContent = this.header;
    }
    if (changes.message) {
      this.$message.textContent = this.message;
    }
    if (changes.okay) {
      this.$okay.textContent = this.okay;
    }
    if (changes.cancel) {
      this.$cancel.textContent = this.cancel;
    }
  }
}
