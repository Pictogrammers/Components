import { Component, Part } from '@pictogrammers/element';

import template from './modal.html';
import style from './modal.css';

import PgOverlay from '../overlay/overlay';

const LABEL_ID = 'pg-modal-label';

@Component({
  template,
  style
})
export default class PgModal extends PgOverlay {
  @Part() $dialog: HTMLDialogElement;

  #closed = false;

  openCallback() {
    const $dialog = this.$dialog;
    this.#labelDialog($dialog);
    // Escape, the back gesture and other close requests close the dialog
    // natively. Resolve open() with null when that happens.
    $dialog.addEventListener('close', () => {
      this.close(null);
    });
    // showModal() makes the page inert, traps focus and adds ::backdrop.
    $dialog.showModal();
    // Shadow hosts such as pg-button are skipped by the browser's own
    // autofocus, so delegate to their focus() method.
    this.shadowRoot?.querySelector<HTMLElement>('[autofocus]')?.focus();
  }

  /**
   * Name the dialog by its heading unless the subclass template already set
   * aria-label or aria-labelledby on the dialog.
   */
  #labelDialog($dialog: HTMLDialogElement) {
    if ($dialog.hasAttribute('aria-label') || $dialog.hasAttribute('aria-labelledby')) {
      return;
    }
    // A heading may sit inside pg-modal-header, so look for headings first.
    const $label = $dialog.querySelector('h1, h2, h3, h4, h5, h6')
      ?? $dialog.querySelector('pg-modal-header');
    if ($label) {
      $label.id ||= LABEL_ID;
      $dialog.setAttribute('aria-labelledby', $label.id);
    }
  }

  close(result?: any) {
    // The close event also calls this, so only the first call resolves.
    if (this.#closed) {
      return;
    }
    this.#closed = true;
    // close() before removal so the browser returns focus to the opener.
    if (this.$dialog?.open) {
      this.$dialog.close();
    }
    super.close(result);
  }
}
