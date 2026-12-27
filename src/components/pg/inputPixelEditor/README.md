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
| `selectlayer` |          | `{ detail: { color, index } }` — fired on a press in cursor input mode: `index` is the topmost visible layer with a pixel there (see `getLayerAt()`), `null` for none. On a vector layer that isn't edited, call `editVector(index)` from the handler and the same press drags the shape, on a reference layer `editReference(index)`. In reference input mode, fired for the topmost visible reference box under the press |
| `pickcolor`   |          | `{ detail: { color } }` — eyedropper or Alt+click picked a color index |
| `guideschange` |         | `{ detail: { guides } }` — a guide was added, moved, removed or (un)marked as a slice in grid editing |
| `namedlinechange` |      | `{ detail: { name, value, lines } }` — a named line was moved in grid editing. `value` is its grid line, even with `from`. |
| `grideditingchange` |    | `{ detail: { editing } }` — Escape ended grid editing (not fired by `setGridEditing()`) |
| `gradientstart` |        | `{ detail: { x, y, selection } }` — cancelable. The gradient tool was pressed where no gradient layer is edited. Add a gradient layer, call `editGradient()` and `preventDefault()`; otherwise the editor adds its own on top. See [Gradient Layers](#gradient-layers) |
| `gradientchange` |       | `{ detail: { index, gradient } }` — a gradient's points or area changed on the canvas (not fired by `setLayerGradient()`) |
| `gradientedit` |         | `{ detail: { index: null } }` — Escape stopped editing a gradient (not fired by `editGradient()`) |
| `patternstart` |         | `{ detail: { x, y, selection } }` — cancelable. The pattern tool was pressed where no pattern layer is edited. Add a pattern layer, call `editPattern()` and `preventDefault()`; otherwise the editor adds its own (with an empty tile) on top. See [Pattern Layers](#pattern-layers) |
| `patternchange` |        | `{ detail: { index, pattern } }` — a pattern's origin or area changed on the canvas (not fired by `setLayerPattern()`) |
| `patternedit` |          | `{ detail: { index: null } }` — Escape stopped editing a pattern (not fired by `editPattern()`) |
| `vectoradd` |            | `{ detail: { vector, name, tool } }` — cancelable. A vector tool finished a shape (`name` is `Path`, `Line`, `Rectangle`, `Ellipse`, `Polygon`, `Star` or `Gear`). Add a vector layer with `vector`, call `editVector()` and `preventDefault()`; otherwise the editor adds its own on top. See [Vector Layers](#vector-layers) |
| `vectorchange` |         | `{ detail: { index, vector } }` — a vector's shape changed on the canvas (not fired by `setLayerVector()`) |
| `vectoredit` |           | `{ detail: { index: null } }` — Escape stopped editing a vector layer (not fired by `editVector()`) |
| `vectordelete` |         | `{ detail: { index } }` — Delete pressed on the edited vector layer with no anchor picked (or fewer than two would be left): remove the layer |
| `inputmodechange` |      | `{ detail: { mode: 'vectorPen' \| 'cursor' } }` — the editor took a tool itself: a click (no drag) with the cursor on an open path's first or last anchor draws on from it with the pen (`vectorPen`); Enter or Escape before adding an anchor goes back to the cursor with that end picked (`cursor`). Pick the host's tool too; calling `inputModeVectorPen()` keeps the path being drawn |
| `referencechange` |      | `{ detail: { index, reference } }` — a reference was moved or resized on the canvas or with the arrow keys (not fired by `setLayerReference()`) |
| `referenceedit` |        | `{ detail: { index: null } }` — Escape, or a press on no reference in reference input mode, stopped editing a reference (not fired by `editReference()`) |
| `referencedelete` |      | `{ detail: { index } }` — Delete pressed on the edited reference: remove the layer |
| `debug`       |          | `{ detail: { x, y, width, height, canvas, context, editBase, previewLayer } }` — the editor's own canvases for debugging previews, copy them rather than moving them |
| `reference`   |          | `{ detail: { id, callback } }` — for `text` layers (not yet implemented). Reference layers get their tile from the host instead, see [Reference Layers](#reference-layers) |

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
| `addLayer(option)` | -        | Add layer. `name`, `type` (`pixel`, `gradient`, `pattern`, `vector` or `reference`) required. Optional `exclude`, `hidden`, `locked`, `opacity`, `clip`, `data`, for gradient layers `gradient`, for pattern layers `pattern`, for vector layers `vector` and for reference layers `reference`. |
| `removeLayer(index)` | -      | Remove layer (data and properties) by index. |
| `moveLayer(startIndex, endIndex)` | -      | Reorder a layer. Index `0` is the bottom layer. |
| `getLayer(index)` | -      | Get a layer's `{ name, type, exclude, hidden, locked, opacity, clip }`, `gradient` for gradient layers and `pattern` for pattern layers. |
| `inputModeGradient()` | -  | Input Mode Gradient. See [Gradient Layers](#gradient-layers). |
| `editGradient(index)` | -  | Edit a gradient layer on the canvas: its start and end points and area. Makes it the active layer. `null` stops editing (a pattern too). Picking another input mode stops editing too. |
| `getGradientEditing()` | -  | Index of the gradient layer being edited, or `null`. |
| `getLayerGradient(index)` | -  | A gradient layer's `{ shape, start, end, stops, dither, area }`, `null` for other layers. |
| `setLayerGradient(index, gradient)` | -  | Change some or all of a gradient layer's settings and redraw its pixels. |
| `inputModePattern()` | -  | Input Mode Pattern. See [Pattern Layers](#pattern-layers). |
| `editPattern(index)` | -  | Edit a pattern layer on the canvas: its origin and area. Makes it the active layer. `null` stops editing (a gradient too). Picking another input mode stops editing too. |
| `getPatternEditing()` | -  | Index of the pattern layer being edited, or `null`. |
| `getLayerPattern(index)` | -  | A pattern layer's `{ tile, offset, source, area }`, `null` for other layers. |
| `setLayerPattern(index, pattern)` | -  | Change some or all of a pattern layer's settings and redraw its pixels. `offset: null` makes the origin follow the area again. |
| `setFillBrush(size)` / `getFillBrush()` | -  | Size of the brush painting a gradient's or pattern's area, `1` (a single cell) to `64`. |
| `setFillBrushShape(shape)` / `getFillBrushShape()` | -  | Shape of that brush: `'square'` (default) or `'circle'`. |
| `inputModeVectorPen()` / `inputModeVectorLine()` / `inputModeVectorRectangle()` / `inputModeVectorEllipse()` / `inputModeVectorPolygon()` / `inputModeVectorStar()` / `inputModeVectorGear()` | -  | Vector tools. See [Vector Layers](#vector-layers). |
| `editVector(index)` | -  | Edit a vector layer on the canvas: its anchors, handles or corners, and moving it. Makes it the active layer. `null` stops editing. Input modes other than cursor and the vector tools stop editing too. |
| `getVectorEditing()` | -  | Index of the vector layer being edited, or `null`. |
| `getVectorNode()` | -  | Anchor last picked in the edited path, or `null`. |
| `getVectorNodes()` | -  | Anchors picked in the edited path, the last picked last. |
| `setVectorNodes(indexes)` | -  | Pick anchors of the edited path, ex: all of them. |
| `setVectorRadius(radius)` / `getVectorRadius()` | -  | Corner radius, in whole pixels, of the rectangles, polygons, stars and gears the shape tools draw; `0` (default) for sharp corners. |
| `setVectorOptions(options)` / `getVectorOptions()` | -  | What the shape tools draw with: `{ radius, sides, points, inner, teeth, depth, hole }`, see [Vector Layers](#vector-layers). Settings left out are kept. |
| `getLayerVector(index)` | -  | A vector layer's `{ shape, stroke, fill, weight, align, join?, cap?, dash?, fillPattern?, fill2? }`, `null` for other layers. |
| `setVectorGuides(guides)` / `getVectorGuides()` | -  | Lines vector drags snap to, `{ x: number[], y: number[] }` in pixels (whole on pixel centers, halves on grid lines), see [Snapping](#snapping). `null` (default) for none. |
| `setLayerVector(index, vector)` | -  | Change some or all of a vector layer's settings and redraw its pixels. Points are snapped. |
| `finishVectorPath()` | -  | Finish the path the pen is drawing, as Enter does. |
| `rasterizeLayer(index)` | -  | Make a gradient, pattern, vector or reference layer a pixel layer, keeping its pixels. |
| `inputModeReference()` | -  | Reference input mode: press a reference's box to edit and drag it, empty space to stop editing. See [Reference Layers](#reference-layers). |
| `editReference(index)` | -  | Edit a reference layer on the canvas: drag its box, sides and corners, arrow keys nudge it. Makes it the active layer. `null` stops editing. Input modes other than cursor and reference stop editing too. |
| `getReferenceEditing()` | -  | Index of the reference layer being edited, or `null`. |
| `getLayerReference(index)` | -  | A reference layer's `{ source, tile, slices, x, y, width, height }`, `null` for other layers. |
| `setLayerReference(index, reference)` | -  | Change some or all of a reference layer's settings and redraw its pixels. The size is fitted to the tile and its slices. |
| `getCellAt(clientX, clientY)` | -  | `[x, y]` cell under a point of the page, not clamped to the canvas, ex: where something was dropped. |
| `updateLayer(index, options)` | -      | Update `name`, `exclude`, `hidden`, `locked`, `opacity` and/or `clip`. |
| `flattenLayers(layerIndexes)` | -      | Flatten layers (not yet implemented). |
| `getColor(index)` | -     | Get color by index. |
| `getColors()` | -    | Get all colors. |
| `getColorAt(x, y)` | -    | Get the export color index at a coordinate, `0` off the canvas. |
| `getLayerAt(x, y)` | -    | Index of the topmost visible layer with a color at a coordinate, or `null` (hidden layers are skipped). In cursor input mode a press reports it as `selectlayer`. |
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
| `setPixelPerfect(on)` / `getPixelPerfect()` | -  | Pixel perfect pencil and eraser strokes: the corner of each L a freehand line makes is left out, so the line stays one pixel wide. Off by default. |
| `cancelStroke()` | -  | Stop the stroke being drawn and put back every pixel it changed, ex: when a second finger turns a touch into a pinch. |
| `pointerDown(event)` | -  | Handle a press the host got outside the canvas (ex: on the space around it) as if it was on the canvas, its x, y past the edge. Returns `true` when taken, `false` to leave it to the host (ex: to deselect). See [Presses Outside the Canvas](#presses-outside-the-canvas). |
| `isStroking()` | -  | Whether a freehand stroke (pencil, eraser, stamp) is being drawn. |
| `endStroke()` | -  | End the freehand stroke being drawn, keeping what it painted, as if released, ex: the pointer went on to draw in another editor. |
| `isDrawingPath()` | -  | Whether the pen is drawing a path: its next anchor can go past the edge, so pass presses from outside to this editor first. |
| `isDrawingShape()` | -  | Whether a line, rectangle or ellipse of pixels is being dragged out: another editor next to this one can draw its part of it (`pointerDown()` with the press that started it). |
| `takesPointerDown(event)` | -  | Whether `pointerDown()` would take a press at `event`'s position, its buttons left out. Changes nothing. |
| `pointerHover(event)` | -  | The pointer over the space around the canvas, not pressed; `null` once it is gone. The stamp shows its part that would land on the canvas. Returns `takesPointerDown(event)`, ex: for the host's cursor. |
| `setOnionSkins(skins)` | -  | Faint images drawn under the pixels, ex: the frames before and after this one in an animation. Each `{ grid, tint?, opacity? }`: color indexes at the editor's size, an optional `[r, g, b]` mixed into each color, and an opacity (default `0.3`). Pass `[]` to remove them. |
| `setGuides(guides)` / `getGuides()` | -  | Guides relative to an edge, `{ edge: 'top' \| 'right' \| 'bottom' \| 'left', offset, slice? }[]`. See [Grid](#grid). |
| `addGuide(edge, offset)` | -  | Add a guide. Returns its index, or `-1` when invalid. |
| `removeGuide(index)` | -  | Remove a guide. |
| `setNamedLines(lines)` / `getNamedLines()` | -  | Labeled lines, `{ name, label?, value, vertical?, min?, max?, from?, color? }[]`: horizontal, or vertical with `vertical: true`. |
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

## Pen Input

- **Eraser end:** drawing with a pen's eraser erases, with any drawing tool.
- **Side (barrel) button:** pressing the tip down with it held picks the color under the tip, as the eyedropper does, and dispatches `pickcolor`.
- **Hover:** a hovering pen or mouse outlines the cell the pencil, eraser, shape and fill tools would start on, mirrors included.
- **Fast strokes** draw every cell between pointer positions, so they leave no gaps.

## Layers

Index `0` is the bottom layer; the topmost visible layer with a color wins at each pixel.

- `hidden` layers are not drawn and are left out of the export.
- `exclude` layers are drawn but left out of the export.
- `locked` and `hidden` layers can't be drawn on. Selection tools still work.
- `opacity` is stored but not rendered yet.
- `clip` layers are a clipping mask: drawn only where the nearest layer
  below that isn't `clip` is shown and has a pixel. Several in a row
  clip to the same one. The export, `getColorAt()` and `getLayerAt()`
  follow it; a clipped layer's base must be exported for it to export.

```typescript
this.$input.addLayer({ name: 'Outline', type: 'pixel' });
this.$input.selectLayers([1]);
this.$input.updateLayer(1, { hidden: true });
this.$input.moveLayer(1, 0);
this.$input.removeLayer(0);
```

## Gradient Layers

A gradient layer is drawn from its settings, never painted on: dithered
palette colors between two points, filling only its `area`. Its pixels are
in `getData()` and the export like any layer's. Drawing tools can't draw on
it; the selection tools still select from it.

```typescript
this.$input.addLayer({
  name: 'Sky',
  type: 'gradient',
  gradient: {
    shape: 'linear', // or 'radial'
    start: [0, 4], // grid line crossings, 0 to width; radial: the center
    end: [16, 4], // radial: reaches here
    stops: [{ offset: 0, color: 2 }, { offset: 1, color: 0 }], // color 0 is transparent
    dither: 'bayer4', // 'bayer2', 'bayer4', 'bayer8' or 'none' (bands)
    area: 'M0,0H16V8H0Z', // cells filled, an SVG path like getData()'s
  },
});
this.$input.setLayerGradient(1, { shape: 'radial' });
```

Points left out follow the area (left to right through it, or out from its
center) until one is moved.

With `inputModeGradient()`:

- Pressing where no gradient is edited dispatches `gradientstart`, then the
  press paints the new gradient's area with the brush. With a
  selection, the selection is the area instead and the press drags its start
  to end line.
- While a gradient is edited (`editGradient(index)`): drag paints more area,
  Ctrl (or a pen's eraser) removes area, Shift+drag draws a new start to end
  line. Drag the start and end points, or focus one and use the arrow keys
  (Shift for 10 cells). Points sit on grid line crossings, from `0` to the
  width and height. Holding Shift while a line or point is dragged locks it
  to horizontal, 2:1, 45°, 1:2 or vertical, the angles pixel art draws
  cleanly. While a point or line is dragged the gradient shows
  as preview dots in its colors. Escape puts back a drag, or stops editing.
- `removeColor()` and `moveColor()` keep stops on their colors; a removed
  color's stop becomes transparent.

## Pattern Layers

A pattern layer repeats a tile of color indexes over its `area`, from an
origin. Like a gradient layer it is drawn from its settings, never painted
on. The editor doesn't know where the tile came from: the host passes it
in, ex: the pixels of another frame, and passes it again when they change.
`source` is kept for the host to say where.

```typescript
this.$input.addLayer({
  name: 'Bricks',
  type: 'pattern',
  pattern: {
    tile: [[1, 1, 0], [0, 2, 2]], // color indexes, 0 is transparent
    offset: [0, 0], // grid line crossing a tile's top left corner sits on
    source: 'frame-uuid', // kept for the host
    area: 'M0,0H16V8H0Z', // cells filled, an SVG path like getData()'s
  },
});
this.$input.setLayerPattern(1, { tile: [[3, 0], [0, 3]] });
```

An offset left out follows the area (its top left corner) until it is
moved; `setLayerPattern(index, { offset: null })` makes it follow again.

With `inputModePattern()`:

- Pressing where no pattern is edited dispatches `patternstart`, then the
  press paints the new pattern's area with the brush (see
  `setFillBrush()` and `setFillBrushShape()`). With a selection, the selection is the area instead.
- While a pattern is edited (`editPattern(index)`): drag paints more area,
  Ctrl (or a pen's eraser) removes area, Shift+click or drag moves the
  origin there. Drag the origin, or focus it and use the arrow keys (Shift
  for 10 cells). A dashed outline shows the tile at the origin. While the
  origin is dragged the pattern shows as preview dots in its colors. Escape
  puts back a drag, or stops editing.
- `removeColor()` and `moveColor()` keep tile cells on their colors; a
  removed color's cells become transparent.

## Vector Layers

A vector layer holds one shape and draws its pixels from it, never painted
on. Points are in pixels with whole numbers on pixel centers: anchors (and
a rectangle's or ellipse's corners) sit on a pixel, curve handles on a
quarter pixel. Outlines are one pixel wide: straight segments are drawn
like the line tool (the same from either end), curves through their
nearest pixels with the corners of Ls left out (pixel perfect), choosing
the pixel farther from the true curve so the result doesn't depend on
which way the path runs. Rectangles and ellipses match the shape tools.
A fill covers the outline and every pixel it encloses; only closed shapes
fill. See `utils/vector.ts`.

`weight` widens the stroke (1 to 64 pixels): it covers the pixels whose
centers lie within half the weight of the true outline. `join` turns its
corners: `'miter'` (default, pointed, rounded past 4 half widths),
`'round'` or `'bevel'`; `cap` ends open paths: `'butt'` (default, cut
square half a pixel past the end anchor), `'round'` or `'square'` (half
the weight past it). Both are left out of the vector when the default. Closed
shapes take `align`: `'center'` (default), `'inner'` or `'outer'`, where
the one pixel outline becomes the stroke's outer or inner edge. A centered
stroke of even weight can't sit evenly on pixel centers, so its outline
is drawn half a pixel right and down, on the grid lines (`vectorNudge()`),
ex: a 2 pixel line covers its own row and the one below; the editor draws
and drags its points there too.

```typescript
this.$input.addLayer({
  name: 'Path',
  type: 'vector',
  vector: {
    shape: {
      type: 'path',
      closed: true,
      nodes: [
        { point: [2, 2] },
        { point: [9, 2], in: [7, 0.5], out: [11, 3.5], smooth: true },
        { point: [5, 9] },
      ],
    },
    stroke: 1, // outline color index, 0 for none
    fill: 2, // inside color index, 0 for none
    weight: 1, // stroke width in pixels, optional
    align: 'center', // closed shapes: 'center', 'inner' or 'outer', optional
    join: 'round', // 'miter', 'round' or 'bevel', optional
    cap: 'round', // open paths: 'butt', 'round' or 'square', optional
  },
});
this.$input.setLayerVector(1, { fill: 3, weight: 2, align: 'inner' });
```

`dash`, `[on, off]` in stroke widths (up to 64 each), draws the stroke in
dashes: the shape's one pixel outline is counted along its true outline
from its first anchor, `on × weight` pixels kept then `off × weight`
left out, over and over; a wider stroke's pixels go with the outline
pixel nearest along it, so each dash is cut square across. The fill shows
in the gaps. `[1, 1]` is dotted. Left out (or `off` 0): solid. See
`dashCells()`.

`fillPattern` (`'checker'`, `'dots'`, `'grid'`, `'rows'`, `'columns'`
or `'diagonal'`) fills with `fill` where `fillPatternAt(pattern, x, y)`
is true and `fill2` elsewhere (0 leaves those pixels empty), lined up on
the frame. `fill2` is kept only with a pattern.

Shapes are `{ type: 'rectangle' | 'ellipse', from, to }` (corner pixels,
included) or `{ type: 'path', nodes, closed }`; a line is a path of two.
A path's node may have a `radius` (whole pixels), rounding that
corner as a rectangle's: an arc touching both sides (one cubic curve).
Only a corner rounds: a node without handles whose neighbors have none
toward it, not an open path's end; others keep it but draw sharp. On
short sides the arc is smaller. `roundPath(path)` gives the path as
drawn, the arcs as curves.
A rectangle's optional `radius` rounds its corners, in whole pixels, no
more than half its shorter side allows. A corner covers the pixels whose
centers are within the radius of its center, so each radius steps
differently: 1 leaves out the corner pixel, 2 steps two then one, 3 three
then one, one. Resizing keeps the radius; `setVectorRadius()` sets the
rectangle tool's.

Polygons, stars and gears keep their settings too, and are worked out
from them, stretched to fill their box (`shapeOutline()`):

- `{ type: 'polygon', from, to, sides, radius? }`: 3 to 64 corners.
- `{ type: 'star', from, to, points, inner, radius? }`: 3 to 64 points,
  the inner corners `inner` percent (1 to 100) as far from the middle.
- `{ type: 'gear', from, to, teeth, depth, hole, radius? }`: 3 to 64 teeth standing
  out `depth` percent (1 to 90) of its radius, and a round hole `hole`
  percent (0 for none, up to 90) of it, no larger than most of the gear
  inside its teeth. Its fill covers the hole's outline, as any shape's;
  inner and outer strokes lie in and out of the gear around the hole too.

Any shape may have an `origin`: where it turns about, on a whole or half
pixel (a pixel's center or a grid line). Left out, it is the middle of
the shape's box (`defaultOrigin()`), so it follows as anchors are added
or moved; `shapeOrigin()` gives either. Once set it stays put while the
shape's points change, and moves with the shape when it is moved.
Resized (`withBox()`), it keeps its place in the box, ex: a quarter of
the way across stays a quarter of the way across.
`withOrigin(shape, point)` sets it, `null` puts it back. The editor
doesn't turn shapes itself; the host does, about `shapeOrigin()`.

A polygon's, star's or gear's optional `radius` (whole pixels, left out
for sharp corners) rounds every corner, a star's inner ones and a gear's
roots too (not its hole): a circle's arc of
that radius touching both sides (one cubic curve), from an anchor on
each side on the nearest pixel. On short sides the arcs are smaller,
meeting halfway at most; a corner too wide for the radius to move off its
pixel stays sharp.

Each may be turned `rotation` degrees clockwise (left out, 0: its first
corner, point or tooth up). Their corners are on the nearest pixels
(halves away from the middle), and a line passing exactly between two
pixels takes the one nearer the middle (on it, the one toward its end
farther from the middle the other way), so they draw the same on either
side of it, and flipped or turned a quarter as their pixels would be.
Paths draw their lines as the line tool does, so a path through the same
corners can draw a few pixels differently. `setVectorOptions()` sets what the tools draw with.

The vector tools draw a new shape (and dispatch `vectoradd`):

- Pen: click adds a corner, drag pulls out mirrored curve handles (Alt
  moves only the one ahead). Click the first anchor to close the path,
  Enter or Escape leaves it open, Backspace removes the last anchor.
  Without a path drawn, clicking the edited path's outline adds an anchor
  there; clicking an open end draws on from it. With the cursor, a click
  (no drag) on an open end takes the pen to draw on from it
  (`inputmodechange`); Enter or Escape before adding an anchor goes back
  to the cursor with that end picked (`inputmodechange` again).
- Line, rectangle, ellipse, polygon, star, gear: drag. Shift locks lines
  (and pen segments and handles) horizontal, vertical, 45° or 2:1, makes
  squares and circles, and polygons, stars and gears in their own
  proportions (not stretched); Alt draws from the center.

While a vector is edited (`editVector(index)`), with the cursor or a
vector tool: drag anchors, handles, corners or sides (Shift keeps a box's
proportions, Alt resizes from its center); click an anchor to pick it
and show its handles; Shift or Ctrl (Cmd) + click an anchor picks it too,
or unpicks it, and Ctrl (Cmd) + A picks them all; dragging past a path
(not on another shape) picks its anchors in a box, Shift or Ctrl adding
them to those picked (a click there acts as it would anyway); dragging a
picked anchor moves every picked one; drag the origin (a ring with a
cross, filled once set) to set where the shape turns about, on half
pixels, dropping it on (or half a pixel from) the middle of its box, or
double-clicking it, puts it back; Alt+click an anchor toggles corner and smooth;
Alt+drag a handle breaks the mirror; drag inside the shape (cursor) to
move it by whole pixels. Arrow keys nudge the picked anchors or the shape
(Shift for 10), Delete removes the picked anchors (else, or when fewer
than two would be left, dispatches `vectordelete`), Escape puts back a
drag, unpicks the anchors, then stops editing. `removeColor()` and `moveColor()` keep a vector's colors.

Points can be past the canvas edge: only the part of a shape on the
canvas is drawn. Anchors, corners and the origin reach as far as the
canvas is wide or high (at least 16 pixels) past each edge, curve
handles half a pixel more; `vectorArea(width, height)` gives that box
and `vectorReach()` the distance. Dragging, nudging and drawing stop
there. Anchors and handles past the edge are shown and can be dragged;
the host passes on presses on a shape's outline past the edge, see
below. Points already further out (ex: the canvas was made smaller)
stay where they are: dragged or nudged they move back in, never further
out, and never jump in. While a vector is edited (or the pen draws) the
element has the `vector-editing` attribute, ex: for the host to show
what is past its edge over its neighbors.

### Presses Outside the Canvas

The editor only gets presses on itself. A host showing space around it
(ex: a canvas of frames) passes presses there to `pointerDown(event)`,
which handles them as if past the canvas edge, `event`'s `clientX`,
`clientY` giving the cell (negative, or past `width` and `height`):

- The vector tools: a new shape starts there, the pen puts its anchor
  there.
- The cursor: only on (or next to) the edited vector's box, which it
  drags, or picks the path's anchors in a box from, as on the canvas.
  Elsewhere `false`.
- Pencil, eraser, stamp, line, rectangle and ellipse: the stroke or shape
  starts there and draws where it comes onto the canvas. Not with Alt
  (it picks a color).
- Box, ellipse and lasso select: the selection starts there.
- Never fill, eyedropper, magic wand, gradient, pattern or reference,
  which need a pixel, nor a locked or hidden layer, or while grid editing.

Hovering around the canvas, pass the pointer to `pointerHover()` (and
`null` once it leaves), so the stamp shows the part of it a press would
paint; its result tells the host to show a move cursor over a shape it
would drag.

A freehand stroke can go on in another editor: while `isStroking()`,
call `endStroke()` on this one and `pointerDown()` on the other with
the pointer's last position, then its `handlePointerMove()` with the
current one, so the stroke comes in from its edge. Each editor's part is
its own `change`. While `isDrawingShape()`, an editor the shape reaches
can draw its part: `pointerDown()` with the press that started it, then
`handlePointerMove()`; it draws its part on release. While
`isDrawingPath()`, pass presses outside to the editor drawing the path. The pen's next segment follows the pointer
outside the canvas too.

```typescript
grid.addEventListener('pointerdown', (event) => {
  if (event.target === grid && editor.pointerDown(event)) {
    // Taken: don't start a selection box.
    event.stopPropagation();
  }
});
```

### Snapping

With `setVectorGuides({ x, y })`, dragging the edited shape moves it by
whole pixels so its box's left, right or middle (top, bottom or middle)
lines up with a guide within 6 screen pixels; dragged anchors, a box's
handles and new shapes drawn snap their point to whole guides the same
way. Ctrl (Cmd) held while dragging places freely. While dragging, the
guides lined up with are drawn as `line.snap-guide`. The host picks the
guides, ex: the frame's edges and middle and other shapes' boxes.

## Reference Layers

A reference layer shows another canvas, ex: a frame of the same project used
as a component, in a box. Its pixels always come from that canvas's `tile`
(color indexes), which the host gives and updates (`setLayerReference(index,
{ tile, slices })`) when that canvas changes. `source` is kept for the host.
See `utils/reference.ts`.

The tile's `slices` (grid line positions, `x` from its left edge, `y` from
its top; `slicesFromGuides()` reads them from guides marked `slice`) decide
how the box resizes, along each axis on its own:

- No slice lines: the box keeps the tile's size, it can't be resized that way.
- Two or more: the part before the first line and the part after the last
  stay fixed (ex: a button's corners) and the part between them repeats to
  fill the box. With one line only the part before it is fixed.
- The box can't be smaller than the fixed parts.

```typescript
this.$input.addLayer({
  name: 'Button',
  type: 'reference',
  reference: {
    source: 'frame-uuid',
    tile: [[1, 1, 1], [1, 2, 1], [1, 1, 1]],
    slices: { x: [1, 2], y: [1, 2] },
    x: 2, y: 2, width: 12, height: 5,
  },
});
```

While a reference is edited (`editReference(index)`), with the cursor or
reference input mode: drag the box to move it by whole cells (Shift keeps
one axis), its sides and corners to resize it (sides along locked axes
aren't shown). Arrow keys nudge it (Shift by 10), Delete asks the host to
remove the layer (`referencedelete`), Escape puts back a drag, then stops
editing. At least one cell of the box stays on the canvas.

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

Layer types, `pixel`, `gradient`, `pattern`, `vector` and `reference` implemented so far.

- `pixel` - Raster artboard of pixels.
  - `color: 0` - colorIndex
  - `path: ''` - pixels
- `reference` - Another canvas in a box, see [Reference Layers](#reference-layers).
  - `tile: [[color]]` - color indexes, from the host, ex: another frame
  - `slices: { x: [], y: [] }` - the tile's slice lines
  - `x`, `y`, `width`, `height` - the box, in cells
  - `source: ''` - where the tile came from, for the host
- `pattern` - A tile repeated over an area, see [Pattern Layers](#pattern-layers).
  - `tile: [[color]]` - color indexes, from the host, ex: another frame
  - `offset: [x, y]` - where a tile's top left corner sits
  - `source: ''` - where the tile came from, for the host
  - `area: ''` - cells filled, path
- `gradient` - Dithered linear or radial gradient, see [Gradient Layers](#gradient-layers).
  - `shape: 'linear' | 'radial'`
  - `start: [x, y]`, `end: [x, y]`
  - `stops: [{ offset, color }]`
  - `dither: 'bayer2' | 'bayer4' | 'bayer8' | 'none'`
  - `area: ''` - cells filled, path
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

Using an existing canvas in a design can be done with a reference layer, see
[Reference Layers](#reference-layers). The layer keeps the settings (see
`getLayerReference()`); `data` holds its pixels, drawn from them, in the
`pixel` shape.

```json
{
  "tile": [[1, 1, 1], [1, 2, 1], [1, 1, 1]],
  "slices": { "x": [1, 2], "y": [1, 2] },
  "source": "uuid",
  "x": 2,
  "y": 2,
  "width": 12,
  "height": 5
}
```

### Layer `pattern` Type

A tile repeated over an area, ex: an existing canvas in a repeating
pattern. The layer keeps the settings (see `getLayerPattern()`); `data`
holds its pixels, drawn from them, in the `pixel` shape.

```json
{
  "tile": [[1, 1, 0], [0, 2, 2]],
  "offset": [0, 0],
  "source": "uuid",
  "area": "M0,0H16V16H0Z"
}
```

### Layer `vector` Type

One shape, see [Vector Layers](#vector-layers). The layer keeps the
settings (see `getLayerVector()`); `data` holds its pixels, drawn from
them, in the `pixel` shape.

```json
{
  "shape": { "type": "rectangle", "from": [1, 1], "to": [6, 4] },
  "stroke": 1,
  "fill": 0
}
```

### Layer `gradient` Type

A dithered gradient between 2 points, inside an area. The layer keeps the
settings (see `getLayerGradient()`); `data` holds its pixels, drawn from
them, in the `pixel` shape.

```json
{
  "shape": "radial",
  "start": [8, 8],
  "end": [15, 8],
  "stops": [{ "offset": 0, "color": 1 }, { "offset": 1, "color": 0 }],
  "dither": "bayer4",
  "area": "M0,0H16V16H0Z"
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

Guides are kept a fixed distance from one edge, so they follow that edge when the canvas is resized. `top` and `bottom` guides are horizontal, `left` and `right` guides vertical. Guides pushed past the canvas by a resize are kept but not shown. A guide with `slice: true` is a slice line, ex: of a 9 slice sprite, and is drawn dashed.

```typescript
this.$input.setGuides([
  { edge: 'top', offset: 2 },     // 2 lines down from the top
  { edge: 'right', offset: 1 },   // 1 line in from the right
  { edge: 'left', offset: 3, slice: true }, // dashed slice line
]);
this.$input.addEventListener('guideschange', (e: any) => {
  const { guides } = e.detail; // full list, copied
});
```

### Named Lines

Named lines are labeled horizontal lines, `value` lines from the top, ex: the shared lines of a font. With `vertical: true` they are vertical lines, `value` lines from the left, ex: a glyph's pen position and advance. They default to `--pg-input-pixel-editor-line-color` (pink) and can set their own `color`.

- `min` / `max`: the grid lines it can be moved between (`min` wins over `max`). Without `max` it stops at the far edge; a `max` past the edge lets it be dragged out past the canvas, where it is shown, ex: so the page can make the canvas bigger to fit it. Other lines outside the canvas are kept, but not shown.
- `from`: its handle shows its distance from this grid line instead of its own, ex: `{ name: 'advance', value: 9, vertical: true, from: 3 }` shows 6. `namedlinechange` still gives the grid line (9).
- Names are shared by horizontal and vertical lines.

```typescript
this.$input.setNamedLines([
  { name: 'capHeight', label: 'Cap Height', value: 3 },
  { name: 'baseline', label: 'Baseline', value: 10 },
  { name: 'origin', label: 'Origin', value: 2, vertical: true },
  { name: 'advance', label: 'Advance', value: 9, vertical: true, min: 2, from: 2 },
]);
this.$input.addEventListener('namedlinechange', (e: any) => {
  const { name, value, lines } = e.detail;
  // ex: apply the new value to every other editor sharing the line
});
```

### Grid Editing

`setGridEditing(true)` turns drawing off (including the hover preview, so moving over the canvas doesn't redraw it) and shows:

- A ruler along each edge. Drag from one into the canvas to add a guide relative to that edge, or click it to add one a line in.
- Guides that can be dragged. Dropping one on (or past) an edge removes it. Each shows its offset from its edge, in the guide color: right of the canvas for horizontal guides, below it and centered on the line for vertical ones. The label drags the guide too. Double-click a guide to mark it as a slice (dashed), or unmark it; dispatches `guideschange`.
- A triangle handle with the label and value at the end of each named line. Drag it to move the line, from `0` to `height` (`width` for vertical lines), within its `min` and `max` (which can be past the edge). Handles of lines too close to fit one above the other sit side by side. Handles sit on the left unless the nearest scroll container (or page) would cut them off there; see `setNamedLineSide()`. Vertical lines' handles sit below the canvas, centered on the line, and stack downwards when too close to sit side by side.

Click a guide or handle to select it, then use the keys below. Clicking the canvas deselects it.

| Keys | Description |
| ---- | ----------- |
| `Arrow Keys` | Move the selected guide or named line by 1: Up and Down for horizontal lines, Left and Right for vertical ones. Keys stop a guide one line inside the edge. |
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
