# `<pg-menu>`

The `PgMenuItemIcon` is the `PgMenuItem` with icon support. The `pg-menu` can use both in the same list, but this component has the overhead of includig `PgIcon`.

## Usage

```typescript
import '@pictogrammers/components/pgMenuItemIcon.js';
```

```typescript
this.$items = [{
  type: PgMenuItemIcon,
  icon: '',
  label: 'Item 1'
}];
```

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| `label`    |          | Item label. |
| `icon`     |          | Item icon. |
| `checked`  | &#x2705; | `true` / `false`: a checkable item, announced as checked or not checked. Leave out (`null`, the default) for a plain item. |
| `radio`    | &#x2705; | With `checked`: one choice of a group, announced as a radio item and shown with a dot. Selecting it checks it and unchecks the adjacent radio items. Default `false`. |
| `disabled` |          | Item disabled. Its sub menu does not open. |
| `items`    | &#x2705; | Sub menu items. Opens on hover, click, ArrowRight, Enter or Space; see [Sub menus](../menu/README.md#sub-menus). |

## Events

```typescript
this.$item.addEventListener('select', (e: any) => {
  const { index } = e.detail;
});
```