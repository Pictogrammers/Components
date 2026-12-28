# `<pg-properties>`

The `pg-properties` component is a compact properties panel, like the one in a design tool. It holds `pg-property-group` sections of `pg-property` rows, and each row holds one or more `pg-input-*` fields.

```typescript
import '@pictogrammers/components/pg/properties';
import '@pictogrammers/components/pg/propertyGroup';
import '@pictogrammers/components/pg/property';
```

```html
<pg-properties>
  <pg-property-group label="Layout">
    <pg-property label="Size">
      <pg-input-number prefix-text="W" label="Width" value="320"></pg-input-number>
      <pg-input-number prefix-text="H" label="Height" value="64"></pg-input-number>
    </pg-property>
    <pg-property label="Position">
      <pg-input-number prefix-text="X" value="120"></pg-input-number>
      <pg-input-number prefix-text="Y" value="48"></pg-input-number>
    </pg-property>
    <pg-property label="Rotation">
      <pg-input-number prefix-path="M...Z" label="Rotation" value="0"></pg-input-number>
    </pg-property>
    <pg-property label="Align" columns="1">
      <pg-button-group>
        <pg-button label="Align left" active><pg-icon path="M...Z"></pg-icon></pg-button>
        <pg-button label="Align center"><pg-icon path="M...Z"></pg-icon></pg-button>
        <pg-button label="Align right"><pg-icon path="M...Z"></pg-icon></pg-button>
      </pg-button-group>
      <pg-button-group>
        <pg-button label="Align top" active><pg-icon path="M...Z"></pg-icon></pg-button>
        <pg-button label="Align middle"><pg-icon path="M...Z"></pg-icon></pg-button>
        <pg-button label="Align bottom"><pg-icon path="M...Z"></pg-icon></pg-button>
      </pg-button-group>
    </pg-property>
  </pg-property-group>
</pg-properties>
```

| Slots       | Tested   | Description |
| ----------- | -------- | ----------- |
| default     | &#x2705; | `pg-property-group` elements. |

## Compact fields

The panel only sets CSS variables. They inherit through shadow roots, so every `pg-input-*`, `pg-button` and `pg-icon` inside it becomes compact. Fields are `1.5rem` tall: a `0.875rem` line, `0.25rem` padding above and below, and a 1px border. The panel does not set a width; size it where it is used.

To change a value for the whole panel, set the variable on `pg-properties`. To change it for one field, set it on that field.

```css
pg-properties {
  width: 18rem;
  --pg-properties-label-width: 5rem;
}
```

These shared variables are read by the text like inputs (`pg-input-text`, `pg-input-textarea`, `pg-input-number`, `pg-input-select`, `pg-input-combobox`, `pg-input-color`). A component's own variable, such as `--pg-input-text-padding-inline`, still wins over the shared one.

| Shared Variable | In the Panel | Description |
| --------------- | ------------ | ----------- |
| `--pg-input-font-size` | `0.75rem` | Field font size. |
| `--pg-input-line-height` | `0.875rem` | Field line height. |
| `--pg-input-padding-block` | `0.25rem` | Field padding above and below. |
| `--pg-input-padding-inline` | `0.375rem` | Field padding before and after. |
| `--pg-input-border-radius` | `0.125rem` | Field corners. |

The panel also sets the `pg-button` sizes (`--pg-button-font-size`, `--pg-button-line-height`, `--pg-button-padding-*`), `--pg-icon-width` / `--pg-icon-height` (`1rem`), and the sizing variables of each input, such as `--pg-input-toggle-height`, `--pg-input-select-chevron-size` and `--pg-input-color-swatch-width`. See `properties.css` for the full list.

## CSS Variables

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-properties-font-size` | `0.75rem` | Font size of labels and fields. |
| `--pg-properties-color` | `#453C4F` | Text color. |
| `--pg-properties-background-color` | `#FFFFFF` | Background. |
| `--pg-properties-label-width` | `4.5rem` | Width of the label column in every `pg-property`. |
| `--pg-properties-row-height` | `1.5rem` | Height of one row of fields; labels line up with it. |
| `--pg-properties-padding-inline` | `0.75rem` | Space at the sides of each group. |
