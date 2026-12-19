# Overlay Color

`PgOverlayColor` opens a color picker next to a source element: a hue wheel with a saturation and brightness square inside it. `pg-input-color` opens it from its swatch.

```typescript
import PgOverlayColor from '@pictogrammers/components/pg/overlayColor';

const result = await PgOverlayColor.open({
  source: this.$button,
  value: '#4F8FF9',
  // Optional: called with '#RRGGBB' on every change while open
  onInput: (value) => {
    this.$preview.style.background = value;
  },
});
// '#RRGGBB', or undefined if cancelled with Escape
```

| Props   | Description |
| ------- | ----------- |
| source  | Element the picker opens next to; focus returns to it after Enter or Escape |
| value   | Starting color, `#RRGGBB`, `#RGB` or `rgb(r, g, b)` |
| onInput | Called with `#RRGGBB` each time the color changes. After Escape it is called once more with the starting color |

## Using the picker

- **Wheel**: drag around the ring to pick the hue. Red is at the top.
- **Square**: drag to pick saturation (left to right) and brightness (bottom to top).
- **Original swatch**: the left swatch under the wheel shows the starting color; click it to go back to it.
- **Closing**: Enter or clicking outside keeps the color. Escape puts back the starting color and resolves `undefined`.

| Keys | Wheel | Square |
| ---- | ----- | ------ |
| Arrow keys | Hue by 1 degree, wrapping around | Left / Right: saturation by 1%. Up / Down: brightness by 1% |
| Shift + arrow keys | By 10 | By 10% |
| Page Up / Page Down | Hue by 10 degrees | Brightness by 10% |
| Home / End | 0 / 359 degrees | Saturation 0% / 100% |

The square has focus when the picker opens.

## Placement

Below the source, aligned to its left edge. It flips above the source when below would clip, and aligns to the right edge near the right side of the screen.

## Accessibility

The picker is a non-modal dialog named "Color picker". The wheel is a slider named "Hue" ("120 degrees"); the square is a slider named "Saturation and brightness" ("Saturation 50%, brightness 80%").

## CSS Custom Properties

| Property | Default | Description |
| -------- | ------- | ----------- |
| `--pg-overlay-color-size` | `12rem` | Wheel diameter; the square scales with it |
| `--pg-overlay-color-ring-width` | `1.25rem` | Thickness of the hue ring |
| `--pg-overlay-color-padding` | `0.75rem` | Space inside the overlay |
| `--pg-overlay-color-background` | `#FFFFFF` | Overlay background |
| `--pg-overlay-color-color` | `#453C4F` | Text color |
| `--pg-overlay-color-border-color` | `#453C4F` | Overlay border |
| `--pg-overlay-color-border-radius` | `0.5rem` | Overlay corners |

## Color utilities

`overlayColor/utils.ts` exports `parseColor`, `normalizeColor`, `rgbToHex`, `rgbToHsv`, `hsvToRgb` and `clamp`.
