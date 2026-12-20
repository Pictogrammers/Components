# `<pg-menu>`

The `PgMenuItem` is used with the `pg-menu` as a `type: PgMenuItem`.

For icon support use `PgMenuItemIcon`.

## Usage

```typescript
import '@pictogrammers/components/pgMenuItem.js';
```

```typescript
this.$items = [{
  type: PgMenuItem,
  label: 'Item 1',
  items: [{
    type: PgMenuItem,
    label: 'Sub Item 1',
  }]
}];
```

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| `label`    |          | Item label. |
| `checked`  | &#x2705; | `true` / `false`: a checkable item, announced as checked or not checked. Leave out (`null`, the default) for a plain item. |
| `radio`    | &#x2705; | With `checked`: one choice of a group, announced as a radio item and shown with a dot. Selecting it checks it and unchecks the adjacent radio items. Default `false`. |
| `disabled` | &#x2705; | Item disabled. Its sub menu does not open. |
| `items`    | &#x2705; | Sub menu items. Opens on hover, click, ArrowRight, Enter or Space; see [Sub menus](../menu/README.md#sub-menus). |

| CSS Variable        | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-menu-item-border-radius`  | `0.25rem` | Radius       |
| `--pg-menu-item-radio` / `-hover-radio` / `-disabled-radio` | dot | Image (`url(...)`) for a checked radio item, like `--pg-menu-item-check`. |

## Events

```typescript
this.$item.addEventListener('select', (e: any) => {
  // user clicks 'Sub Item 1'
  const { indexes, item } = e.detail;
  // indexes = [0, 0]
  console.log(item.label);
});
```