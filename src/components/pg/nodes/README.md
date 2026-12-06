# `<pg-nodes>`

The `pg-nodes` component renders an interactive connected node graph.

```typescript
import '@pictogrammers/components/pgNodes';
```

```html
<pg-nodes part="script"></pg-nodes>
```

## Attributes

| Attributes  | Tested   | Description |
| ----------- | -------- | ----------- |
| `items`     |          | Node list |

> Note: All nodes are sized off a `1rem` grid.

## Events

| Events      | Tested   | Description |
| ----------- | -------- | ----------- |
| change      |          | `{ detail: { type, id, ... } }`, see below |
| input       |          | `{ detail: { type: 'arg', id, key, value } }` |
| statechange |          | `{ detail: { nodeId, state }` |
| debug       |          | A debug step ran. `{ detail: { nodeId, next, state } }`, `next` is the next node id or `null` |
| pause       |          | `play()` stopped, `nodeId` is the next step. `{ detail: { nodeId, reason: 'breakpoint' \| 'pause' } }` |
| end         |          | The debug run is over and debug mode is off. `{ detail: { reason: 'complete' \| 'error' \| 'stopped'[, nodeId] } }` |
| error       |          | A step failed (handler threw, unknown node type, no handler, missing node). The node is outlined red until the next `debug()` / `stop()`. `{ detail: { nodeId, error } }` |

`change` types:

- `transform` &mdash; `{ id, x, y, width, height, gesture, final }` for every node moved or resized. `gesture` is `move`, `resize`, `key` (arrow keys) or `history` (undo / redo).
- `arg` &mdash; `{ id, key, value }` a field value changed.
- `breakpoint` &mdash; `{ id, breakpoint }` the breakpoint circle on a node header was toggled.

### Breakpoints

Click the circle on a node header to toggle a breakpoint (gray off, green on). It is saved on the item as `breakpoint: true`. `play()` stops before running a node with a breakpoint, leaving it as the next debug step; call `play()` again to continue.

## Methods

| Method | Description |
| ------ | ----------- |
| `debug(nodeId = 0)` | Start a debug run at a node (the entry by default). The next step is outlined green. |
| `debugNext()` | Run one step. While an async step is running, calls return that same step. |
| `play()` | Run steps until the run ends, a breakpoint is reached, or `pause()`. |
| `pause()` | Stop `play()` after the step that is running. |
| `stop()` | End the run and leave debug mode. A step still running is ignored when it finishes. |
| `restart()` | Clear `state` and start a new run at the entry. |

A run ends by itself when no steps are left or a step fails. `debug()`, `restart()`, `stop()` and loading `json` start over cleanly; a slow step from an earlier run never affects the new one.

## CSS Variables

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| n/a   |  |  |


### Editors

Nodes are made of input fields controlled by editor components. Each editor has a `static type = 'Text';` definition unique to the script.

```typescript
this.$script.editors.push(PgNodeEditorText);
```

### Nodes

Node types define the argument schema and execution handler for reusable logic blocks.

```typescript
this.$script.nodes.push({
  name: 'setState',
  label: 'Set',
  args: [{
    key: 'key',
    label: 'Key',
    editor: 'Text',
  }, {
    key: 'value',
    label: 'Value',
    editor: 'Text',
  }],
  nodes: [{
    key: 'then',
    label: 'Then',
  }],
  handler: ({ state, nodes, key, value }) => {
    state.set(key, value);
    return nodes;
  },
}, {
  name: 'equals',
  label: 'State Equals',
  width: 8,
  args: [{
    key: 'key',
    label: 'Key',
    editor: 'Text',
  }, {
    key: 'value',
    label: 'Value',
    editor: 'Text',
  }],
  nodes: [{
    key: 't',
    label: 'True',
  }, {
    key: 'f',
    label: 'False',
  }],
  handler: ({ state, t, f, key, value }) => {
    if (state.get(key) === value) {
      return t;
    } else {
      return f;
    }
  },
}, {
  name: 'log',
  label: 'Log',
  width: 12,
  args: [{
    key: 'message',
    label: 'Message',
    editor: 'Text',
  }],
  nodes: [{
    key: 'then',
    label: 'Then',
  }],
  handler: ({ state, nodes, message }) => {
    console.log(message);
    return nodes;
  },
});
```

