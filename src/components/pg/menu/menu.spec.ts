import { getProps } from '@pictogrammers/element';

import './menu';
import '../menuItem/menuItem';
import '../menuDivider/menuDivider';
import PgMenu from './menu';
import PgMenuItem from '../menuItem/menuItem';
import PgMenuDivider from '../menuDivider/menuDivider';

const PG_MENU = 'pg-menu';

const press = ($menu: PgMenu, index: number, key: string) => {
  const $item = $menu.$items.children[index] as PgMenuItem;
  const $label = $item.shadowRoot!.querySelector('[part=label]') as HTMLButtonElement;
  $label.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true }));
};

const focusedIndex = ($menu: PgMenu) => {
  return Array.from($menu.$items.children).findIndex(($item) => {
    return $item.shadowRoot?.activeElement?.getAttribute('part') === 'label';
  });
};

describe('pg-menu', () => {

  let $menu: PgMenu;

  beforeEach(() => {
    $menu = document.createElement(PG_MENU) as PgMenu;
    document.body.appendChild($menu);
    $menu.items = [
      { type: PgMenuDivider },
      { label: 'One', value: 1, type: PgMenuItem },
      { label: 'Two', value: 2, type: PgMenuItem },
      { label: 'Three', value: 3, type: PgMenuItem },
      { type: PgMenuDivider },
    ];
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_MENU)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_MENU);
    expect(props.length).toBe(1);
    expect(props).toContain('items');
  });

  it('should move between items without wrap events', () => {
    const fn = vi.fn();
    $menu.addEventListener('wrap', fn);
    $menu.focus(1);
    press($menu, 1, 'ArrowDown');
    expect(focusedIndex($menu)).toBe(2);
    press($menu, 2, 'ArrowUp');
    expect(focusedIndex($menu)).toBe(1);
    expect(fn).not.toHaveBeenCalled();
  });

  it('should wrap from the first focusable item to the last by default', () => {
    const fn = vi.fn();
    $menu.addEventListener('wrap', fn);
    $menu.focus(1);
    press($menu, 1, 'ArrowUp');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0].detail.direction).toBe('up');
    expect(focusedIndex($menu)).toBe(3);
  });

  it('should wrap from the last focusable item to the first by default', () => {
    const fn = vi.fn();
    $menu.addEventListener('wrap', fn);
    $menu.focus(3);
    press($menu, 3, 'ArrowDown');
    expect(fn.mock.calls[0][0].detail.direction).toBe('down');
    expect(focusedIndex($menu)).toBe(1);
  });

  it('should not wrap when wrap is canceled', () => {
    $menu.addEventListener('wrap', (e) => e.preventDefault());
    $menu.focus(1);
    press($menu, 1, 'ArrowUp');
    expect(focusedIndex($menu)).toBe(1);
    $menu.focus(3);
    press($menu, 3, 'ArrowDown');
    expect(focusedIndex($menu)).toBe(3);
  });

});
