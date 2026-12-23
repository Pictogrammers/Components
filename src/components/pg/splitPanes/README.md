# `<pg-split-panes>`

The `pg-split-panes` component lays out slotted `pg-pane` elements with resizable dividers placed between each one. Panes can be nested to build complex layouts by placing a `pg-split-panes` inside a `pg-pane`.

It fills the size of its containing element, so give it an explicit height (or place it in a flex/grid layout) in order for it to be visible.

```typescript
import '@pictogrammers/components/pg/splitPane';
import PgSplitPanes from '@pictogrammers/components/pg/splitPane';
import '@pictogrammers/components/pg/pane';
import PgPane from '@pictogrammers/components/pg/pane';
```

```html
<pg-split-panes direction="horizontal">
  <pg-pane label="Files" default-size="12" min-size="8">
    ...
  </pg-pane>
  <pg-pane label="Editor">
    ...
  </pg-pane>
</pg-split-panes>
```

A divider is rendered before every pane except the first. Its label comes from the `label` attribute of the pane that follows it, kept up to date as it changes. A pane with `popout` shows its label in its own header, so its divider has none.

Set `hide` on a pane to hide it. Dividers only show between visible panes, and dragging one resizes the nearest visible pane on each side.

```html
<pg-split-panes>
  <pg-pane>Tree</pg-pane>
  <pg-pane hide>Only shown for some files</pg-pane>
</pg-split-panes>
```

### Popping panes out

Set `popout` on a pane, with a `label`, to give it a header with the label and a button at its top right. The button pops the pane out into a floating panel over the page, and the other panes take its space. Drag the floating panel by its header and resize it from its bottom right corner. Closing it (the header's button) puts the pane back where it was.

```html
<pg-split-panes direction="horizontal">
  <pg-pane label="Layers" popout default-size="12">...</pg-pane>
  <pg-pane label="Canvas">...</pg-pane>
</pg-split-panes>
```

- The pane stays in the DOM where it is, so its content isn't disconnected and connected again: the floating panel is the pane itself, shown in the top layer with the popover API (`popover="manual"`, only while floating), or with `--pg-pane-floating-z-index` where the API isn't supported.
- It first floats just off where it sat, at most 80% of the viewport, and later where it was last closed. Floating panes are kept on screen as the window shrinks.
- Set `floating` to pop a pane out, or back in, from code. A pane set `floating` before it is slotted floats once it is.
- Floating panes are left out of the layout like hidden ones: dividers only show between panes in the layout, and dragging one resizes the nearest of those on each side.

| Attribute  | Description   |
| ---------- | ------------- |
| direction  | `vertical` (default, stacked top to bottom) or `horizontal` (side by side). |

| Slots       | Description |
| ----------- | ----------- |
| default     | One or more `pg-pane` elements. |

| Events     | Description   |
| ---------- | ------------- |
| resize     | Bubbles up from a `pg-pane` whenever its effective size changes. `detail: { size }` |
| floatingchange | Bubbles up from a `pg-pane` popped out or put back. `detail: { floating }` |

| CSS Variables              | Default     | Description |
| -------------------------- | ----------- | ----------- |
| `--pg-focus-color`         | `rgba(79, 143, 249, 0.5)` | Divider hover/active color |
| `--pg-split-panes-label-color` | `#453C4F` | Divider label text color |

> See `pg-pane` for the `label`, `minSize`, `defaultSize`, `size`, `hide`, `popout` and `floating` attributes, and the floating panel's CSS Variables.
