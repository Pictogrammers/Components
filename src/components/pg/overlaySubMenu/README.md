# Overlay Menu

The `PgOverlaySubMenu` creates an overlay menu above a source element. For standard menu lists use the `PgMenuItem` for the check.

Components that use `PgOverlaySubMenu` include:

- `pg-menu-item`
- `pg-menu-item-icon`

## Placement

The sub menu opens beside its parent item and stays in the viewport, first option that fits:

1. Right of the item, tops aligned.
2. Right of the item, flipped up (bottoms aligned) when it would clip the bottom of the screen.
3. The same two on the left of the item, when the right side has no room.
4. When it is taller than the screen, it fills the screen height and scrolls.

| CSS Variables | Default | Description |
| ------------- | ------- | ----------- |
| `--pg-overlay-menu-viewport-gap` | `0.25rem` | Space kept between a shrunk menu and the edge of the screen. |

## Usage

```typescript
import PgMenuItem from '@pictogrammers/components/pg/overlaySubMenu';

#isOpen: false;
handleSourceClick(e: MouseEvent) {
  if (this.#isOpen) { return; }
  this.#isOpen = true;
  const result = await PgOverlaySubMenu.open({
    source: this.$element,
    x: e.clientX,
    y: e.clientY,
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
