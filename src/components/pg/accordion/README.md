# `<pg-accordion>`

The `pg-accordion` component groups `pg-accordion-item` sections. By default only one item is open at a time.

```typescript
import '@pictogrammers/components/pg/accordion';
import '@pictogrammers/components/pg/accordionItem';
import PgAccordion from '@pictogrammers/components/pg/accordion';
```

```html
<pg-accordion>
  <pg-accordion-item label="Section 1" open>
    Content 1
  </pg-accordion-item>
  <pg-accordion-item label="Section 2">
    Content 2
  </pg-accordion-item>
</pg-accordion>
```

| Slots       | Tested   | Description |
| ----------- | -------- | ----------- |
| default     | &#x2705; | `pg-accordion-item` elements. |

| Attributes | Tested   | Description |
| ---------- | -------- | ----------- |
| multiple   | &#x2705; | Allow more than one item open at once. |

| Events     | Tested   | Description |
| ---------- | -------- | ----------- |
| toggle     |          | Bubbled from `pg-accordion-item`. `event.target` is the item, `event = { detail: { open } }` |

## Keyboard

When a header has focus:

| Key | Action |
| --- | ------ |
| `Enter` / `Space` | Toggle the item. |
| `ArrowDown` / `ArrowUp` | Move focus to the next / previous header (wraps). |
| `Home` / `End` | Move focus to the first / last header. |

Disabled items are skipped.

> **Note:** Single-open mode applies when a user toggles an item. Setting `open` from code does not close the other items.

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-accordion-border-color` | `#D9D6DC` | Top border. Items draw their own bottom border, see `pg-accordion-item`. |
| `--pg-accordion-border-top-width` | `1px` | Top border width; `0` removes it and the space it takes. |
