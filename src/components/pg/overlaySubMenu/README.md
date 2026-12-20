# Overlay Sub Menu

The `PgOverlaySubMenu` opens a sub menu beside a parent menu item. Menu items open it for you when they have `items`. See [Sub menus](../menu/README.md#sub-menus) for how they open and close.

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

Menu items handle this through `MenuItemController`; open one directly only for a custom item type.

```typescript
const result = await PgOverlaySubMenu.open({
  source: this.$button, // the parent item's button
  items: this.items,
  preventFocus: false, // true leaves focus on the parent item (hover)
});
```

| Result | Meaning |
| ------ | ------- |
| `{ indexes, item }` | An item was selected. |
| `null` | Escape or ArrowLeft: focus the parent item. |
| `false` | Dismissed by a click elsewhere, or closed by its parent menu. |
| `undefined` | Close every menu (only when no `onCloseAll` is given). |

`onCloseAll(detail)` is called instead of resolving `undefined`, synchronously, when every menu should close (Tab). Menu items use it to close the whole chain during the keydown, so the root menu can give focus back to its source before the browser moves focus on.

`PgOverlaySubMenu.forSource(source)` returns the open sub menu of a parent item. On it, `focusFirst()` moves focus into the sub menu and `close(false)` closes it with its own sub menus.

Pressing the parent item while its sub menu is open would normally light dismiss the sub menu (the item is outside the sub menu's popover). The sub menu stays open instead.
