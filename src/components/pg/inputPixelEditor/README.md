# `<pg-input-pixel-editor>`

The `pg-input-pixel-editor` component is used to edit images. Tailored for pen or mouse input the editor can be used for various image editing tasks.

```typescript
import '@pictogrammers/components/pg/inputPixelEditor';
import PgInputPixelEditor, {
  InputMode,
  LayerType,
} from '@pictogrammers/components/pg/inputPixelEditor';
```

```html
<pg-input-pixel-editor></pg-input-pixel-editor>
```

## Attributes

| Attributes    | Tested   | Description |
| ------------- | -------- | ----------- |
| `width`       |          | Pixel width. Default `10` |
| `height`      |          | Pixel height. Default `10` |
| `size`        |          | Pixel size, minimum value `4`. Default `10`. Changing it (zoom) only restyles, nothing is repainted. |
| `gridSize`    |          | Grid spacing between cells. Default `1` |
| `transparent` |          | Show checkerboard background. Default `false` |
| `placeholder` |          | Placeholder text (not yet implemented) |

## Events

| Events        | Tested   | Description |
| ------------- | -------- | ----------- |
| `change`      |          | `{ detail: { export } }` — debounced, fires 1 second after the last edit |
| `selectlayer` |          | `{ detail: { color, index } }` — fired in cursor input mode |
| `pickcolor`   |          | `{ detail: { color } }` — eyedropper or Alt+click picked a color index |
| `guideschange` |         | `{ detail: { guides } }` — a guide was added, moved or removed in grid editing |
| `namedlinechange` |      | `{ detail: { name, value, lines } }` — a named line was moved in grid editing |
| `grideditingchange` |    | `{ detail: { editing } }` — Escape ended grid editing (not fired by `setGridEditing()`) |
| `debug`       |          | `{ detail: { x, y, width, height, canvas, context, editBase, previewLayer } }` — the editor's own canvases for debugging previews, copy them rather than moving them |
| `reference`   |          | `{ detail: { id, callback } }` (not yet implemented) |

```typescript
this.$input.addEventListener('reference', (e: any) => {
  const { id, callback } = e.detail;
  // async request
  // callback(file: File)
});
```

## Methods

See usage for each method below.

