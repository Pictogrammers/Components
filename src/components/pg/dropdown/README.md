# `<pg-dropdown>`

The `pg-dropdown` component toggles a popover when its trigger is clicked. Any element in the default slot acts as the trigger, and the `popover` slot holds the content.

```typescript
import '@pictogrammers/components/pg/dropdown';
import PgDropdown from '@pictogrammers/components/pg/dropdown';
```

```html
<pg-dropdown>
  <button>Click Me</button>
  <div slot="popover">
    Render anything inside...
  </div>
</pg-dropdown>
```

## Usage

| Slots       | Description |
| ----------- | ----------- |
| default     | Trigger element(s). Each click toggles the popover. The click's default action is prevented, so links do not navigate. |
| `popover`   | Popover content. Hidden until the trigger is clicked. |

| CSS Variables       | Default   | Description |
| ------------------- | --------- | ----------- |
| `--pg-dropdown-border-color` | none | Popover and arrow border color. |

> **Note:** The popover stays open until the trigger is clicked again. It does not close on outside clicks or `Escape`. For menus, prefer `pg-overlay-menu`.
