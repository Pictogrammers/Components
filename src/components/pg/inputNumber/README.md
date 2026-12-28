# `<pg-input-number>`

The `pg-input-number` component creates an input that accepts number input.

```typescript
import '@pictogrammers/components/pgInputNumber';
import PgInputNumber from '@pictogrammers/components/pgInputText';
```

```html
<pg-input-number part="input" value="50"></pg-input-number>
```

```typescript
// handle plus and minus buttons
this.$input.addEventListener('input', (e: any) => {
  const { value } = e.detail;
  this.$input.value = value;
});
```

## Attributes

| Attributes  | Tested   | Description |
| ----------- | -------- | ----------- |
| name        |          | Unique name in `pg-form` |
| value       |          | Field value |
| step        |          | Default `1` |
| min         |          | Default `-1 * Number.MAX_SAFE_INTEGER` |
| max         |          | Default `Number.MAX_SAFE_INTEGER` |
| placeholder |          | Placeholder text |
| read-only   | Yes      | Value can't be edited; also hides the buttons. Default `false` |
| disable-buttons | Yes  | Hide the plus and minus buttons. Default `false` |
| label       | Yes      | Accessible name (`aria-label`) for the input when no visible `<label>` can reference it, ex: `Width` next to `Height` |
| prefix-text | Yes      | Short text inside the field before the value, ex: `W` |
| prefix-path | Yes      | SVG path of an icon inside the field before the value, ex: an angle |

## Prefix

A letter or icon can sit inside the field, before the value, like `W` and `H` for a size or an angle icon for a rotation. The value then starts after the prefix, which takes `--pg-input-number-prefix-width` of the input's start padding.

```html
<pg-input-number prefix-text="W" label="Width" value="320"></pg-input-number>
<pg-input-number prefix-path="M...Z" label="Rotation" value="45"></pg-input-number>
```

### Drag to scrub

Drag the prefix sideways to change the value: one `step` per pixel, or 10 steps per pixel while Shift is held. The value stops at `min` / `max`. It dispatches `input` as it changes and one `change` when the pointer is released. A click without a drag still focuses the input. A `read-only` value can't be scrubbed. Like the plus and minus buttons, it reports the new value in `input` events; set `value` from them.

The prefix is a `<label>` for the input: clicking it focuses the input, and its text names the input when `label` is not set. A single letter is a short name, so set `label` too (ex: `Width`); an icon has no text, so always set `label` with `prefix-path`.

## Layout

The plus and minus buttons are stacked on the right of the input, plus on top. Together they are as tall as the input, so they never make the field taller, and the icons scale to fit. They are also hidden while `read-only` is set. Set `disable-buttons` to remove them; the input then takes the full width with all four corners rounded.

```html
<pg-input-number value="50" disable-buttons></pg-input-number>
```

## Accessibility

The plus and minus buttons only show icons, so they are named "Increase" and "Decrease" for screen readers.

## CSS Custom Properties

| Property | Default | Description |
| -------- | ------- | ----------- |
| `--pg-input-number-buttons-width` | `1.5rem` | Width of the button column |
| `--pg-input-number-icon-size` | `1rem` | Largest size of the plus / minus icons |
| `--pg-input-number-gap` | `0` | Space between the input and the buttons |
| `--pg-input-number-input-end-radius` | `0` | Right corners of the input, next to the buttons |
| `--pg-input-number-plus-border-radius` | `0 0.125rem 0 0` | Plus button corners, or set `--pg-input-number-plus-border-{top-left,top-right,bottom-right,bottom-left}-radius` |
| `--pg-input-number-minus-border-radius` | `0 0 0.125rem 0` | Minus button corners, or set `--pg-input-number-minus-border-{top-left,top-right,bottom-right,bottom-left}-radius` |
| `--pg-input-number-plus-padding-inline` / `-block` | `0` | Plus button padding |
| `--pg-input-number-minus-padding-inline` / `-block` | `0` | Minus button padding |
| `--pg-input-number-border-color` | `#453C4F` | Input border |
| `--pg-input-number-padding-inline` / `-block` | `0.5rem` / `0.25rem` | Input padding |
| `--pg-input-number-font-size` | `1rem` | Font size; falls back to `--pg-input-font-size`. |
| `--pg-input-number-line-height` | `normal` | Line height; falls back to `--pg-input-line-height`. |
| `--pg-input-number-border-radius` | `0.125rem` | Input corners; falls back to `--pg-input-border-radius`. |
| `--pg-input-number-prefix-width` | `1.5rem` | Width of the prefix; replaces the input's start padding when a prefix is shown. |
| `--pg-input-number-prefix-color` | `#453C4F` | Prefix text and icon color. |
| `--pg-input-number-prefix-opacity` | `0.7` | Prefix opacity. |
| `--pg-input-number-prefix-font-size` | `0.75rem` | Prefix text size. |
| `--pg-input-number-prefix-font-weight` | `600` | Prefix text weight. |
| `--pg-input-number-prefix-icon-size` | `1rem` | Prefix icon width / height. |
| `--pg-input-number-prefix-cursor` | `ew-resize` | Cursor over the prefix, and while scrubbing. |

## Events

| Events     | Tested   | Description |
| ---------- | -------- | ----------- |
| change     |          | `{ detail: { value, name }` |
| input      |          | `{ detail: { value, name }` |

Padding falls back to the shared `--pg-input-padding-inline` / `--pg-input-padding-block` (set by `pg-properties`).
