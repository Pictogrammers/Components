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
| select     |          | `event = { detail: { indexes, item } }` |
| close      |          | `event = { detail: { depth } }` |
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

## CSS Variables

| Variable | Default |
| -------- | ------- |
| `--pg-menu-padding` | `0.25rem` |
| `--pg-menu-border-width` | `0` |
| `--pg-menu-background-color` | `transparent` |
| `--pg-menu-box-shadow` | `none` |