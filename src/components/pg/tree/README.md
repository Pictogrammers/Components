# Tree

The `pg-tree` is used to render a tree list of items.

- Folder / Item symbols
- Drag and Drop
- Context Menu

## Usage

While setup for a normal file tree this can be used for any folder structure.

```typescript
import PgTree, { SelectedTreeItem } from '@pictogrammers/components/pg/tree';
```

## Item Data Shape

Each item in the `items` array follows this structure:

```typescript
{
  label: string;
  icon: { path: string };
  disableRename: boolean;
  isFolder: boolean;      // true enables the drop-onto zone and .items CSS class
  expanded?: boolean;     // folders only
  items?: any[];          // child items (folders only)
  actions?: {
    type: typeof PgTreeButtonIcon;
    icon: string;
    enabled: boolean;
    label?: string;       // used as button title / aria-label
  }[];
}
```

## Events

- `select` — one or more items selected / deselected
- `rename` — item label edited inline
- `menu` — right-click context menu requested
- `action` — an action button clicked
- `move` — drag-and-drop reorder completed (the tree has already updated `items`)
- `remove` — items removed via the `Delete` key or `item.remove()`; `{ items: [{ indexes, data }] }` with indexes as they were before removal, highest first

```typescript
this.$tree.addEventListener('select', (e: any) => {
  const { items } = e.detail;
  this.selectedItems = items;
});
```

```typescript
this.$tree.addEventListener('rename', (e: any) => {
  const { item, label } = e.detail;
  item.getData().label = label;
});
```

```typescript
this.$tree.addEventListener('menu', (e: any) => {
  const { item, x, y } = e.detail;
  // show context menu at (x, y) for item
});
```

```typescript
this.$tree.addEventListener('action', (e: any) => {
  const { item, actionIndex } = e.detail;
  switch (actionIndex) {
    case 0:
      // toggle visibility
      break;
    case 1:
      item.remove();
      break;
  }
});
```

```typescript
this.$tree.addEventListener('move', (e: any) => {
  const { position } = e.detail;
  // position is 'before' | 'after' | 'on'
  // The selected items have already been moved in `items`.
});
```

```typescript
this.$tree.addEventListener('remove', (e: any) => {
  const { items } = e.detail;
  items.forEach(({ indexes, data }) => {
    // react to the removed data
  });
});
```

## Methods

| Method | Description |
|---|---|
| `select(indexes, { append?, scroll? })` | Select an item from code without moving focus, for example to mirror a selection made elsewhere. Collapsed ancestors are expanded and the item is scrolled into view (`scroll: false` to skip). Replaces the selection unless `append: true`. Dispatches `select` only when the selection changes, or when items picked were moved by the host since (so it hears their new indexes). |
| `scrollToItem(indexes)` | Scroll an item into view (nearest edge) without focusing or selecting it. Expands collapsed ancestors. |
| `unselect(indexes)` | Deselect one item. Dispatches `select`. |
| `unselectAll()` | Clear the selection. Dispatches `select`. |

```typescript
import PgTree, { TreeSelectOptions } from '@pictogrammers/components/pg/tree';

// Something outside the tree was picked; show it there too.
this.$tree.select([frameIndex, layerIndex]);
```

`items` can also be changed directly (ex: `items.splice(index, 1)`). The selection follows: selected items that moved keep their selection at their new indexes, and removed ones are dropped. This catches up on the next method call or user interaction, without a `select` event for the removal.

## Restricting Moves

Set `canMove` to validate drag-and-drop. Returning `false` cancels the move and no `move` event fires.

```typescript
import PgTree, { TreeCanMove } from '@pictogrammers/components/pg/tree';

// Only allow reordering siblings
this.$tree.canMove = (items, target, position) => {
  return position !== 'on'
    && items.every((idxs) => idxs.length === target.length);
};
```

## SelectedTreeItem API

The `item` object passed in event details wraps the raw data with helper methods:

```typescript
item.indexes          // number[] — path to this item in the tree
item.getData()        // returns the raw data object
item.getParentData()  // returns the parent's raw data (or the tree root)
item.remove()         // removes the item and clears selection
item.move(targetItem, position)  // moves to 'before' | 'after' | 'on' the target
```

## Custom Size

Resize the row height via a CSS variable (default `2`, range `1`–`2`):

```css
pg-tree {
  --pg-tree-size: 1.5;
}
```

## CSS Custom Properties

| Property | Description |
|---|---|
| `--pg-tree-background` | Background of the tree container |
| `--pg-tree-item-background` | Default item row background |
| `--pg-tree-item-color` | Icon and text color |
| `--pg-tree-item-font-size` | Label font size |
| `--pg-tree-selected-primary` | Selection indicator / toggle color |
| `--pg-tree-selected-secondary` | Selected row background |
| `--pg-tree-selected-secondary-hover` | Selected row hover background |
