import { Component, Part } from '@pictogrammers/element';

import PgModal from './modal';
import PgInputNumber from '../inputNumber/inputNumber';
import PgModalConfirm from '../modalConfirm/modalConfirm';
import PgModalPrompt from '../modalPrompt/modalPrompt';
import PgOverlay, { getOverlayContainer } from '../overlay/overlay';

import '../inputNumber/inputNumber';
import '../modalHeader/modalHeader';
import '../modalBody/modalBody';

// jsdom has no showModal() / close() or modal state. Mirror the browser:
// showModal() opens and marks the dialog modal, close() closes it and fires
// the close event in a later task.
const modal = new WeakSet<HTMLDialogElement>();
const dialogProto = HTMLDialogElement.prototype as any;
const nativeMatches = Element.prototype.matches;

beforeAll(() => {
  dialogProto.showModal = function () {
    this.open = true;
    modal.add(this);
  };
  dialogProto.close = function () {
    if (!this.open) { return; }
    this.open = false;
    modal.delete(this);
    setTimeout(() => this.dispatchEvent(new Event('close')));
  };
  dialogProto.matches = function (selector: string) {
    if (selector === ':modal') {
      return modal.has(this);
    }
    return nativeMatches.call(this, selector);
  };
});

afterAll(() => {
  delete dialogProto.showModal;
  delete dialogProto.close;
  delete dialogProto.matches;
});

afterEach(() => {
  while (document.body.firstChild) {
    document.body.removeChild(document.body.firstChild);
  }
});

@Component({
  selector: 'x-test-modal',
  template: `
    <pg-modal-header>Test Title</pg-modal-header>
    <pg-modal-body>Hello</pg-modal-body>
  `
})
class XTestModal extends PgModal { }

@Component({
  selector: 'x-test-focus-modal',
  template: `
    <pg-modal-body>
      <pg-input-number part="first"></pg-input-number>
      <pg-input-number part="second"></pg-input-number>
    </pg-modal-body>
  `
})
class XTestFocusModal extends PgModal {
  @Part() $second: PgInputNumber;
  connectedCallback() {
    this.$second.focus();
  }
}

@Component({
  selector: 'x-test-overlay',
  template: '<div></div>'
})
class XTestOverlay extends PgOverlay { }

function getModal<T extends HTMLElement>(tag: string): T {
  return document.querySelector(tag) as T;
}

// Element runs connectedCallback and render after a Promise.all() when the
// template contains custom elements. A task flushes those microtasks.
function connected() {
  return new Promise((resolve) => setTimeout(resolve));
}

