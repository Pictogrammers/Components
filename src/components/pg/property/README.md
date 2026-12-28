# `<pg-property>`

The `pg-property` component is one row of a `pg-properties` panel: a label, then one or more fields side by side.

```typescript
import '@pictogrammers/components/pg/property';
import PgProperty from '@pictogrammers/components/pg/property';
```

```html
<pg-property label="Size">
  <pg-input-number label="Width" value="320"></pg-input-number>
  <pg-input-number label="Height" value="64"></pg-input-number>
</pg-property>
```

## Layout

Each field gets its own column and the columns share the room equally, so two fields sit on one line. Set `columns` to put fields on more than one line: with `columns="1"` each field takes a line of its own, lined up under the first.

```html
<pg-property label="Align" columns="1">
  <pg-button-group>...</pg-button-group>
  <pg-button-group>...</pg-button-group>
</pg-property>
```

For columns that are not equal, set `--pg-property-grid-template-columns`, ex: `1fr 3rem`.

Without a `label`, the fields take the whole row, which suits wide fields such as a pixel editor.

## Accessibility

The row is a `group` named by its label. Name each field too, so it can be told apart from the others in the row, ex: `label="Width"` on `pg-input-number`.

| Slots       | Tested   | Description |
| ----------- | -------- | ----------- |
| default     | &#x2705; | The fields. |

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| label      | &#x2705; | Label text. Long labels are cut off with an ellipsis and shown on hover. |
| columns    | &#x2705; | Number of columns. Default `0`, one per field. |

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-properties-label-width` | `4.5rem` | Label column width, see `pg-properties`. |
| `--pg-properties-row-height` | `1.5rem` | Height of a line of fields. |
| `--pg-property-label-color` | `rgba(69, 60, 79, 0.8)` | Label color. |
| `--pg-property-label-gap` | `0.5rem` | Space between the label and the fields. |
| `--pg-property-column-gap` | `0.5rem` | Space between fields on a line. |
| `--pg-property-row-gap` | `0.25rem` | Space between lines of fields. |
| `--pg-property-grid-template-columns` | equal columns | Columns of the fields. |
