import { defineConfig, Plugin } from 'vitest/config';
import babel from '@rollup/plugin-babel';

// Components import their template and styles as strings
function rawHtmlCssPlugin(): Plugin {
  return {
    name: 'raw-html-css',
    transform(code, id) {
      if (id.endsWith('.html') || id.endsWith('.css')) {
        return { code: `export default ${JSON.stringify(code)}` };
      }
    }
  };
}

export default defineConfig({
  plugins: [
    rawHtmlCssPlugin(),
    babel({
      plugins: [
        ['@babel/plugin-proposal-decorators', { version: '2023-11' }],
      ],
      extensions: ['.ts'],
      babelHelpers: 'bundled'
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    include: [
      'src/**/*.spec.ts',
      'src/**/*.test.ts'
    ]
  }
});
