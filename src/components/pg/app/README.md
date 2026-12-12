# `<pg-app>`

The `pg-app` component is a wrapper that allows an app icon and tabs.

```typescript
import '@pictogrammers/components/pg/app';
```

```html
<pg-app></pg-app>
```

The `home` slot opens over `main` as a popover (the top layer), so it always renders on top. Clicking outside of it or pressing Escape closes it.

## Methods

| Method       | Description |
| ------------ | ----------- |
| `showHome()` | Show the `home` slot (same as selecting the app icon). |
| `hideHome()` | Hide the `home` slot and return to `main`. |
