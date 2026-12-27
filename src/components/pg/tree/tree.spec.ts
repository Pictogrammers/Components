import { selectComponent } from '@pictogrammers/element';

import './tree';
import PgTree from './tree';

const PG_TREE = 'pg-tree';

function item(label: string) {
  return { label, icon: { path: 'M0 0h24v24H0z' }, disableRename: true, isFolder: false };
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

  it('should tell the new indexes when an item picked again was moved by the host', () => {
    component.select([0]);
    // The host moves A below C.
    const [a] = component.items.splice(0, 1);
    component.items.push(a);
    const indexes = lastSelect();
    component.select([2]);
    expect(selected()).toEqual(['A']);
    expect(indexes()).toEqual([[2]]);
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

  describe('dropping below the last item of a folder', () => {

    function folder(label: string, items: any[]) {
      return { ...item(label), isFolder: true, expanded: true, items };
    }

    // F (a, b, c), S
    beforeEach(async () => {
      component.items = [folder('F', [item('a'), item('b'), item('c')]), item('S')];
      await connected();
    });

    function element(indexes: number[]): any {
      return indexes.reduce((parent: any, i) => parent.$items.children[i], component);
    }

    function drag(type: string, clientX = 0) {
      const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
      return Object.assign(event, { clientX, dataTransfer: { dropEffect: 'none' } });
    }

    // Dragged over the drop below c, at x, then dropped.
    function dropBelowC(clientX: number) {
      const c = element([0, 2]);
      c.$dropbelow.dispatchEvent(drag('dragenter', clientX));
      c.$dropbelow.dispatchEvent(drag('dragover', clientX));
      c.$dropbelow.dispatchEvent(drag('drop', clientX));
    }

    function labels() {
      return component.items.map((x: any) => x.items?.length
        ? `${x.label}(${x.items.map((y: any) => y.label).join(',')})`
        : x.label);
    }

    // Rows are indented by padding: F's starts at 0, c's at 16px.
    function indent() {
      element([0]).$item.style.paddingLeft = '0px';
      element([0, 2]).$item.style.paddingLeft = '16px';
    }

    it('should land after it, in the folder', () => {
      indent();
      component.select([0, 0]);
      dropBelowC(40);
      expect(labels()).toEqual(['F(b,c,a)', 'S']);
    });

    it('should land after the folder, left of the item', () => {
      indent();
      component.select([0, 0]);
      dropBelowC(4);
      expect(labels()).toEqual(['F(b,c)', 'a', 'S']);
    });

    it('should only list the folders it is the last item of', () => {
      expect(element([0, 2]).getDropTargets().map((x: any) => x.label)).toEqual(['c', 'F']);
      expect(element([0, 1]).getDropTargets().map((x: any) => x.label)).toEqual(['b']);
      expect(element([1]).getDropTargets().map((x: any) => x.label)).toEqual(['S']);
    });

    it('should land after the folder when canMove refuses the folder', () => {
      indent();
      // Only among the top level items.
      component.canMove = (_items, target) => target.length === 1;
      component.select([1]);
      dropBelowC(40);
      expect(labels()).toEqual(['F(a,b,c)', 'S']);
      component.select([1]);
      component.items.push(item('T'));
      // T, from the end, after F.
      component.select([2]);
      dropBelowC(40);
      expect(labels()).toEqual(['F(a,b,c)', 'T', 'S']);
    });

  });

});
