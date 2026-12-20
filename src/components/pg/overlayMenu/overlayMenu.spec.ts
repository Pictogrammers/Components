import PgOverlayMenu from './overlayMenu';
import PgOverlayContextMenu from '../overlayContextMenu/overlayContextMenu';
import PgMenuItem from '../menuItem/menuItem';
import PgButtonMenu from '../buttonMenu/buttonMenu';
import '../buttonMenu/buttonMenu';

const button = ($item: Element) => $item.shadowRoot!.querySelector('button') as HTMLButtonElement;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function key($el: HTMLElement, key: string) {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true });
  $el.dispatchEvent(e);
  return e;
}

function deepActive(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

describe('menus and Tab', () => {

  let source: HTMLButtonElement;
  const proto = HTMLElement.prototype as any;
  const hadPopover = 'showPopover' in proto;

  beforeEach(() => {
    // jsdom has no popover API, IntersectionObserver or scrollIntoView
    if (!hadPopover) {
      proto.showPopover = function () {};
      proto.hidePopover = function () {};
    }
    vi.stubGlobal('IntersectionObserver', class {
      observe() {}
      disconnect() {}
    });
    Element.prototype.scrollIntoView ??= () => {};
    source = document.createElement('button');
    document.body.appendChild(source);
  });

  afterEach(() => {
    if (!hadPopover) {
      delete proto.showPopover;
      delete proto.hidePopover;
    }
    vi.unstubAllGlobals();
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should close a menu and its sub menu, focusing the source, during the Tab keydown', async () => {
    const promise = PgOverlayMenu.open({
      source,
      items: [
        { label: 'One', value: 1, type: PgMenuItem },
        { label: 'More', type: PgMenuItem, items: [
          { label: 'Deep', value: 2, type: PgMenuItem },
        ] },
      ],
    });
    await flush();
    const overlay = document.querySelector('pg-overlay-menu') as PgOverlayMenu;
    const $more = overlay.$menu.$items.children[1];
    key(button($more), 'ArrowRight');
    await flush();
    const sub = document.querySelector('pg-overlay-sub-menu') as any;
    expect(sub).not.toBeNull();
    const e = key(button(sub.$menu.$items.children[0]), 'Tab');
    expect(e.defaultPrevented).toBe(false);
    expect(document.querySelector('pg-overlay-menu')).toBeNull();
    expect(document.querySelector('pg-overlay-sub-menu')).toBeNull();
    expect(document.activeElement).toBe(source);
    await expect(promise).resolves.toBeUndefined();
  });

  it('should close a context menu on Tab from its filter', async () => {
    const promise = PgOverlayContextMenu.open({
      source,
      filter: true,
      items: [{ label: 'One', value: 1, type: PgMenuItem }],
    });
    await flush();
    const overlay = document.querySelector('pg-overlay-context-menu') as PgOverlayContextMenu;
    const e = key(overlay.$filter, 'Tab');
    expect(e.defaultPrevented).toBe(false);
    expect(document.querySelector('pg-overlay-context-menu')).toBeNull();
    expect(document.activeElement).toBe(source);
    await expect(promise).resolves.toBeUndefined();
  });

  it('should let pg-button-menu take focus back from its menu', async () => {
    const menu = document.createElement('pg-button-menu') as PgButtonMenu;
    document.body.appendChild(menu);
    await flush();
    menu.focus();
    expect(deepActive()).toBe(menu.$button.$button);
  });

});
