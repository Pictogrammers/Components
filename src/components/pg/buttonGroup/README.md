# `<pg-button-group>`

The `pg-button-group` wraps the `pg-button` component.

```typescript
import '@pictogrammers/components/pg/buttonGroup';
import PgButtonGroup from '@pictogrammers/components/pg/buttonGroup';
```

```html
<pg-button-group>
  <pg-button active>Hello</pg-button>
  <pg-button>World</pg-button>
</pg-button-group>
```

### Slots

Special styling is applied for `pg-button`.

```html
<pg-button-group>
  <pg-button>
    <pg-icon path="M...Z"></pg-icon>
    With Icons
  </pg-button>
</pg-button-group>
```
### Filling the space

The buttons keep their own width. When the group is made wider than they need (ex: `display: flex`, a `width`, or stretched by a flex or grid container) they share out the room, their content centered.

```html
<pg-button-group style="display: flex;">
  <pg-button>Left</pg-button>
  <pg-button>Center</pg-button>
  <pg-button>Right</pg-button>
</pg-button-group>
```
