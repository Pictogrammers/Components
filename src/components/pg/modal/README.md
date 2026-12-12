# `PgModal`

The `PgModal` is a base class for creating modals. It renders a native `<dialog>` opened with `showModal()`.

```typescript
import PgModal from '@pictogrammers/components/pg/modal';
```

```typescript
import { Component, Prop, Part } from '@pictogrammers/element';

import '@pictogrammers/components/pg/modalHeader';
import '@pictogrammers/components/pg/modalBody';
import '@pictogrammers/components/pg/modalFooter';

@Component({
  selector: 'my-modal',
  template: `
    <pg-modal-header>
      <h1>My Modal</h1>
    </pg-modal-header>
    <pg-modal-body>Hello!</pg-modal-body>
    <pg-modal-footer>
      <button part="close" autofocus>Close</button>
    </pg-modal-footer>
  `
})
export default class MyModal extends PgModal {
  @Part() $close: HTMLButtonElement;
  connectedCallback() {
    this.$close.addEventListener('click', () => {
      this.close();
    });
  }
}
```

```typescript
const result = await MyModal.open({});
```

Use `pg-modal-header`, `pg-modal-body`, and `pg-modal-footer` as purely presentational sections for the header, body, and footer of a modal.

When the dialog contains a `pg-modal-body`, the header and footer stay fixed and only the body scrolls once the content is taller than the viewport allows. Place the sections directly in the template, not inside a wrapper element.

## Accessibility

The browser provides the modal behavior, so subclasses should not add it again.

- **Do not** add `role="dialog"`, `aria-modal`, a focus trap, or an `Escape` key handler. `showModal()` makes the page inert, keeps focus inside the dialog, and closes on `Escape` or the back gesture.
- `Escape` (and other close requests) resolve `open()` with `null`.
- `close()` returns focus to the element that opened the modal.
- The dialog is named by its first `h1`–`h6`, or by `pg-modal-header` when there is no heading. Use an `h1` for the title. To name it another way, override `openCallback()` and set `aria-label` or `aria-labelledby` on `this.$dialog` before calling `super.openCallback()`.
- Mark the control that should receive focus with `autofocus`. This also works on components with a `focus()` method, such as `pg-button`, `pg-input-text` and `pg-input-number`. In a destructive confirmation, focus the safe action (for example, Cancel).
- Menus and popovers opened while a modal is open are placed inside its `<dialog>`, so they are not made inert.

## CSS Variables

| CSS Variables              | Default                            | Description |
| -------------------------- | ---------------------------------- | ----------- |
| `--pg-modal-background`    | `#fff`                             | Dialog background |
| `--pg-modal-color`         | `inherit`                          | Dialog text color |
| `--pg-modal-border-radius` | `0.5rem`                           | Dialog corner radius |
| `--pg-modal-box-shadow`    | `0 1px 1rem rgba(0, 0, 0, 0.5)`    | Dialog shadow |
| `--pg-modal-min-width`     | `15rem`                            | Dialog minimum width |
| `--pg-modal-backdrop`      | `rgba(0, 0, 0, 0.6)`               | Backdrop color. Browsers where `::backdrop` does not inherit use the default. |

## Parts

| Part   | Description |
| ------ | ----------- |
| dialog | The native `<dialog>` element. |
