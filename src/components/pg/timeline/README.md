# `<pg-timeline>`

The `pg-timeline` is an interactive timeline of layers, each holding key frames with a `start` and `duration`. Use it to drive other components: it edits its `layers` data in place and dispatches events as the user selects, adds, moves and resizes key frames.

- Layers and key frames from a single data array
- Drag layers up and down to reorder them
- Drag to move, drag the edge handles to resize, snapped to whole frames
- Context menus for adding, duplicating and removing layers and key frames
- Hover (or keyboard focus) shows a key frame's start and duration
- Full keyboard support with a single tab stop

```typescript
import '@pictogrammers/components/pg/timeline';
import PgTimeline, { TimelineKeyframeRef } from '@pictogrammers/components/pg/timeline';
```

```html
<pg-timeline fps="24" zoom="1"></pg-timeline>
```

The timeline fills the height of its container and scrolls in both directions.

## Props

| Props  | Default      | Description |
| ------ | ------------ | ----------- |
| layers | `[]`         | Layers and their key frames, see below |
| fps    | `24`         | Frames per second. Moves and resizes snap to whole frames |
| zoom   | `1`          | Width of one frame in `rem` |
| label  | `'Timeline'` | Accessible name |

`start` and `duration` are whole frames, so at 24fps a quarter second is 6 frames and a second is 24. Times show in seconds, and the ruler labels clean fractions of a second (1/8, 1/4 and 1/2 at 24fps; 1/10, 1/5 and 1/2 at 30fps) or whole seconds, whichever keeps labels apart at the zoom. Key frames are placed with CSS from these values, so changing `zoom` does not re-render any key frame.

## Data Shape

```typescript
this.$timeline.layers = [{
  label: 'Background',
  keyframes: [
    { start: 0, duration: 24 },   // the first second at 24fps
    { start: 36, duration: 12 },  // 1.5s to 2s
  ]
}, {
  label: 'Title',
  keyframes: [
    { start: 6, duration: 18, label: 'Fade in' },
  ]
}];
```

```typescript
type TimelineLayer = {
  label: string;
  keyframes: TimelineKeyframe[];
};

type TimelineKeyframe = {
  start: number;      // whole frames from the start of the timeline
  duration: number;   // length in whole frames
  selected?: boolean; // managed by the timeline
  label?: string;     // optional text inside the key frame
};
```

Key frame labels are optional. Users add, rename, or remove them by double clicking a key frame, the context menu, or <kbd>F2</kbd>. Saving an empty label deletes the `label` key.

Key frames in a layer never overlap: moves stop at the neighboring key frame, the start edge stops at the key frame before it, and resizing keeps at least one frame. Lengthening from the end edge pushes the key frames after it along as it reaches them (gaps close first), and shortening again lets them go back to where they were. Other keys on layers and key frames are kept as is.

`layers` can also be changed directly and the timeline follows, for example `layers[0].keyframes.push({ start: 0, duration: 6 })` or `layers[0].keyframes[0].start = 12`.

## Format Time

`formatTime` formats frame counts for the tooltip, ruler and screen reader labels. It defaults to seconds at `fps` to at most three decimals (`0.25s`, `0.042s` for one frame at 24fps). Set it to `null` to go back to the default.

```typescript
// Frames instead of seconds
this.$timeline.formatTime = (frames) => `${frames}f`;
```

## Events

Every event is dispatched after `layers` was updated. `layer` and `keyframe` in event details are the live data objects.

| Event         | Detail | Description |
| ------------- | ------ | ----------- |
| `select`      | `{ keyframes: TimelineKeyframeRef[] }` | Selection changed |
| `add`         | `TimelineKeyframeRef` | Key frame added |
| `remove`      | `{ keyframes: TimelineKeyframeRef[] }` | Key frames removed, indexes as they were before removal, highest first |
| `duplicate`   | `TimelineDuplicate` | Key frame duplicated: the copy's `TimelineKeyframeRef`, plus `source` (the original) and `shifted` (later key frames moved to make room, each with `previousStart` and `previousDuration`) |
| `move`        | `{ keyframes: TimelineKeyframeRef[], delta }` | Live, each frame while dragging. `delta` is in frames from where the drag started |
| `resize`      | `{ keyframes: TimelineKeyframeRef[], edge, delta, pushed: TimelineKeyframeRef[] }` | Live, each frame while resizing. `edge` is `'start'` or `'end'`; `pushed` are the later key frames the end edge has moved along |
| `change`      | `{ type, keyframes: TimelineKeyframeChange[] }` | Once when a move or resize is done. `type` is `'move'` or `'resize'`; each key frame has `previousStart` and `previousDuration` for undo. A resize lists the resized key frame first, then any it pushed |
| `addlayer`    | `{ layerIndex, layer }` | Layer added |
| `removelayer` | `{ layerIndex, layer }` | Layer removed |
| `movelayer`   | `{ layerIndex, previousIndex, layer }` | Layer reordered, `layerIndex` is its new index |
| `renamelayer` | `{ layerIndex, layer, label, previousLabel }` | Layer renamed |
| `zoom`        | `{ zoom, previousZoom }` | Zoom changed from the keyboard or `zoomIn()` / `zoomOut()` / `resetZoom()`. Not dispatched when `zoom` is set directly |
| `renamekeyframe` | `{ layerIndex, keyframeIndex, layer, keyframe, label, previousLabel }` | Key frame label added, changed, or removed (`label` is `''`) |

