# `<pg-input-combobox>`

The `pg-input-combobox` component creates a text input that filters a dropdown list of options.

```typescript
import '@pictogrammers/components/pgInputCombobox';
import { PgInputCombobox } from '@pictogrammers/components/pgInputCombobox';
```

```html
<pg-input-combobox></pg-input-combobox>
```

## Attributes

| Attributes  | Tested   | Description |
| ----------- | -------- | ----------- |
| options     |          | `[{ label: 'hello', value: 'world' }]` |
| value       |          | `world` |
| placeholder |          | `Search...` |
| name        |          | `fieldName` |

## Events

| Event     | Tested   | Detail |
| --------- | -------- | ----------- |
| change    |          | `{ value: 'world', label: 'hello' }` |

## CSS Variables

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-input-combobox-padding` | `0.25rem 0.75rem` | Input padding; falls back to `--pg-input-padding-block` / `--pg-input-padding-inline`. |
| `--pg-input-combobox-font-size` | `1rem` | Font size; falls back to `--pg-input-font-size`. |
| `--pg-input-combobox-line-height` | `normal` | Line height; falls back to `--pg-input-line-height`. |
| `--pg-input-combobox-border-radius` | `0.25rem` | Corner radius; falls back to `--pg-input-border-radius`. |
| `--pg-input-combobox-chevron-size` | `1.5rem` | Chevron width / height. |
