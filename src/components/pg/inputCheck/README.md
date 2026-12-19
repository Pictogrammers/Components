# `<pg-input-check>`

The `pg-input-check` component is a styled checkbox.

```typescript
import '@pictogrammers/components/pg/inputCheck';
import PgInputCheck from '@pictogrammers/components/pg/inputCheck';
```

```html
<pg-input-check></pg-input-check>
```

## Attributes

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| value      | &#x2705; | `true` or `false` |
| read-only  | &#x2705; | Clicks and keyboard presses don't toggle it. Default `false` |

## Events

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| change     | &#x2705; | Click toggles boolean. |

## CSS Variables

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-input-check-blank-color`  | `#453C4F` | Color       |
| `--pg-input-check-chcked-color`  | `#453C4F`  | Color       |
| `--pg-icon-size` | `1.5rem`  | Width / Height      |