```typescript
type TimelineKeyframeRef = {
  layerIndex: number;
  keyframeIndex: number;
  layer: TimelineLayer;
  keyframe: TimelineKeyframe;
};
```

Use `move` / `resize` to preview while the user drags, and `change` to commit (for example, to push to an undo stack). Pressing <kbd>Escape</kbd> during a drag puts everything back with a final `move` / `resize` and no `change`.

```typescript
this.$timeline.addEventListener('move', (e: any) => {
  e.detail.keyframes.forEach(({ layer, keyframe }) => {
    preview(layer, keyframe.start);
  });
});

this.$timeline.addEventListener('change', (e: any) => {
  undo.push(e.detail.keyframes.map(({ keyframe, previousStart, previousDuration }) => ({
    keyframe, previousStart, previousDuration
  })));
});
```

## Methods

| Method | Description |
| ------ | ----------- |
| `getSelected()` | Selected key frames as `TimelineKeyframeRef[]` |
| `select(layerIndex, keyframeIndex, { append?, scroll? })` | Select a key frame without moving focus. Replaces the selection unless `append: true`; `scroll: true` also scrolls it into view (see `scrollToKeyframe`). Dispatches `select` |
| `selectLayer(layerIndex, { append? })` | Select every key frame in a layer. Dispatches `select` |
| `unselectAll()` | Clear the selection. Dispatches `select` |
| `addLayer(label?, index?)` | Add a layer (default `Layer N`, at the end). Returns its index. Dispatches `addlayer` |
| `removeLayer(layerIndex)` | Remove a layer. Dispatches `removelayer` |
| `moveLayer(layerIndex, toIndex)` | Move a layer to a new index. Returns `false` when nothing moved. Dispatches `movelayer` |
| `addKeyframe(layerIndex, start, duration?)` | Add a key frame (default `newKeyframeDuration`: a quarter second, at least 1 frame), shortened to fit before the next one. Returns its index, or `-1` when `start` is inside another key frame. Dispatches `add` |
| `removeKeyframe(layerIndex, keyframeIndex)` | Remove a key frame. Dispatches `remove` |
| `duplicateKeyframe(layerIndex, keyframeIndex)` | Copy a key frame's duration and label (no other keys) right after it, moving later key frames on the layer along by its duration. Returns the copy's index, or `-1`. Dispatches `duplicate` |
| `renameKeyframe(layerIndex, keyframeIndex, label)` | Set a key frame's label, empty removes it. Returns `false` when unchanged. Dispatches `renamekeyframe` |
| `zoomIn()` / `zoomOut()` | Next / previous zoom level (`0.25`, `0.5`, `0.75`, `1`, `1.25`, `1.5`, `2`, `3`, `4`), keeping the focused key frame (else the left edge) in place. Returns the new zoom. Dispatches `zoom` |
| `resetZoom()` | Zoom back to `1`. Dispatches `zoom` |
| `focusKeyframe(layerIndex, keyframeIndex)` | Focus a key frame and scroll it into view |
| `scrollToKeyframe(layerIndex, keyframeIndex)` | Scroll the timeline the least needed to show a key frame clear of the layer labels and ruler, without moving focus. Only the timeline scrolls, never the page or its containers. A key frame wider than the view shows its start |

## Mouse and Touch

| Action | Result |
| ------ | ------ |
| Click a key frame | Select it. <kbd>Ctrl</kbd> / <kbd>⌘</kbd> click toggles, <kbd>Shift</kbd> click adds |
| Drag a key frame | Move the selected key frames |
| Double click a key frame | Add, rename, or remove its label |
| Drag a selected key frame's edge | Resize from the start or end |
| Double click an empty track | Add a key frame at that frame |
| Double click a layer's label | Rename the layer |
| Drag a layer's label up or down | Reorder layers, a line shows where it lands. <kbd>Escape</kbd> cancels |
| Right click a key frame, track, or label | Context menu |
| Right click the ruler or the empty area below the layers | Menu to add a layer |
| Double click the empty area below the layers | Add a layer |

## Keyboard

With focus anywhere in the timeline, <kbd>Ctrl</kbd> (<kbd>⌘</kbd> on macOS) + <kbd>+</kbd> / <kbd>-</kbd> zoom in and out instead of zooming the page, and <kbd>Ctrl</kbd> + <kbd>0</kbd> resets the zoom. Listen for `zoom` to keep your own zoom controls in sync.

The layers are a single tab stop. Each layer is a horizontal `listbox` of key frame `option`s, with a label button before it.

