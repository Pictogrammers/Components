# `<pg-timeline-layer>`

A single layer row of a [`pg-timeline`](../timeline/README.md). Not used on its own: the timeline creates one per item in its `layers` array and handles all input.

The row has a sticky label button (double click renames, right click opens the layer menu, drag reorders the layer) and a track, a horizontal `listbox` holding a `pg-timeline-keyframe` per key frame.

| Props     | Default | Description |
| --------- | ------- | ----------- |
| index     |         | Set by the timeline |
| label     | `''`    | Layer name |
| keyframes | `[]`    | Key frames `{ start, duration }` |

| Methods | Description |
| ------- | ----------- |
| `getKeyframeElement(index)` | The `pg-timeline-keyframe` for a key frame index |
