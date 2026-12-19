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

## Events

| Events     | Tested   | Description |
| ---------- | -------- | ----------- |
| change     |          | `{ detail: { value, name }` |
| input      |          | `{ detail: { value, name }` |
