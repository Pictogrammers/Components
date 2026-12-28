# `<pg-input-color>`

The `pg-input-color` component edits a color as red, green and blue numbers or as a hex code. The toggle on the right switches between the two; RGB is the default. The swatch on the left opens [`PgOverlayColor`](../overlayColor/README.md) to pick the color from a color wheel.

```typescript
import '@pictogrammers/components/pg/inputColor';
import PgInputColor from '@pictogrammers/components/pg/inputColor';
```

```html
<pg-input-color value="#4F8FF9" label="Accent color"></pg-input-color>
<pg-input-color value="#E91E63" format="hex"></pg-input-color>
```

```typescript
this.$color.addEventListener('change', (e: any) => {
  const { value, rgb } = e.detail; // '#4F8FF9', { r: 79, g: 143, b: 249 }
});
```

`value` is always `#RRGGBB`, whichever format is shown. It also accepts `#RGB`, a hex code without the `#`, or `rgb(r, g, b)`.

## Attributes

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| name       | &#x2705; | Unique name in `pg-form`, sent back in event details |
| value      | &#x2705; | Color as `#RRGGBB`. Default `#000000` |
| format     | &#x2705; | `rgb` (default) or `hex`: which fields are shown |
| read-only  | &#x2705; | Fields can't be edited and the swatch doesn't open the picker. Default `false` |
| label      | &#x2705; | Accessible name for the field. Default `Color` |

## Events

| Events | Tested   | Description |
| ------ | -------- | ----------- |
| input  | &#x2705; | While typing or dragging in the picker. `{ detail: { value, rgb, name } }` |
| change | &#x2705; | When a field is left or the picker closes, if the color changed. `{ detail: { value, rgb, name } }` |
| format | &#x2705; | When the toggle switches format. Not sent when the `format` prop is set. `{ detail: { format, previousFormat } }` |

## Behavior

- Typing an R, G or B number above 255 uses 255; leaving the field shows the number used.
- A hex code is used as soon as it is valid. Until then the text turns red and is marked invalid; leaving the field puts back the last valid color.
- The picker updates the field live. Escape in the picker puts back the color from before it opened and sends no `change`.

## Accessibility

The field is a group named by `label`. The R, G and B inputs are named "Red", "Green" and "Blue". The swatch is named "Choose color, current #RRGGBB" and reports whether the picker is open. The toggle shows the current format and is named, for example, "Format RGB, switch to hex".

## CSS Custom Properties

| Property | Default | Description |
| -------- | ------- | ----------- |
| `--pg-input-color-border-color` | `#453C4F` | Field and toggle border |
| `--pg-input-color-background` | `#FFFFFF` | Field background |
| `--pg-input-color-color` | `#453C4F` | Text color |
| `--pg-input-color-swatch-width` | `1.5rem` | Width of the swatch |
| `--pg-input-color-padding-block` | `0.25rem` | Padding above and below the numbers |
| `--pg-input-color-invalid-color` | `#B3261E` | Text of an invalid hex code |
| `--pg-input-color-format-hover-background` / `-color` | `#453C4F` / `#FFFFFF` | Toggle on hover |
| `--pg-input-color-font-size` | `1rem` | Font size of the numbers; falls back to `--pg-input-font-size`. |
| `--pg-input-color-line-height` | `normal` | Line height; falls back to `--pg-input-line-height`. |
| `--pg-input-color-swatch-min-height` | `1.25rem` | Smallest height of the swatch |
| `--pg-input-color-swatch-padding` | `0.25rem` | Space around the swatch |
| `--pg-input-color-letter-padding-inline-start` | `0.375rem` | Space before the R, G and B letters |
| `--pg-input-color-channel-min-width` | `2.25rem` | Smallest width of each R, G and B number |
| `--pg-input-color-channel-padding-inline` | `0.25rem` | Padding of each R, G and B number |
| `--pg-input-color-format-min-width` | `2.75rem` | Smallest width of the format toggle |
| `--pg-input-color-format-padding-inline` | `0.5rem` | Padding of the format toggle |

`--pg-input-color-padding-block` falls back to the shared `--pg-input-padding-block`.
