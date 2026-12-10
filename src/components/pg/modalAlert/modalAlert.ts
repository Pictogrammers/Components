import { Component, Prop, Part } from '@pictogrammers/element';

import template from './modalAlert.html';
import style from './modalAlert.css';

import PgModal from '../modal/modal';
import PgButton from '../button/button';
import PgModalHeader from '../modalHeader/modalHeader';

// Side effect imports register the elements; type-only imports are dropped.
import '../button/button';
import '../modalHeader/modalHeader';
import '../modalBody/modalBody';
import '../modalFooter/modalFooter';

@Component({
  selector: 'pg-modal-alert',
  template,
  style
})
export default class PgModalAlert extends PgModal {
  @Prop() header: string = 'Are you sure?';
  @Prop() message: string = 'Are you sure?';

  @Part() $header: PgModalHeader;
  @Part() $headerText: HTMLHeadingElement;
  @Part() $message: HTMLDivElement;
  @Part() $okay: PgButton;

  openCallback() {
    this.$dialog.setAttribute('aria-describedby', 'message');
    super.openCallback();
  }

  connectedCallback() {
    this.$okay.addEventListener('click', this.#handleOkay.bind(this));
  }

  #handleOkay() {
    this.close();
  }

  render(changes) {
    if (changes.header) {
      this.$headerText.textContent = this.header;
    }
    if (changes.message) {
      this.$message.textContent = this.message;
    }
  }
}