describe('pg-modal', () => {

  it('should open a native dialog with showModal()', () => {
    PgModalConfirm.open({ header: 'Delete', message: 'Sure?' });
    const confirm = getModal<PgModalConfirm>('pg-modal-confirm');
    const $dialog = confirm.$dialog;
    expect($dialog.localName).toBe('dialog');
    expect($dialog.open).toBe(true);
    expect($dialog.matches(':modal')).toBe(true);
  });

  it('should not duplicate native dialog semantics', () => {
    PgModalConfirm.open({});
    const { $dialog } = getModal<PgModalConfirm>('pg-modal-confirm');
    expect($dialog.hasAttribute('role')).toBe(false);
    expect($dialog.hasAttribute('aria-modal')).toBe(false);
  });

  it('should be labelled by its heading and described by its message', async () => {
    PgModalConfirm.open({ header: 'Delete Item', message: 'Are you sure?' });
    await connected();
    const confirm = getModal<PgModalConfirm>('pg-modal-confirm');
    const { $dialog } = confirm;
    const root = confirm.shadowRoot!;
    const $label = root.getElementById($dialog.getAttribute('aria-labelledby')!);
    const $description = root.getElementById($dialog.getAttribute('aria-describedby')!);
    expect($label?.localName).toBe('h1');
    expect($label?.textContent).toBe('Delete Item');
    expect($description?.textContent).toBe('Are you sure?');
  });

  it('should label a subclass by pg-modal-header', () => {
    XTestModal.open({});
    const modal = getModal<XTestModal>('x-test-modal');
    const id = modal.$dialog.getAttribute('aria-labelledby')!;
    const $label = modal.shadowRoot!.getElementById(id);
    expect($label?.localName).toBe('pg-modal-header');
    expect($label?.textContent).toBe('Test Title');
  });

  it('should focus the safe action in a confirm', () => {
    PgModalConfirm.open({});
    const confirm = getModal<PgModalConfirm>('pg-modal-confirm');
    expect(confirm.shadowRoot!.activeElement).toBe(confirm.$cancel);
    expect(confirm.$cancel.shadowRoot!.activeElement?.localName).toBe('button');
  });

  it('should keep focus set by a subclass connectedCallback', async () => {
    XTestFocusModal.open({});
    await connected();
    const modal = getModal<XTestFocusModal>('x-test-focus-modal');
    expect(modal.$dialog.open).toBe(true);
    expect(modal.shadowRoot!.activeElement).toBe(modal.$second);
  });

  it('should resolve the button result and remove itself', async () => {
    const promise = PgModalConfirm.open({});
    await connected();
    const confirm = getModal<PgModalConfirm>('pg-modal-confirm');
    const { $dialog } = confirm;
    confirm.$okay.dispatchEvent(new CustomEvent('click'));
    expect(await promise).toBe(true);
    expect($dialog.open).toBe(false);
    expect(confirm.isConnected).toBe(false);
  });

  it('should resolve null when closed natively (Escape)', async () => {
    const promise = PgModalConfirm.open({});
    const confirm = getModal<PgModalConfirm>('pg-modal-confirm');
    // A close request closes the dialog without calling the component
    confirm.$dialog.close();
    expect(await promise).toBe(null);
    expect(confirm.isConnected).toBe(false);
  });

  it('should only resolve once', async () => {
    const promise = PgModalConfirm.open({});
    const confirm = getModal<PgModalConfirm>('pg-modal-confirm');
    confirm.close(true);
    confirm.close(false);
    expect(await promise).toBe(true);
    // Let the queued close event run
    await new Promise((resolve) => setTimeout(resolve));
  });

  it('should open overlays inside the open modal so they are not inert', () => {
    PgModalConfirm.open({});
    const confirm = getModal<PgModalConfirm>('pg-modal-confirm');
    expect(getOverlayContainer()).toBe(confirm.$dialog);
    XTestOverlay.open({});
    const overlay = confirm.$dialog.querySelector('x-test-overlay');
    expect(overlay).not.toBe(null);
    expect(document.body.querySelector(':scope > x-test-overlay')).toBe(null);
    (overlay as XTestOverlay).close();
    confirm.close();
    expect(getOverlayContainer()).toBe(document.body);
  });

});

describe('pg-modal-prompt', () => {

  it('should name and focus the field', async () => {
    PgModalPrompt.open({ header: 'Rename Item' });
    await connected();
    const prompt = getModal<PgModalPrompt>('pg-modal-prompt');
    const $field = prompt.$input.shadowRoot!.querySelector('input')!;
    expect($field.getAttribute('aria-label')).toBe('Rename Item');
    expect(prompt.shadowRoot!.activeElement).toBe(prompt.$input);
  });

  it('should resolve the value on Enter', async () => {
    const promise = PgModalPrompt.open({ value: 'Untitled' });
    await connected();
    const prompt = getModal<PgModalPrompt>('pg-modal-prompt');
    prompt.$input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(await promise).toBe('Untitled');
  });

  it('should not submit on Enter that confirms IME composition', async () => {
    let result: any = 'pending';
    PgModalPrompt.open({ value: '日本' }).then((value) => result = value);
    await connected();
    const prompt = getModal<PgModalPrompt>('pg-modal-prompt');
    prompt.$input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true }));
    // Safari reports isComposing false but keyCode 229 on the confirming Enter
    prompt.$input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229 } as any));
    await connected();
    expect(result).toBe('pending');
    expect(prompt.isConnected).toBe(true);
  });

});
