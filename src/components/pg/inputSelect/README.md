# `<pg-input-select>`

The `pg-input-select` component creates an select drop down.

```typescript
import '@pictogrammers/components/pgInputSelect';
import { PgInputSelect } '@pictogrammers/components/pgInputSelect';
```

```html
<pg-input-select></pg-input-select>
```

## Attributes

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| options    |          | `[{ label: 'hello', value: 'world' }]` |
| value      |          | `world` |
| default    |          | Item shown when `value` is empty, e.g. `{ label: 'None', value: '' }` |
| readOnly   |          | Prevents opening the menu and keyboard selection. |

## Events

| Event     | Tested   | Detail |
| --------- | -------- | ----------- |
| change    |          | `{ value: 'world' }` |

The component does not update its own `value` on selection; assign `value` back in the `change` handler to commit it.

## CSS Variables

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-input-select-padding` | `0.25rem 0.75rem` | Label padding; falls back to `--pg-input-padding-block` / `--pg-input-padding-inline`. |
| `--pg-input-select-font-size` | `1rem` | Font size; falls back to `--pg-input-font-size`. |
| `--pg-input-select-line-height` | `normal` | Line height; falls back to `--pg-input-line-height`. |
| `--pg-input-select-border-radius` | `0.25rem` | Corner radius; falls back to `--pg-input-border-radius`. |
| `--pg-input-select-chevron-size` | `1.5rem` | Chevron width / height. |
