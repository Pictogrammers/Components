# `<pg-input-toggle>`

The `pg-input-toggle` component is an on / off switch. It renders a `button` with `role="switch"` so it is keyboard accessible (`Space` / `Enter`) and announced correctly by screen readers.

```typescript
import '@pictogrammers/components/pg/inputToggle';
import PgInputToggle from '@pictogrammers/components/pg/inputToggle';
```

```html
<pg-input-toggle value="true">Notifications</pg-input-toggle>
```

| Slots       | Tested   | Description |
| ----------- | -------- | ----------- |
| default     |          | Optional label. Clicking the label also toggles. |

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| value      | &#x2705; | `true` or `false` (default). |
| disabled   | &#x2705; | Prevents interaction. |
| read-only  | &#x2705; | Shows the value but ignores clicks and keyboard. Remains focusable. |
| name       |          | Passed back in the `change` event detail. |

| Events     | Tested   | Description |
| ---------- | -------- | ----------- |
| change     | &#x2705; | `event = { detail: { value, name } }` |

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-input-toggle-width` | `2.5rem` | Track width. |
| `--pg-input-toggle-height` | `1.5rem` | Track height. Thumb scales with it. |
| `--pg-input-toggle-gap` | `0.5rem` | Space between switch and label. |
| `--pg-input-toggle-color` | `#453C4F` | Label color. |
| `--pg-input-toggle-font-size` | `1rem` | Label font size. |
| `--pg-input-toggle-border-color` | `#453C4F` | Off track border. |
| `--pg-input-toggle-background-color` | `#FFFFFF` | Off track background. |
| `--pg-input-toggle-thumb-color` | `#453C4F` | Off thumb color. |
| `--pg-input-toggle-checked-border-color` | `#453C4F` | On track border. |
| `--pg-input-toggle-checked-background-color` | `#453C4F` | On track background. |
| `--pg-input-toggle-checked-thumb-color` | `#FFFFFF` | On thumb color. |
| `--pg-input-toggle-hover-border-color` | `#4f8ff9` | `:hover` track border. |
| `--pg-input-toggle-disabled-color` | `#AAAAAA` | Disabled color. |
| `--pg-input-toggle-disabled-background-color` | `#FFFFFF` | Disabled background. |
| `--pg-focus-color` | `rgb(79, 143, 249, 0.5)` | Focus ring. |