| Method     | Tested   | Description |
| ---------- | -------- | ----------- |
| `getJson(options)` | -        | Get JSON file. |
| `setJson(json)` | -        | Set JSON file. |
| `getData()` | -           | Get layer data as paths by color. |
| `setData(data)` | -           | Set layer data from paths. |
| `setLayerData(index, data)` | - | Replace one layer's pixels with one entry of `getData()`. Only changed cells repaint. |
| `reset()` | -  | Reset canvas and data. |
| `clear()` | -  | Clear all pixel data (deprecated, will be removed). |
| `applyTemplate(grid)` | -  | Replace all data with a single-layer 2d color-index grid. |
| `getExport()` | -  | 2d array of pixel color indexes. Already calculated. |
| `getExportPath()` | -  | SVG path string(s) for the export grid. |
| `getExportLayerIndexes()` | -  | Indexes of layers included in the export (not `exclude`d and not `hidden`). |
| `getExportCanvas(options)` | -  | Get new prepopulated HTML canvas, ideal for advanced export screens. |
| `await getExportPng(options, meta)` | -  | Get png image with optional metadata. |
| `await getSelectionPng(options, meta)` | -  | Get png of the current selection bounding box. Requires an active selection. |
| `await copyPngToClipboard(blob, data)` | -  | Copy a png blob and JSON data to the clipboard. |
| `undo()` | -           | Undo (partial — history is not yet recorded). |
| `hasUndo()` | -     | Has undo. |
| `hasRedo()` | -     | Has redo. |
| `redo()` | -           | Redo (not yet implemented). |
| `getHistory()` | -  | History list. |
| `clearHistory()` | -  | Clear undo/redo history. |
| `inputModeCursor()` | -  | Input Mode Cursor — click to select layer. |
| `inputModeSelectRectangle()` | -  | Input Mode Select Rectangle. Drags under 3px deselect (`Shift` keeps the selection). |
| `inputModeSelectEllipse()` | -  | Input Mode Select Ellipse. Drags under 3px deselect (`Shift` keeps the selection). |
| `inputModeSelectLasso()` | -  | Input Mode Lasso. Drags under 3px deselect (`Shift` keeps the selection). |
| `inputModeSelectMagicWand()` | -  | Input Mode Magic Wand. |
| `inputModePixel()` | -  | Input Mode Pixel. |
| `inputModePixelSize(size)` | -  | Set pixel brush size (not yet implemented). |
| `inputModeStamp(stamp)` | -  | Input Mode Stamp. Accepts a `[x, y][]` offset array; a hover preview is shown. |
| `inputModeLine()` | -  | Input Mode Line. |
| `inputModeRectangle()` | -  | Input Mode Rectangle. |
| `inputModeRectangleOutline()` | -  | Input Mode Rectangle Outline. |
| `inputModeEllipse()` | -  | Input Mode Ellipse. |
| `inputModeEllipseOutline()` | -  | Input Mode Ellipse Outline. |
| `inputModeFill()` | -  | Input Mode Fill. Click to flood fill (see `fill`). |
| `fill(x, y, color?)` | -  | Flood fill the same-color area connected (4-way) to `x`, `y` on the active layer. Limited to the selection when one exists. Returns the number of pixels changed. |
| `selectLayers(indexes)` | -    | Select one or more layers by index array. |
| `getLayers()` | -    | Get layer index array. |
| `addLayer(option)` | -        | Add layer. `name`, `type` required. Optional `exclude`, `hidden`, `locked`, `opacity`, `data`. |
| `removeLayer(index)` | -      | Remove layer (data and properties) by index. |
| `moveLayer(startIndex, endIndex)` | -      | Reorder a layer. Index `0` is the bottom layer. |
| `getLayer(index)` | -      | Get a layer's `{ name, type, exclude, hidden, locked, opacity }`. |
| `updateLayer(index, options)` | -      | Update `name`, `exclude`, `hidden`, `locked` and/or `opacity`. |
| `flattenLayers(layerIndexes)` | -      | Flatten layers (not yet implemented). |
| `getColor(index)` | -     | Get color by index. |
| `getColors()` | -    | Get all colors. |
| `getColorAt(x, y)` | -    | Get the export color index at a coordinate. |
| `getLayerAt(x, y)` | -    | Get the top-most layer index with a color at a coordinate, or `null`. |
| `getLayerColorIndexes(layerIndex?)` | -  | Get unique color indexes on selected (or given) layer. |
| `getLayerPaths()` | -  | Get SVG path strings per color per layer. |
| `selectColor(index)` | -    | Set the active draw color. |
| `setColor(index, r, g, b, a)` | -  | Update a color by index. |
| `addColor(r, g, b, a)` | -    | Append a color. |
| `removeColor(index)` | -    | Remove a color by index. |
| `moveColor(startIndex, endIndex)` | -    | Move a color (not yet implemented). |
| `mergeColor(fromIndex, toIndex)` | -    | Merge one color into another (not yet implemented). |
| `rotateClockwise()` | -    | Rotate the selection (or the whole active layer without one) 90° clockwise around its center. Returns `false` when the layer is locked or hidden. |
| `rotateCounterclockwise()` | -    | Rotate the selection (or active layer) 90° counter-clockwise. |
| `move(x, y)` | -  | Translate the whole active layer by x/y pixels. Pixels moved off the canvas are lost. |
| `flipHorizontal()` | -  | Flip the selection (or active layer) left to right. Returns `false` when the layer is locked or hidden. |
| `flipVertical()` | -  | Flip the selection (or active layer) top to bottom. |
| `setSymmetry(mode)` | -  | Mirror drawing tools across the canvas center: `none`, `horizontal` (left/right), `vertical` (top/bottom) or `both`. A guide line shows the axis. |
| `getSymmetry()` | -  | Current symmetry mode. |
| `setGuides(guides)` / `getGuides()` | -  | Guides relative to an edge, `{ edge: 'top' \| 'right' \| 'bottom' \| 'left', offset }[]`. See [Grid](#grid). |
| `addGuide(edge, offset)` | -  | Add a guide. Returns its index, or `-1` when invalid. |
| `removeGuide(index)` | -  | Remove a guide. |
| `setNamedLines(lines)` / `getNamedLines()` | -  | Labeled horizontal lines, `{ name, label?, value, color? }[]`. |
| `setGridVisible(visible)` / `getGridVisible()` | -  | Show guides and named lines (default `true`). Grid editing always shows them. |
| `setGridEditing(editing)` / `getGridEditing()` | -  | Add, move and remove guides and move named lines. Drawing is off meanwhile. |
| `setNamedLineSide(side)` | -  | Named line handles on `left`, `right` or `auto` (default: left unless cut off there). |
| `inputModeEyedropper()` | -  | Input Mode Eyedropper. Click to use the color shown at that pixel (see `pickcolor`). Alt+click does the same with any drawing tool. |
| `invert()` | -  | Invert active layer (2-color only). |
| `outline(include?)` | -  | Draw outline around active layer with selected color. |
| `glow(include?)` | -  | Draw glow (outer outline) with selected color. |
| `applyGuides()` | -  | Show guide lines under the pixels. |
| `clearGuides()` | -  | Remove the guide lines. |
| `drawGrid(grid, layer?)` | -  | Draw a full 2d color-index grid onto a layer. |
| `drawPixel(x, y, color, layer?)` | -  | Draw a single pixel. |
| `hasSelection()` | -  | Returns true when pixels are selected. |
| `getSelection()` | -  | Get selection pixels (not yet implemented). |
| `clearSelection()` | -  | Deselect all pixels. |
| `moveSelection(x, y)` | -    | Translate the selection and its pixels by x/y on the active layer. Empty selected pixels don't erase what they move over. Dragging from inside a selection with a select tool does the same. |

### `getJson(options)` Method

The `getJson` method allows getting the JSON representation of the current editor. Optionally this can snapshot the entire undo history. To get only data by layer call `getData()`.

```typescript
@Part() $editor: PgInputPixelEditor;

async handleSave() {
  const json = await this.$editor.getJson({
    // Include history
    history: true,
  });
  // use json
}
```

### `setJson(json)` Method

The `setJson` method loads a previously saved JSON file into the editor.

```typescript
@Part() $editor: PgInputPixelEditor;

async handleOpen(json) {
  await this.$editor.setJson(json);
}
```

## Events

### `change`

Debounced — fires 1 second after the last edit. The detail contains the cached export grid.

```typescript
this.$input.addEventListener('change', (e: any) => {
  const { export: grid } = e.detail;
});
```

### `pickcolor`

Fired when the eyedropper (or Alt+click) picks a color. The editor already draws with it; update any palette UI.

```typescript
this.$input.addEventListener('pickcolor', (e: any) => {
  const { color } = e.detail; // color index
});
```

### `selectLayer`

Using `InputMode.Cursor` individual pixels can be clicked on to select the layer. Note, selecting a layer does not automatically select it. The event must be handled.

```typescript
this.$input.addEventListener('selectlayer', (e: any) => {
  const { color, index } = e.detail;
  this.$input.selectLayers([index]);
})
```

## Layers

Index `0` is the bottom layer; the topmost visible layer with a color wins at each pixel.

- `hidden` layers are not drawn and are left out of the export.
- `exclude` layers are drawn but left out of the export.
- `locked` and `hidden` layers can't be drawn on. Selection tools still work.
- `opacity` is stored but not rendered yet.

```typescript
this.$input.addLayer({ name: 'Outline', type: 'pixel' });
this.$input.selectLayers([1]);
this.$input.updateLayer(1, { hidden: true });
this.$input.moveLayer(1, 0);
this.$input.removeLayer(0);
```

## Keyboard Shortcuts

The wrapper is focusable (`tabindex="0"`); shortcuts apply while the editor has focus.

| Keys | Description |
| ---- | ----------- |
| `Escape` | Clear the current selection. |
| `Delete` | Delete the pixels in the current selection. |
| `Arrow Keys` | Move the current selection by 1 pixel. |
| `Shift + Arrow Keys` | Move the current selection by 10 pixels. |
| `Ctrl + C` | Copy the selection (or the full export when nothing is selected) to the clipboard as a PNG. |
| `Ctrl + V` | Paste clipboard PNG / easel JSON (work in progress — currently logs metadata only). |
| `Ctrl + Z` | Undo. |
| `Ctrl + Shift + Z` / `Ctrl + Y` | Redo. |

Grid editing has its own keys, see [Grid Editing](#grid-editing).

## JSON Format

- `width` - Image width.
- `height` - Image width.
- `transparent` - Override the transparent color. This has no impact on the exported background.

A complete JSON storage for a 10x10 image.

```json
{
  "width": 10,
  "height": 10,
  "gridSize": 10,
  "transparent": null,
  "colors": [
    [0, 0, 0, 0],
    [0, 0, 0, 1],
    [255, 255, 255, 1]
  ],
  "layers": [
    {
      "name": "Layer 1",
      "exclude": false,
      "locked": false,
      "hidden": false,
      "type": "pixel",
      "opacity": 1
    }
  ],
  "data": [
    [
      [{ "color": 1, "path": "M...Z" }],
      [{ "color": 2, "path": "M...Z" }]
    ]
  ],
  "grid": {
    "vertical": [],
    "horizontal": []
  },
  "exports": [],
  "history": []
}
```

## Layer Type

There are currently 6 differnet layer types.

- `pixel` - Raster artboard of pixels.
  - `color: 0` - colorIndex
  - `path: ''` - pixels
- `reference`
  - `id: 'uuid'` - uuid of frame
  - `position: [x, y]`
- `pattern` - Repeat an existing frame
  - `id: 'uuid'` - uuid of frame
  - `position: [x, y]` - required
  - `size: [x, y]` - optional, size to clip at
  - `offset [x, y]` - optional, offset pattern
- `linear` - Linear gradient.
  - `start: [x, y]`
  - `end: [x, y]`
  - `path: ''` - optional, mask
  - `stops: [[stop, colorIndex], [stop, colorIndex]]`
  - `dither: 'bayer4' | 'bayer8', 'bayer16'`
- `radial` - Radial gradients.
  - `start: [x, y]`
  - `end: [x, y]`
  - `transform: [1, 0, 0, 0.5, 0, 0]` to create ellipses
  - `stops: [[stop, colorIndex], [stop, colorIndex]]`
  - `dither: 'bayer4' | 'bayer8' | 'bayer16'`
- `text` - Text, maybe???
  - `id: 'uuid'` - file uuid
  - `value: ''` - string

### Layer `pixel` Type

The most common layer type.

```json
{
  "data": [
    [
      { "color": 1, "path": "M...Z" },
      { "color": 2, "path": "M...Z" }
    ]
  ]
}
```

### Layer `reference` Type

Using an existing canvas in a design can be done with a reference layer.

```json
{
  "data": [
    [{ "id": "uuid", "position": [0, 0] }]
  ]
}
```

### Layer `pattern` Type

Using an existing canvas, but in a repeating pattern.

```json
{
  "data": [
    [{ "id": "uuid", "position": [0, 0], "size": [100, 100] }],
    [{ "id": "uuid", "position": [0, 0], "offset": [0, -2] }]
  ]
}
```

### Layer `linear` / `radial` Type

Linear and radial gradient between 2 points. Both allow a mask to be applied.

```json
{
  "data": [
    [{ "id": "uuid", "start": [0, 0], "end": [100, 100] }],
    [{ "id": "uuid", "start": [0, 0], "end": [100, 0], "stops": [] }]
  ]
}
```

### Layer `text` Type

Pull down a known font and use it as a reference.

```json
{
  "data": [
    [{ "id": "uuid", "value": "Hello World!", "position": [0, 0] }],
    [{ "id": "uuid", "value": "Hello World!", "position": [0, 0], "wrap": 100 }]
  ]
}
```

If a `id` is not found in the current file it will call the `reference` event. This event will need to return the found file to the `callback`. This could slow down initial project load.

```typescript
this.$input.addEventListener('reference', (e: any) => {
  const { id, callback } = e.detail;
  if (id === 'uuid') {
    callback(file);
  }
});
```

## Grid

Two kinds of lines can be drawn over the canvas. Both sit on the gaps between pixels and are positioned in grid lines: `0` is the top (or left) edge, `height` (or `width`) the bottom (or right) edge, and `n` the line between row (or column) `n - 1` and `n`.

The editor only shows and edits them. Store them yourself and listen for the change events below; the `set*` methods never dispatch events.

### Guides

Guides are kept a fixed distance from one edge, so they follow that edge when the canvas is resized. `top` and `bottom` guides are horizontal, `left` and `right` guides vertical. Guides pushed past the canvas by a resize are kept but not shown.

```typescript
this.$input.setGuides([
  { edge: 'top', offset: 2 },     // 2 lines down from the top
  { edge: 'right', offset: 1 },   // 1 line in from the right
]);
this.$input.addEventListener('guideschange', (e: any) => {
  const { guides } = e.detail; // full list, copied
});
```

### Named Lines

Named lines are labeled horizontal lines, `value` lines from the top, ex: the shared lines of a font. They default to `--pg-input-pixel-editor-line-color` (pink) and can set their own `color`.

```typescript
this.$input.setNamedLines([
  { name: 'capHeight', label: 'Cap Height', value: 3 },
  { name: 'baseline', label: 'Baseline', value: 10 },
]);
this.$input.addEventListener('namedlinechange', (e: any) => {
  const { name, value, lines } = e.detail;
  // ex: apply the new value to every other editor sharing the line
});
```

### Grid Editing

`setGridEditing(true)` turns drawing off (including the hover preview, so moving over the canvas doesn't redraw it) and shows:

- A ruler along each edge. Drag from one into the canvas to add a guide relative to that edge, or click it to add one a line in.
- Guides that can be dragged. Dropping one on (or past) an edge removes it. Each shows its offset from its edge, in the guide color: right of the canvas for horizontal guides, below it for vertical ones. The label drags the guide too.
- A triangle handle with the label and value at the end of each named line. Drag it to move the line, from `0` to `height`. Handles of lines too close to fit one above the other sit side by side. Handles sit on the left unless the nearest scroll container (or page) would cut them off there; see `setNamedLineSide()`.

Click a guide or handle to select it, then use the keys below. Clicking the canvas deselects it.

| Keys | Description |
| ---- | ----------- |
| `Arrow Keys` | Move the selected guide or named line by 1. Keys stop a guide one line inside the edge. |
| `Shift + Arrow Keys` | Move by 10. |
| `Delete` / `Backspace` | Remove the selected guide. Named lines can't be removed here. |
| `Escape` | Cancel a drag in progress, otherwise end grid editing (dispatches `grideditingchange`). Works without focus; ignored in text fields, open popovers and modals. |

| CSS Variable | Default | Description |
| ------------ | ------- | ----------- |
| `--pg-input-pixel-editor-line-color` | `rgb(232 62 140)` | Named lines. |
| `--pg-input-pixel-editor-guide-color` | `rgb(0 150 220)` | Guides. |

### Repeating Grids

> Not yet implemented.

A repeating grid is useful for tilesets and can be represented as.
- `offset` can be optional or null when `step` is defined.
- `limit` can be optional or null. Null repeats for as many times as it can fit.
- Similar to regular grids an error will throw if the first line is outside the `width` or `height`.

To create a repeating 20 pixel grid without an offset.

```json
{ "step": 20, "color": 0 },
```

To create a repeating 10 pixel grid with an offset `5` and limit `10`. The use case of this would be comps where a tileset does not evently sit in a viewport and needs to be centered.

```json
{ "offset": 5, "step": 10, "limit": 10, "color": 0 },
```

## Export

Exports by default include the entire canvas, but can be resized to a specific pixel size or grid. The `x`, `y`, `width`, and `height` are optional.

Use `getExport()` to get the cached 2d color-index grid. Use `getExportCanvas(options)` with `x`, `y`, `width`, `height` to crop to a region — ideal for export previews.

```json
{
  "exports": [{
    "id": "uuid",
    "unit": "pixel",
    "path": ["file.png"],
    "x": 0,
    "y": 0,
    "width": null,
    "height": null,
  }, {
    "id": "uuid",
    "unit": "grid",
    "path": ["folder", "bottomRight.png"],
    "x": 2,
    "y": 2,
    "width": 1,
    "height": 1,
  }]
}
```

## History

The history list contains every change made to the canvas. All feature insert an entry into history. Pens and pattern tools will group as to cut down history entries.

Note: Calling the `draw*()` commands programmatically will group into a single history item.

- Undo a change
- Redo an undo
- Timeline - Commonly used to generate progression clips. `getHistoryGif({ delay: 0.05 })` for instance generates a gif with 0.05 second delay between each change.

### History Format

For plugins or tools generating timelines the `getHistory()` returns an array with all entries. Note the `getHistoryPng(index)` is very CPU intensive and will recreate every change up to the index.

```json
[       // history
  [     // history item
    {}, // group
    {}
  ]
]
```
