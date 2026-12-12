import { selectComponent } from '@pictogrammers/element';

import './tree';
import PgTree from './tree';

const PG_TREE = 'pg-tree';

function item(label: string) {
  return { label, icon: { path: '' }, disableRename: true, isFolder: false };
}

// Element connects components with custom tags after a Promise.
const connected = () => new Promise((resolve) => setTimeout(resolve));

describe('pg-tree', () => {

  let component: PgTree;

  beforeAll(() => {
    // Not in jsdom; select() scrolls the item into view.
    Element.prototype.scrollIntoView ??= () => {};
  });

  beforeEach(async () => {
    const c = document.createElement(PG_TREE);
    document.body.appendChild(c);
    component = selectComponent<PgTree>(PG_TREE);
    component.items = [item('A'), item('B'), item('C')];
    await connected();
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  function selected() {
    return component.items.filter((x: any) => x.selected).map((x: any) => x.label);
  }

  function lastSelect() {
    let detail: any = null;
    component.addEventListener('select', (e: any) => { detail = e.detail; }, { once: true });
    return () => detail.items.map((x: any) => x.indexes);
  }

  it('should be registered', () => {
    expect(customElements.get(PG_TREE)).toBeDefined();
  });

  it('should select from code', () => {
    const indexes = lastSelect();
    component.select([1]);
    expect(selected()).toEqual(['B']);
    expect(indexes()).toEqual([[1]]);
  });

  it('should clear a selection whose item was removed from items', () => {
    component.select([2]);
    component.items.splice(2, 1);
    const indexes = lastSelect();
    expect(() => component.unselectAll()).not.toThrow();
    expect(indexes()).toEqual([]);
  });

  it('should select after the selected item was removed from items', () => {
    component.select([2]);
    component.items.splice(2, 1);
    const indexes = lastSelect();
    component.select([1]);
    expect(selected()).toEqual(['B']);
    expect(indexes()).toEqual([[1]]);
  });

  it('should follow a selected item that moved in items', () => {
    component.select([2]);
    component.items.splice(0, 1);
    const indexes = lastSelect();
    component.select([0], { append: true });
    // 'C' is now at [1].
    expect(indexes()).toEqual([[1], [0]]);
    expect(selected()).toEqual(['B', 'C']);
    component.unselectAll();
    expect(selected()).toEqual([]);
  });

  it('should not unselect the item now at a removed item\'s index', () => {
    component.select([1]);
    component.items.splice(1, 1);
    // 'C' now sits at [1].
    component.select([0], { append: true });
    expect(selected()).toEqual(['A']);
  });

  it('should delete the moved item, not the one at its old index', () => {
    let removed: any = null;
    component.addEventListener('remove', (e: any) => { removed = e.detail.items; });
    component.select([2]);
    component.items.splice(0, 1);
    component.$items.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    expect(removed.map((x: any) => x.data.label)).toEqual(['C']);
    expect(component.items.map((x: any) => x.label)).toEqual(['B']);
  });

});