| Key | On a key frame |
| --- | -------------- |
| <kbd>←</kbd> <kbd>→</kbd> | Previous / next key frame in time; <kbd>←</kbd> on the first goes to the layer label |
| <kbd>↑</kbd> <kbd>↓</kbd> | Nearest key frame in the layer above / below |
| <kbd>Home</kbd> <kbd>End</kbd> | First / last key frame in the layer |
| <kbd>Space</kbd> <kbd>Enter</kbd> | Select. With <kbd>Ctrl</kbd> toggle, with <kbd>Shift</kbd> add |
| <kbd>Ctrl</kbd> + <kbd>A</kbd> | Select every key frame in the layer |
| <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> | Move the selection one frame |
| <kbd>Alt</kbd> + <kbd>←</kbd> <kbd>→</kbd> | Shorten / lengthen by one frame, pushing later key frames along |
| <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> | Move the start edge one frame |
| <kbd>Insert</kbd> | Add a key frame after this one |
| <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>D</kbd> | Duplicate this key frame, then select the copy |
| <kbd>F2</kbd> | Add, rename, or remove the label |
| <kbd>Delete</kbd> <kbd>Backspace</kbd> | Delete the selection |
| <kbd>Escape</kbd> | Cancel a drag, else clear the selection |
| <kbd>Shift</kbd> + <kbd>F10</kbd>, <kbd>Menu</kbd> | Context menu |

| Key | On a layer label |
| --- | ---------------- |
| <kbd>Enter</kbd> <kbd>Space</kbd> <kbd>F2</kbd> | Rename |
| <kbd>Shift</kbd> + <kbd>F10</kbd>, <kbd>Menu</kbd> | Layer menu |
| <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Home</kbd> <kbd>End</kbd> | Other layer labels |
| <kbd>Alt</kbd> + <kbd>↑</kbd> <kbd>↓</kbd> | Move the layer up / down |
| <kbd>→</kbd> | First key frame (or the empty track) |
| <kbd>Insert</kbd> | Add a key frame after the layer's last |

On an empty layer's track, <kbd>Enter</kbd>, <kbd>Space</kbd> or <kbd>Insert</kbd> adds a key frame. Changes made from the keyboard are announced through a polite live region.

## CSS Custom Properties

| Property | Default | Description |
| -------- | ------- | ----------- |
| `--pg-timeline-label-width` | `8rem` | Layer label column |
| `--pg-timeline-layer-height` | `2rem` | Row height |
| `--pg-timeline-ruler-height` | `1.75rem` | Ruler height |
| `--pg-timeline-background` | `#FFFFFF` | Background |
| `--pg-timeline-border-color` | `#E2DFE6` | Borders between rows and columns |
| `--pg-timeline-border-radius` | `0.25rem` | Outer radius |
| `--pg-timeline-ruler-background` | `#F7F6F8` | Ruler and corner |
| `--pg-timeline-ruler-color` | `#6E6578` | Ruler text |
| `--pg-timeline-label-background` | `#F7F6F8` | Layer label |
| `--pg-timeline-label-hover-background` | `#ECEAF0` | Layer label hover |
| `--pg-timeline-label-color` | `#453C4F` | Layer label text |
| `--pg-timeline-label-font-size` | `0.875rem` | Layer label text |
| `--pg-timeline-track-background` | `#FFFFFF` | Track |
| `--pg-timeline-major-color` | `rgba(69, 60, 79, 0.18)` | Grid line at each ruler label |
| `--pg-timeline-minor-color` | `rgba(69, 60, 79, 0.06)` | Grid line at each frame |
| `--pg-timeline-keyframe-background` | `#8E84A0` | Key frame |
| `--pg-timeline-keyframe-hover-background` | `#6F6582` | Key frame hover |
| `--pg-timeline-keyframe-border-color` | `#2F2836` | Key frame border |
| `--pg-timeline-keyframe-color` | `#FFFFFF` | Key frame text |
| `--pg-timeline-keyframe-selected-background` | `rgb(79, 143, 249)` | Selected key frame |
| `--pg-timeline-keyframe-selected-border-color` | `#1F5FC8` | Selected key frame border |
| `--pg-timeline-keyframe-handle-color` | `#FFFFFF` | Resize handles |
| `--pg-timeline-keyframe-border-radius` | `0.25rem` | Key frame radius |
| `--pg-timeline-keyframe-inset` | `0.25rem` | Space above and below key frames |
| `--pg-timeline-drop-color` | `rgb(79, 143, 249)` | Line showing where a dragged layer lands |
| `--pg-timeline-tooltip-background` | `#453C4F` | Tooltip |
| `--pg-timeline-tooltip-color` | `#FFFFFF` | Tooltip text |

## Sub Components

- `pg-timeline-layer` renders a layer row.
- `pg-timeline-keyframe` renders a key frame.

Both are render only. The timeline handles all input by event delegation, so a key frame costs a single element and no listeners.
