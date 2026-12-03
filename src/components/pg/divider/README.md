# `<pg-divider>`

The `pg-divider` component is a thin line separating content, horizontally or vertically, with an optional centered label.

```typescript
import '@pictogrammers/components/pg/divider';
import PgDivider from '@pictogrammers/components/pg/divider';
```

```html
<pg-divider></pg-divider>
<pg-divider>or</pg-divider>
<pg-divider orientation="vertical"></pg-divider>
```

| Slots       | Tested   | Description |
| ----------- | -------- | ----------- |
| default     |          | Optional label centered on the line. |

| Attributes  | Tested   | Description |
| ----------- | -------- | ----------- |
| orientation | &#x2705; | `horizontal` (default) or `vertical`. |

An unlabeled divider has `role="separator"`. A labeled divider omits the role so the label text stays readable by screen readers.

A vertical divider stretches to its container's height, so the parent should be a flex row.

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-divider-border-color` | `#D9D6DC` | Line color. |
| `--pg-divider-border-width` | `1px` | Line thickness. |
| `--pg-divider-spacing` | `0.5rem` | Outer margin (block for horizontal, inline for vertical). |
| `--pg-divider-gap` | `0.5rem` | Space between the line and label. |
| `--pg-divider-color` | `#453C4F` | Label color. |
| `--pg-divider-font-size` | `0.875rem` | Label font size. |
| `--pg-divider-min-height` | `1rem` | Minimum vertical height. |