#### Arg values and editor config

- `value` on an arg is the default for new nodes. Without a `value` (on the item or the arg) the editor keeps its own default.
- Any other keys on an arg are passed to the editor, ex: `options` for `Enum` or `min`, `max`, `step` for `Range`.

```typescript
args: [{
  key: 'level',
  label: 'Level',
  editor: 'Range',
  value: 5,
  min: 0,
  max: 10,
  step: 1,
}, {
  key: 'mode',
  label: 'Mode',
  editor: 'Enum',
  value: 'normal',
  options: [
    { value: 'easy', label: 'Easy' },
    { value: 'normal', label: 'Normal' },
  ],
}]
```

#### Suggestions and validation (`Text` and `TextArray` editors)

- `oninput: (value, index) => string[]` returns suggestions for the typed text. They show under the field without taking focus; `ArrowDown` moves into the list, `ArrowUp` on the first suggestion or typing goes back to the field, `Enter` picks, `Escape` closes.
- `onvalidate: (value, index) => string | null` runs on input, on change, and for the initial value. Return `null` when valid, or a message. The message floats below the field (the node keeps its height) and shows while the field is hovered or focused; the field gets a red outline while invalid.
- `index` is the row in a `TextArray` (each row is suggested and validated on its own, and rows are revalidated when one is added or removed), and `undefined` for `Text`.

```typescript
args: [{
  key: 'key',
  label: 'Key',
  editor: 'Text',
  value: '',
  oninput: (value) => keys.filter((key) => key.includes(value.toLowerCase())),
  onvalidate: (value) => value.trim() === '' ? 'Required' : null,
}, {
  key: 'keys',
  label: 'Keys',
  editor: 'TextArray',
  value: [''],
  oninput: (value, index) => keys.filter((key) => key.includes(value.toLowerCase())),
  onvalidate: (value, index) => value.trim() === '' ? `Row ${index + 1} is required` : null,
}]
```

#### String args

String args can read state with `${state.get('key')}`, ex: `Health is ${state.get('health')}`. Only that form is replaced. Args are data, so nothing else in them is evaluated and backslashes are kept as typed.

### Keyboard

Shortcuts apply while the canvas has focus (clicking it or a node gives it focus). They never act while typing in a field.

| Key | Action |
| --- | ------ |
| `Ctrl` / `⌘` + `Z` | Undo (move, resize, delete, paste, add, connect, disconnect) |
| `Ctrl` / `⌘` + `Shift` + `Z`, `Ctrl` + `Y` | Redo |
| `Ctrl` / `⌘` + `C` / `V` | Copy / paste selected nodes |
| `Delete` | Delete selected nodes |
| Arrow keys | Move selected nodes |
| `Escape` | Clear the selection |

`Shift` or `Ctrl` + click a node header adds or removes it from the selection.

### Items

Items are instances of node types positioned on the canvas grid.

```typescript
// Entry node (id 0 is implicitly type 'entry')
this.$script.items.push({
  id: 0,
  x: 2,
  y: 2,
  args: {
    key: 'description',
    value: 'Script description',
  },
  nodes: {
    then: [1]
  }
});
// Script nodes
this.$script.items.push({
  id: 1,
  x: 12,
  y: 2,
  node: 'equals',
  args: {
    key: 'health',
    value: 5,
  },
  nodes: {
    t: [2],
    f: [3],
  }
});
this.$script.items.push({
  id: 2,
  x: 24,
  y: 2,
  node: 'setState',
  args: {
    key: 'health',
    value: 10,
  },
  nodes: {
    then: []
  }
});
this.$script.items.push({
  id: 3,
  x: 24,
  y: 10,
  node: 'setState',
  args: {
    key: 'health',
    value: 20,
  },
  nodes: {
    then: []
  }
});
```
