# `<pg-badge>`

The `pg-badge` component is a small label for counts and statuses. Use `value` for counts (optionally capped with `max`), slot content for text or icons, or `dot` for a simple indicator.

```typescript
import '@pictogrammers/components/pg/badge';
import PgBadge from '@pictogrammers/components/pg/badge';
```

```html
<pg-badge>New</pg-badge>
<pg-badge value="120" max="99"></pg-badge> <!-- 99+ -->
<pg-badge variant="danger" dot label="Unread messages"></pg-badge>
```

| Slots       | Tested   | Description |
| ----------- | -------- | ----------- |
| default     |          | Badge contents. Hidden when `value` is set or when `dot`. |

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| variant    | &#x2705; | `neutral` (default), `brand`, `info`, `success`, `warning`, `danger` |
| value      | &#x2705; | Text to render, replaces the slot. Typically a count. |
| max        | &#x2705; | Caps numeric `value`, ex: `max="99"` renders `99+`. `0` (default) is uncapped. |
| dot        | &#x2705; | Render a small dot with no content. |
| label      | &#x2705; | Accessible label. Recommended for `dot` and counts that need context. |

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-badge-height` | `1.25rem` | Height and minimum width. |
| `--pg-badge-padding-inline` | `0.375rem` | Horizontal padding. |
| `--pg-badge-border-radius` | `height / 2` | Corner radius. |
| `--pg-badge-font-size` | `0.75rem` | Font size. |
| `--pg-badge-font-weight` | `600` | Font weight. |
| `--pg-badge-dot-size` | `0.5rem` | Dot width / height. |
| `--pg-badge-{variant}-color` | | Text color per variant. |
| `--pg-badge-{variant}-background-color` | | Background color per variant. |
| `--pg-badge-brand-border-color` | `#453C4F` | Border for `brand` variant. |

### Positioning

The badge renders inline. To overlay it on an avatar or icon, position it in the parent.

```html
<span style="position: relative; display: inline-flex;">
  <pg-icon path="M...Z"></pg-icon>
  <pg-badge value="3" style="position: absolute; top: -0.5rem; right: -0.75rem;"></pg-badge>
</span>
```
