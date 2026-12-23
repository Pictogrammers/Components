# `<pg-pane>`

The `pg-pane` component is a scrollable panel used within a `pg-split-panes` parent. Its content scrolls independently when it overflows.

```typescript
import '@pictogrammers/components/pg/pane';
import PgPane from '@pictogrammers/components/pg/pane';
```

> See `pg-split-panes` for examples.

| Attribute    | Description   |
| ------------ | ------------- |
| label        | Optional label shown on the divider rendered before this pane, or with `popout` in its header instead. |
| minSize      | Minimum size in `rem` the pane can be resized to. |
| defaultSize  | Initial size in `rem`. Leave unset (`0`) for the pane to share remaining space. |
| size         | Current size in `rem`. Set to resize the pane; updated automatically while dragging. |
| hide         | Hide the pane. `pg-split-panes` hides its divider too and gives the space to the other panes. Use this rather than `hidden`, which the pane's `display` overrides. |
| popout       | Show a header with the `label` and a button at its top right that pops the pane out of its `pg-split-panes` into a floating panel. |
| floating     | Whether the pane is popped out. Set by the header's button; set it to pop the pane out or back in. The header always shows while floating, its button closing the panel. |

| Events     | Description   |
| ---------- | ------------- |
| resize     | Fired whenever the pane's effective size changes. `detail: { size }` |
| hidechange | Fired when `hide` changes. `detail: { hide }` |
| labelchange | Fired when `label` or `popout` changes, so `pg-split-panes` relabels the divider. Bubbles. `detail: { label, popout }` |
| floatingchange | Fired when `floating` changes, ex: by the header's button. Bubbles. `detail: { floating }` |
| floatdragstart, floatdrag, floatdragend | Fired while the header of a floating pane is dragged; `pg-split-panes` moves the pane. `floatdrag` has `detail: { dx, dy }`, the distance in px from where the drag started. |

| CSS Variables                      | Default     | Description |
| ---------------------------------- | ----------- | ----------- |
| `--pg-pane-header-background`      | `#f1f1f1`   | Header background |
| `--pg-pane-header-color`           | `#453C4F`   | Header text and icon color |
| `--pg-pane-header-border-color`    | `#ddd`      | Line under the header |
| `--pg-pane-floating-background`    | `#fff`      | Floating panel background |
| `--pg-pane-floating-border-color`  | `#453C4F`   | Floating panel border |
| `--pg-pane-floating-z-index`       | `1000`      | Floating panel stacking, where the popover API (top layer) isn't supported |

> See `pg-split-panes` for its other CSS Variables, and popping panes out.
