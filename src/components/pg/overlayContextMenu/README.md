# Overlay Menu

The `PgOverlayContextMenu` creates an overlay menu above a source element. For standard menu lists use the `PgMenuItem` for the check.

Components that use `PgOverlayContextMenu` include:

- `pg-nodes`

## Placement

The menu opens at the pointer (`x` / `y`, viewport coordinates) and stays in the viewport:

1. Down and to the right of the pointer.
2. Flipped up when down would clip the bottom of the screen.
3. When it fits neither way, it shrinks to the space between the pointer and the edge of the screen on the side with more room, and the list scrolls. The `filter` input stays visible.

Near the right edge it opens to the left of the pointer. Filtering re-sizes the menu without moving it away from the pointer.

| CSS Variables | Default | Description |
| ------------- | ------- | ----------- |
| `--pg-overlay-menu-viewport-gap` | `0.25rem` | Space kept between a shrunk menu and the edge of the screen. |

## Usage

```typescript
import PgMenuItem from '@pictogrammers/components/pg/menuItem';

#isOpen: false;
handleSourceClick(e: MouseEvent) {
  if (this.#isOpen) { return; }
  this.#isOpen = true;
  const result = await PgOverlayContextMenu.open({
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

## Filter

Set `filter: true` to render an input above the menu that filters the root items by label. The input receives focus when the menu opens; press <kbd>ArrowDown</kbd> to move focus into the menu, and <kbd>ArrowUp</kbd> on the first item to return to the input.

```typescript
const result = await PgOverlayContextMenu.open({
  source: this.$element,
  x: e.clientX,
  y: e.clientY,
  filter: true,
  items
});
```
