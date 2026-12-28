# `<pg-property-group>`

The `pg-property-group` component is one section of a `pg-properties` panel: a title, optional actions, and `pg-property` rows. Groups are separated by a divider.

```typescript
import '@pictogrammers/components/pg/propertyGroup';
import PgPropertyGroup from '@pictogrammers/components/pg/propertyGroup';
```

```html
<pg-property-group label="Fill" collapsible>
  <pg-button slot="actions" label="Add fill">
    <pg-icon path="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"></pg-icon>
  </pg-button>
  <pg-property label="Color">
    <pg-input-color value="#4F8FF9" label="Fill color"></pg-input-color>
  </pg-property>
</pg-property-group>
```

Without a `label` the header (and the `actions` slot) is hidden and the rows start at the top.

| Slots       | Tested   | Description |
| ----------- | -------- | ----------- |
| default     |          | `pg-property` rows. |
| actions     |          | Buttons at the end of the header, ex: add. |

| Attributes  | Tested   | Description |
| ----------- | -------- | ----------- |
| label       | &#x2705; | Header text. The group is named by it. |
| collapsible | &#x2705; | Show a toggle; the title toggles too. Default `false` |
| collapsed   | &#x2705; | Hide the rows. Only applies when `collapsible`. Default `false` |

| Events     | Tested   | Description |
| ---------- | -------- | ----------- |
| toggle     | &#x2705; | User collapsed or expanded the group. Bubbles. `event = { detail: { collapsed } }` |

The toggle has `aria-expanded` and `aria-controls`, and is named by the label.

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-property-group-border-color` | `#D9D6DC` | Divider below the group, none after the last. |
| `--pg-property-group-color` | `#453C4F` | Title and toggle color. |
| `--pg-property-group-font-weight` | `600` | Title weight. |
| `--pg-property-group-header-height` | `2rem` | Header height. |
| `--pg-property-group-gap` | `0.5rem` | Space between rows. |
| `--pg-property-group-padding-block-end` | `0.75rem` | Space below the rows. |
| `--pg-property-group-toggle-hover-background-color` | `rgba(69, 60, 79, 0.06)` | `:hover` toggle background. |
| `--pg-properties-padding-inline` | `0.75rem` | Space at the sides, see `pg-properties`. |
| `--pg-focus-color` | `rgb(79, 143, 249, 0.5)` | Focus ring. |
