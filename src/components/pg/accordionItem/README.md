# `<pg-accordion-item>`

The `pg-accordion-item` component is a single collapsible section with a header button. It is normally placed in a `pg-accordion`, but works on its own as a disclosure.

```typescript
import '@pictogrammers/components/pg/accordionItem';
import PgAccordionItem from '@pictogrammers/components/pg/accordionItem';
```

```html
<pg-accordion-item label="Details" open>
  Content shown when expanded.
</pg-accordion-item>
```

| Slots       | Tested   | Description |
| ----------- | -------- | ----------- |
| default     |          | Panel content. |

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| label      | &#x2705; | Header text. |
| open       | &#x2705; | Expanded state. |
| disabled   | &#x2705; | Prevents toggling. |

| Events     | Tested   | Description |
| ---------- | -------- | ----------- |
| toggle     | &#x2705; | User toggled the item. Bubbles. `event = { detail: { open } }` |

| Methods    | Description |
| ---------- | ----------- |
| `focus()`  | Focus the header button. |

The header has `aria-expanded` and `aria-controls`; the panel is a `region` labelled by the header.

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-accordion-item-border-color` | `#D9D6DC` | Bottom border. |
| `--pg-accordion-item-header-padding` | `0.75rem 0.5rem` | Header padding. |
| `--pg-accordion-item-header-color` | `#453C4F` | Header text color. |
| `--pg-accordion-item-header-background-color` | `transparent` | Header background. |
| `--pg-accordion-item-header-hover-background-color` | `rgba(69, 60, 79, 0.06)` | `:hover` header background. |
| `--pg-accordion-item-header-font-size` | `1rem` | Header font size. |
| `--pg-accordion-item-header-font-weight` | `600` | Header font weight. |
| `--pg-accordion-item-header-border-radius` | `0.25rem` | Header corner radius. |
| `--pg-accordion-item-content-padding` | `0 0.5rem 0.75rem 0.5rem` | Panel padding. |
| `--pg-accordion-item-disabled-color` | `#AAAAAA` | Disabled header color. |
| `--pg-focus-color` | `rgb(79, 143, 249, 0.5)` | Focus ring. |
