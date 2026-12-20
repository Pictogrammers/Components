# `<pg-menu>`

The `pg-menu` component renders a menu list. Menus can be used inline, but are usually created by a parent component. For example:

- `pg-button-menu` - Button Menu
  - Default item `type` is `PgMenuItem`
- `pg-button-icon-menu` - Button Icon Menu
  - Default item `type` is `PgMenuItem`
- `PgMenuOverlay` Utility overlay for menus.
  - The item `type` is required.

```typescript
import '@pictogrammers/components/pg/menu';
```

```html
<pg-menu part="menu"></pg-menu>
```

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| `items`    |          | Set items list. Ex: `{ type: PgMenuItem }` |

```typescript
import PgMenuItem from '@pictogrammers/components/pg/menuItem';

// ...
@Part() $menu: PgMenu;

connectedCallback() {
  this.$menu.items = [{
    label: 'Item 1',
    value: 'item1',
    type: PgMenuItem
  }];
}
```

## Events

| Events     | Tested   | Description |
| ---------- | -------- | ----------- |
| select     | &#x2705; | `event = { detail: { indexes, item } }`. `indexes` lists the item's index at each level, deepest first: selecting the second item of the fourth item's sub menu gives `[1, 3]`. |
| close      | &#x2705; | Escape: `event = { detail: { depth: 1 } }`. Tab: `event = { detail: { depth: -1, key: 'Tab' } }`. The parent closes the menu and returns focus to what opened it; for Tab it must do so during the event (see Keyboard). |
| collapse   | &#x2705; | ArrowLeft. Only a sub menu closes on it; a root menu ignores it. |
| wrap       | &#x2705; | Focus is about to wrap. `ArrowUp` on the first item or `ArrowDown` on the last item. Cancelable, `event = { detail: { direction } }` where `direction` is `up` or `down`. |

By default `ArrowUp` on the first item moves focus to the last item, and `ArrowDown` on the last item moves to the first. Call `preventDefault()` on `wrap` to keep focus where it is, for example to return focus to an input that opened the menu.

```typescript
this.$menu.addEventListener('wrap', (e: CustomEvent) => {
  if (e.detail.direction === 'up') {
    e.preventDefault();
    this.$input.focus();
  }
});
```

## Sub menus

An item with `items` opens a sub menu beside it ([`PgOverlaySubMenu`](../overlaySubMenu/README.md)). Sub menus can nest, and a menu has at most one open sub menu.

### Pointer

- **Hover**: resting on an item for `PgMenu.hoverDelay` (150ms) opens its sub menu. Passing over items quickly opens nothing.
- **Hovering another item** closes the open sub menu after the same delay, and opens that item's sub menu if it has one. Dividers and the menu's padding keep the open sub menu.
- **Heading to the sub menu**: moving diagonally toward the open sub menu crosses other items. While the pointer stays in the triangle between where it left the item and the near edge of the sub menu, those items wait `PgMenu.aimDelay` (300ms) instead, so the sub menu doesn't close on the way.
- **Leaving the menu**: the open sub menu stays open, as in desktop menus.
- **Click** opens the sub menu right away. Clicking its item again keeps it open.
- **Touch** has no hover: a tap opens the sub menu.
- **Focus follows the pointer** when focus is already on a menu item, so the keyboard carries on from the hovered item. A filter field or a combobox input keeps its focus.
- The item of an open sub menu stays highlighted.

### Keyboard

| Keys | Action |
| ---- | ------ |
| ArrowDown / ArrowUp | Next / previous item, wrapping (see `wrap`). |
| Home / End | First / last item. |
| Letters | Next item whose label starts with the typed text. Typing the same letter again cycles through the items starting with it. |
| ArrowRight, Enter, Space | On an item with a sub menu: open it and focus its first item. |
| ArrowLeft, Escape | In a sub menu: close it and focus its item. Escape in a root menu closes it. |
| Tab, Shift + Tab | Close every open menu and move to the next / previous element after the one that opened the menu. |

Moving to another item with the keyboard closes the open sub menu.

Menus are added at the end of the page, so Tab is not prevented: every menu closes and the root menu focuses its source during the keydown, and the browser's Tab then continues from the source. A parent handling `close` with `key: 'Tab'` must restore focus synchronously, as `PgOverlayMenu`, `PgOverlayContextMenu` and `PgOverlaySelectMenu` do.

`PgMenu.hoverDelay` and `PgMenu.aimDelay` are static and can be changed for every menu.

### Accessibility

The list has `role="menu"`, items `role="menuitem"` and dividers `role="separator"`. An item with a sub menu has `aria-haspopup="menu"` and `aria-expanded`.

An item with `checked` set to `true` or `false` is checkable: it has `role="menuitemcheckbox"` and `aria-checked`, so screen readers announce "checked" or "not checked". Leave `checked` out (or `null`) for plain items.

For a set where one item is checked at a time, add `radio: true`: the items have `role="menuitemradio"` and show a dot instead of a check. Set `checked: false` on the others so they are announced as not checked rather than as plain items, and separate the set from other items with a `PgMenuDivider`.

Selecting a radio item checks it and unchecks the other radio items of its group before `select` is dispatched. A group is the run of adjacent radio items, so a divider or any non-radio item ends it. The change is made in the `items` data, so it stays when a sub menu reopens and `e.detail.item.checked` is already `true`. Checkbox items (no `radio`) are not changed: toggle them on `select`.

```typescript
items: [
  { label: 'Left', value: 'left', checked: true, radio: true, type: PgMenuItem },
  { label: 'Center', value: 'center', checked: false, radio: true, type: PgMenuItem },
  { label: 'Right', value: 'right', checked: false, radio: true, type: PgMenuItem },
]
```

### Custom item types

To take part in sub menus, an item type implements `hasSubMenu`, `isSubMenuOpen`, `openSubMenu(focus)`, `closeSubMenu()` and `getSubMenuRect()`. `MenuItemController` (`menuItem/menuItemController.ts`) provides all of it, plus the keyboard and events: see `PgMenuItem`.

## CSS Variables

| Variable | Default |
| -------- | ------- |
| `--pg-menu-padding` | `0.25rem` |
| `--pg-menu-border-width` | `0` |
| `--pg-menu-background-color` | `transparent` |
| `--pg-menu-box-shadow` | `none` |