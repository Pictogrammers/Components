# Overlay Menu

The `PgOverlaySelectMenu` creates an overlay menu above a source element. For standard menu lists use the `PgMenuItem` for the check.

Components that use `PgOverlaySelectMenu` include:

- `pg-input-select`
- `pg-json-boolean`

## Placement

The menu stays in the viewport, first option that fits:

1. The selected item laid over the source.
2. Below the source.
3. Flipped above the source.
4. When it fits neither way, it shrinks to the space between the source and the edge of the screen on the side with more room, and scrolls with the selected item in view. It never covers the source.

Near the right edge the menu aligns to the source's right side instead.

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
