# Overlay Menu

The `PgOverlayMenu` creates an overlay menu above a source element. For standard menu lists use the `PgMenuItem` for the check.

Components that use `PgOverlayMenu` include:

- `pg-button-menu`

## Placement

The menu opens below the source. The browser keeps it in the viewport, re-checking on scroll, resize, and when the items change:

1. Below the source when it fits.
2. Flipped above the source when below would clip the bottom of the screen.
3. When it fits neither way, it shrinks to the space between the source and the edge of the screen on the side with more room, and scrolls. It never covers the source.

Near the right edge the menu aligns to the source's right side instead. Keyboard focus scrolls the focused item into view.

| CSS Variables | Default | Description |
| ------------- | ------- | ----------- |
| `--pg-overlay-menu-viewport-gap` | `0.25rem` | Space kept between a shrunk menu and the edge of the screen. |

## Usage

```typescript
import PgMenuItem from '@pictogrammers/components/pg/menuItem';

#isOpen: false;
handleSourceClick() {
  if (this.#isOpen) { return; }
  this.#isOpen = true;
  const result = await PgOverlayMenu.open({
    source: this.$element,
    items: [{
      label: 'Item 1',
      value: 'item1',
      type: PgMenuItem
    }, {
      label: 'Item 2',
      value: 'item2',
      type: PgMenuItem
    }]
  });
  this.#isOpen = false;
  console.log(result);
}
```
