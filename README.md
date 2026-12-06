# Pictogrammers - Components

> Note this repo is for the components used in various Pictogrammers apps. If you are looking for icon related components for your own project look here:
>
> - [React](https://github.com/Templarian/MaterialDesign-React/)
> - [Web Component](https://github.com/Templarian/MaterialDesign-WebComponent/)

Components here are in various stages of development, view the `src/components/pg` folder to see the source.

- [View the Components](https://pictogrammers.github.io/@pictogrammers/components/)

## Contribute to this Project

To run the demo application locally use the following NPM commands.

```bash
npm install
npm start
# npm start [pgButton|pg-button, ...]
```

Open http://localhost:3000 (port could vary)

To build the components.

```bash
npm run build
```

## Publish

Publish from the repo root. Only `src/components` is included in the package, and the `exports` map in `package.json` resolves `@pictogrammers/components/pg/button` to `src/components/pg/button/button.ts`.

```bash
npm publish
```

Run `npm pack --dry-run` to preview the package contents.

### Web Components

Web Components with a [very basic wrapper](https://github.com/Pictogrammers/Element/). The only magic is...

- `@Prop() foo = 'Hello World`;
  - Calls `this.render()` on change.
- `@Part() $foo: HTMLDivElement;` = `<div part="foo"></div>`
  - `this.$part.textContent = 'Hello World!';`
- `@Local('store') foo = Map([['key', true]]);` Shorthand for localStorage.

Learn More: https://github.com/Pictogrammers/Element