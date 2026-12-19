# `<pg-timeline-keyframe>`

A single key frame of a [`pg-timeline`](../timeline/README.md). Not used on its own: each `pg-timeline-layer` creates one per key frame, and the timeline handles all input.

The host is the focusable `option`. Its position and width are computed in CSS from `start` and `duration` (whole frames) and the timeline's `zoom`, so zooming does not touch key frame elements. Resize handles show on each edge once selected.

| Props    | Default | Description |
| -------- | ------- | ----------- |
| index    |         | Set by the layer |
| start    | `0`     | Units from the start of the timeline |
| duration | `0`     | Length in units |
| selected | `false` | Selected state, `aria-selected` |
| label    | `''`    | Optional text inside the key frame |
