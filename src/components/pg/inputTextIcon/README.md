# `<pg-input-text>`

The `pg-input-text` component creates an input that accepts text input.

```typescript
import '@pictogrammers/components/pgInputText';
import { PgInputRange } from '@pictogrammers/components/pgInputText';
```

```html
<pg-input-text value="50"></pg-input-text>
```

## Attributes

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| name       |          | Unique name in `pg-form` |
| value      |          | Field value |

## Events

| Events     | Tested   | Description |
| ---------- | -------- | ----------- |
| change     |          | `{ detail: { value }` |
| input      |          | `{ detail: { value }` |

## CSS Variables

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-input-text-icon-size` | `1.5rem` | Icon width / height. |
| `--pg-input-text-icon-offset-block` | `calc(0.25rem + 1px)` | Icon distance from the top of the input. |
