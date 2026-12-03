# `<pg-input-rating>`

The `pg-input-rating` component is a star rating input. With `read-only` it displays a rating, including half stars for fractional values such as an average.

```typescript
import '@pictogrammers/components/pg/inputRating';
import PgInputRating from '@pictogrammers/components/pg/inputRating';
```

```html
<pg-input-rating value="3"></pg-input-rating>
<pg-input-rating value="4.5" read-only></pg-input-rating>
```

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| value      | &#x2705; | Number from `0` to `max`. Defaults to `0`. Displays to the nearest half star. |
| max        | &#x2705; | Number of stars. Defaults to `5`. |
| read-only  | &#x2705; | Display only. Not focusable, rendered as an image with a label such as "Rating: 4.5 out of 5". |
| disabled   | &#x2705; | Shows the value muted and ignores input. |
| name       |          | Passed back in the `change` event detail. |
| label      | &#x2705; | Accessible name. Defaults to `Rating`. |

| Events     | Tested   | Description |
| ---------- | -------- | ----------- |
| change     | &#x2705; | `event = { detail: { value, name } }` |

## Keyboard

The interactive rating is a `slider`.

| Key | Action |
| --- | ------ |
| `ArrowRight` / `ArrowUp` | Increase by one star. |
| `ArrowLeft` / `ArrowDown` | Decrease by one star. |
| `Home` | Clear to `0`. |
| `End` | Set to `max`. |

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-input-rating-size` | `1.5rem` | Star width / height. |
| `--pg-input-rating-gap` | `0.125rem` | Space between stars. |
| `--pg-input-rating-color` | `#453C4F` | Filled star color. |
| `--pg-input-rating-empty-color` | `#453C4F` | Empty star outline color. |
| `--pg-input-rating-hover-color` | `#4f8ff9` | Preview color while hovering. |
| `--pg-input-rating-disabled-color` | `#AAAAAA` | Disabled color. |
| `--pg-input-rating-readonly-size` | `--pg-input-rating-size` | Star size when `read-only`. |
| `--pg-input-rating-readonly-gap` | `0` | Space between stars when `read-only`. |
| `--pg-focus-color` | `rgb(79, 143, 249, 0.5)` | Focus ring. |
