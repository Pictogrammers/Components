import './menu';
import '../menuItem/menuItem';
import '../menuItemIcon/menuItemIcon';
import '../menuDivider/menuDivider';
import PgMenu from './menu';
import PgMenuItem from '../menuItem/menuItem';
import PgMenuItemIcon from '../menuItemIcon/menuItemIcon';
import PgMenuDivider from '../menuDivider/menuDivider';
import PgOverlaySubMenu from '../overlaySubMenu/overlaySubMenu';

const PG_MENU = 'pg-menu';
const HOVER = PgMenu.hoverDelay;
const AIM = PgMenu.aimDelay;

const children = ($menu: PgMenu) => Array.from($menu.$items.children) as any[];
const button = ($item: HTMLElement) => $item.shadowRoot!.querySelector('button') as HTMLButtonElement;

function deepActive(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

function pointer($el: HTMLElement, type: string, init: PointerEventInit = {}) {
  $el.dispatchEvent(new PointerEvent(type, {
    bubbles: type !== 'pointerleave',
    composed: true,
    pointerType: 'mouse',
    ...init,
  }));
}

function key($el: HTMLElement, key: string) {
  $el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
}

function click($el: HTMLElement, detail: number) {
  $el.dispatchEvent(new MouseEvent('click', { detail, bubbles: true, composed: true }));
}

const subMenus = () => Array.from(document.querySelectorAll('pg-overlay-sub-menu')) as PgOverlaySubMenu[];

/** Let open() connect the sub menu (its pg-menu delays connectedCallback a microtask). */
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('pg-menu sub menus', () => {

  let $menu: PgMenu;
  let $alpha: any, $beta: any, $divider: any, $gamma: any, $delta: any, $locked: any;

  beforeEach(() => {
    vi.useFakeTimers();
    // jsdom has no scrollIntoView (overlays keep the focused item visible)
    Element.prototype.scrollIntoView ??= () => {};
    $menu = document.createElement(PG_MENU) as PgMenu;
    document.body.appendChild($menu);
    $menu.items = [
      { label: 'Alpha', type: PgMenuItem, items: [
        { label: 'Alpha One', value: 'a1', type: PgMenuItem },
        { label: 'Alpha Two', value: 'a2', type: PgMenuItem },
      ] },
      { label: 'Beta', value: 'b', type: PgMenuItem },
      { type: PgMenuDivider },
      { label: 'Gamma', type: PgMenuItem, items: [
        { label: 'Gamma Deep', type: PgMenuItem, items: [
          { label: 'Deepest', value: 'deep', type: PgMenuItem },
        ] },
      ] },
      { label: 'Delta', type: PgMenuItemIcon, items: [
        { label: 'Delta One', value: 'd1', type: PgMenuItemIcon },
      ] },
      { label: 'Locked', type: PgMenuItem, disabled: true, items: [
        { label: 'Hidden', type: PgMenuItem },
      ] },
    ];
    [$alpha, $beta, $divider, $gamma, $delta, $locked] = children($menu);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  describe('accessibility', () => {

    it('should use menu roles', () => {
      expect($menu.$items.getAttribute('role')).toBe('menu');
      expect(button($beta).getAttribute('role')).toBe('menuitem');
      expect(button($delta).getAttribute('role')).toBe('menuitem');
      expect($divider.$divider.getAttribute('role')).toBe('separator');
    });

    it('should mark parent items with aria-haspopup and aria-expanded', async () => {
      expect(button($alpha).getAttribute('aria-haspopup')).toBe('menu');
      expect(button($alpha).getAttribute('aria-expanded')).toBe('false');
      expect(button($beta).hasAttribute('aria-haspopup')).toBe(false);
      expect(button($beta).hasAttribute('aria-expanded')).toBe(false);
      $alpha.openSubMenu();
      await settle();
      expect(button($alpha).getAttribute('aria-expanded')).toBe('true');
    });

  });

  describe('hover', () => {

    it('should open a sub menu after the pointer rests on its item', async () => {
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER - 1);
      expect(subMenus().length).toBe(0);
      await vi.advanceTimersByTimeAsync(1);
      expect(subMenus().length).toBe(1);
      expect($alpha.isSubMenuOpen).toBe(true);
      expect(subMenus()[0].preventFocus).toBe(true);
    });

    it('should close the open sub menu when another item is hovered', async () => {
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      pointer(button($beta), 'pointermove');
      expect($alpha.isSubMenuOpen).toBe(true);
      await vi.advanceTimersByTimeAsync(HOVER);
      expect($alpha.isSubMenuOpen).toBe(false);
      expect(subMenus().length).toBe(0);
      expect(button($alpha).getAttribute('aria-expanded')).toBe('false');
    });

    it('should switch to the hovered item\'s sub menu, one open at a time', async () => {
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      pointer(button($gamma), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      await settle();
      expect($alpha.isSubMenuOpen).toBe(false);
      expect($gamma.isSubMenuOpen).toBe(true);
      expect(subMenus().length).toBe(1);
      expect(subMenus()[0].items[0].label).toBe('Gamma Deep');
    });

    it('should open sub menus of icon items too', async () => {
      pointer(button($delta), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      expect($delta.isSubMenuOpen).toBe(true);
      expect(button($delta).getAttribute('aria-expanded')).toBe('true');
    });

    it('should keep the sub menu when moving back to its item', async () => {
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      pointer(button($beta), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER - 50);
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER * 2);
      expect($alpha.isSubMenuOpen).toBe(true);
    });

    it('should keep the sub menu over a divider or the menu padding', async () => {
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      pointer($divider.$divider, 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER * 2);
      pointer($menu.$items, 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER * 2);
      expect($alpha.isSubMenuOpen).toBe(true);
    });

    it('should keep the sub menu when the pointer leaves the menu, even mid-switch', async () => {
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      pointer(button($beta), 'pointermove');
      // e.g. into the sub menu
      pointer($menu.$items, 'pointerleave');
      await vi.advanceTimersByTimeAsync(HOVER * 2);
      expect($alpha.isSubMenuOpen).toBe(true);
    });

    it('should not open a disabled item\'s sub menu, but close the open one', async () => {
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      pointer(button($locked), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      expect($alpha.isSubMenuOpen).toBe(false);
      expect($locked.isSubMenuOpen).toBe(false);
      expect(subMenus().length).toBe(0);
    });

    it('should ignore touch, which has no hover', async () => {
      pointer(button($alpha), 'pointermove', { pointerType: 'touch' });
      await vi.advanceTimersByTimeAsync(HOVER * 2);
      expect(subMenus().length).toBe(0);
    });

    it('should not restart the delay while the pointer moves within the item', async () => {
      pointer(button($alpha), 'pointermove', { clientX: 10, clientY: 10 });
      await vi.advanceTimersByTimeAsync(HOVER - 50);
      pointer(button($alpha), 'pointermove', { clientX: 20, clientY: 12 });
      await vi.advanceTimersByTimeAsync(50);
      expect($alpha.isSubMenuOpen).toBe(true);
    });

    it('should give focus back to the parent item when hover closes a focused sub menu', async () => {
      $menu.focus(0);
      key(button($alpha), 'ArrowRight');
      await settle();
      // Focus is in the sub menu
      expect(document.activeElement).toBe(subMenus()[0]);
      // A disabled item can't take focus, but closes the sub menu
      pointer(button($locked), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      expect(subMenus().length).toBe(0);
      expect(deepActive()).toBe(button($alpha));
    });

    it('should not open while the pointer only passes over', async () => {
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER / 2);
      pointer(button($beta), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER * 2);
      expect(subMenus().length).toBe(0);
    });

  });

  describe('safe triangle', () => {

    // Alpha's sub menu to the right: x 200-300, y 0-200
    async function openAlphaWithRect() {
      pointer(button($alpha), 'pointermove', { clientX: 100, clientY: 10 });
      await vi.advanceTimersByTimeAsync(HOVER);
      await settle();
      const overlay = subMenus()[0];
      vi.spyOn(overlay.$overlay, 'getBoundingClientRect').mockReturnValue({
        left: 200, right: 300, top: 0, bottom: 200, width: 100, height: 200, x: 200, y: 0,
      } as DOMRect);
      return overlay;
    }

    it('should wait longer while the pointer heads to the sub menu across other items', async () => {
      await openAlphaWithRect();
      // Down and right, toward the sub menu
      pointer(button($beta), 'pointermove', { clientX: 130, clientY: 30 });
      await vi.advanceTimersByTimeAsync(HOVER);
      expect($alpha.isSubMenuOpen).toBe(true);
      // Still heading there
      pointer(button($beta), 'pointermove', { clientX: 150, clientY: 45 });
      await vi.advanceTimersByTimeAsync(AIM - 1);
      expect($alpha.isSubMenuOpen).toBe(true);
      // Stopped on Beta: it takes over
      await vi.advanceTimersByTimeAsync(1);
      expect($alpha.isSubMenuOpen).toBe(false);
    });

    it('should switch at the normal delay when moving away from the sub menu', async () => {
      await openAlphaWithRect();
      // Straight down, away from the sub menu
      pointer(button($beta), 'pointermove', { clientX: 60, clientY: 40 });
      await vi.advanceTimersByTimeAsync(HOVER);
      expect($alpha.isSubMenuOpen).toBe(false);
    });

  });

  describe('focus follows the pointer', () => {

    it('should move focus to the hovered item when focus is in the menu', () => {
      $menu.focus(0);
      pointer(button($beta), 'pointermove');
      expect(deepActive()).toBe(button($beta));
      // Not onto dividers or disabled items
      pointer($divider.$divider, 'pointermove');
      pointer(button($locked), 'pointermove');
      expect(deepActive()).toBe(button($beta));
    });

    it('should not take focus from a field outside the menu', () => {
      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();
      pointer(button($beta), 'pointermove');
      expect(document.activeElement).toBe(input);
    });

    it('should not close a sub menu immediately when hover moves focus', async () => {
      $menu.focus(0);
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      pointer(button($beta), 'pointermove');
      expect(deepActive()).toBe(button($beta));
      expect($alpha.isSubMenuOpen).toBe(true);
    });

    it('should close a sub menu at once when the keyboard moves to another item', async () => {
      $menu.focus(0);
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      key(button($alpha), 'ArrowDown');
      expect(deepActive()).toBe(button($beta));
      expect($alpha.isSubMenuOpen).toBe(false);
    });

  });

  describe('click', () => {

    it('should open on a pointer click right away, leaving focus on the item', async () => {
      $menu.focus(0);
      click(button($alpha), 1);
      await settle();
      expect($alpha.isSubMenuOpen).toBe(true);
      expect(deepActive()).toBe(button($alpha));
    });

    it('should open and focus the first item on Enter / Space (click with detail 0)', async () => {
      $menu.focus(0);
      click(button($alpha), 0);
      await settle();
      const first = children(subMenus()[0].$menu)[0];
      expect(deepActive()).toBe(button(first));
    });

    it('should keep the sub menu open when its item is clicked again', async () => {
      click(button($alpha), 1);
      await settle();
      const overlay = subMenus()[0];
      click(button($alpha), 1);
      await settle();
      expect(subMenus()).toEqual([overlay]);
    });

    it('should move into an open sub menu on Enter', async () => {
      $menu.focus(0);
      pointer(button($alpha), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      await settle();
      click(button($alpha), 0);
      const first = children(subMenus()[0].$menu)[0];
      expect(deepActive()).toBe(button(first));
    });

  });

  describe('keyboard', () => {

    it('should open with ArrowRight and focus the first item', async () => {
      $menu.focus(0);
      key(button($alpha), 'ArrowRight');
      await settle();
      const first = children(subMenus()[0].$menu)[0];
      expect(deepActive()).toBe(button(first));
      expect(button($alpha).getAttribute('aria-expanded')).toBe('true');
    });

    it('should do nothing on ArrowRight without a sub menu', async () => {
      $menu.focus(1);
      key(button($beta), 'ArrowRight');
      await settle();
      expect(subMenus().length).toBe(0);
      expect(deepActive()).toBe(button($beta));
    });

    it('should close one level with ArrowLeft or Escape and focus the parent item', async () => {
      const close = vi.fn();
      $menu.addEventListener('close', close);
      for (const name of ['ArrowLeft', 'Escape']) {
        $menu.focus(0);
        key(button($alpha), 'ArrowRight');
        await settle();
        const first = children(subMenus()[0].$menu)[0];
        key(button(first), name);
        await settle();
        expect(subMenus().length).toBe(0);
        expect(deepActive()).toBe(button($alpha));
      }
      // The parent menu stays open
      expect(close).not.toHaveBeenCalled();
    });

    it('should not close a root menu on ArrowLeft', () => {
      const close = vi.fn();
      const collapse = vi.fn();
      $menu.addEventListener('close', close);
      $menu.addEventListener('collapse', collapse);
      $menu.focus(1);
      key(button($beta), 'ArrowLeft');
      expect(close).not.toHaveBeenCalled();
      expect(collapse).toHaveBeenCalledTimes(1);
    });

    it('should close the root menu with Escape from icon items too', () => {
      const close = vi.fn();
      $menu.addEventListener('close', close);
      key(button($delta), 'Escape');
      expect(close.mock.calls[0][0].detail).toEqual({ depth: 1 });
    });

    it('should go to the first and last item with Home and End', () => {
      $menu.focus(1);
      key(button($beta), 'End');
      expect(deepActive()).toBe(button($delta));
      key(button($delta), 'Home');
      expect(deepActive()).toBe(button($alpha));
    });

    it('should move to items by typing their label', async () => {
      $menu.focus(0);
      key(button($alpha), 'd');
      expect(deepActive()).toBe(button($delta));
      await vi.advanceTimersByTimeAsync(600);
      // Same letter again cycles
      key(button($delta), 'b');
      expect(deepActive()).toBe(button($beta));
      await vi.advanceTimersByTimeAsync(600);
      key(button($beta), 'g');
      key(button($gamma), 'a');
      expect(deepActive()).toBe(button($gamma));
      await vi.advanceTimersByTimeAsync(600);
      // Disabled items are skipped
      key(button($gamma), 'l');
      expect(deepActive()).toBe(button($gamma));
    });

    it('should focus a single-item menu', async () => {
      key(button($delta), 'ArrowRight');
      await settle();
      const only = children(subMenus()[0].$menu)[0];
      expect(deepActive()).toBe(button(only));
    });

  });

  describe('Tab', () => {

    function tab($el: HTMLElement) {
      const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, composed: true, cancelable: true });
      $el.dispatchEvent(e);
      return e;
    }

    it('should ask to close every menu without preventing Tab', () => {
      const close = vi.fn();
      $menu.addEventListener('close', close);
      const e = tab(button($beta));
      expect(close.mock.calls[0][0].detail).toEqual({ depth: -1, key: 'Tab' });
      expect(e.defaultPrevented).toBe(false);
    });

    it('should close every level during the keydown, from any depth', async () => {
      const close = vi.fn();
      $menu.addEventListener('close', close);
      key(button($gamma), 'ArrowRight');
      await settle();
      key(button(children(subMenus()[0].$menu)[0]), 'ArrowRight');
      await settle();
      const deepest = children(subMenus()[1].$menu)[0];
      const e = tab(button(deepest));
      // Synchronous: the browser's Tab runs right after this keydown
      expect(subMenus().length).toBe(0);
      expect(close).toHaveBeenCalledTimes(1);
      expect(close.mock.calls[0][0].detail).toEqual({ depth: -1, key: 'Tab' });
      expect(e.defaultPrevented).toBe(false);
      // The closed sub menus resolving later do not close again
      await settle();
      expect(close).toHaveBeenCalledTimes(1);
    });

  });

  describe('checked items', () => {

    it('should be plain menu items when checked is not set', () => {
      expect($beta.checked).toBeNull();
      expect(button($beta).getAttribute('role')).toBe('menuitem');
      expect(button($beta).hasAttribute('aria-checked')).toBe(false);
    });

    it('should announce checkable items as checked or not', () => {
      $beta.checked = false;
      expect(button($beta).getAttribute('role')).toBe('menuitemcheckbox');
      expect(button($beta).getAttribute('aria-checked')).toBe('false');
      $beta.checked = true;
      expect(button($beta).getAttribute('aria-checked')).toBe('true');
      expect(button($beta).classList.contains('checked')).toBe(true);
      $beta.checked = null;
      expect(button($beta).getAttribute('role')).toBe('menuitem');
      expect(button($beta).hasAttribute('aria-checked')).toBe(false);
      expect(button($beta).classList.contains('checked')).toBe(false);
    });

    it('should follow checked in the items data', () => {
      $menu.items[1].checked = true;
      expect(button($beta).getAttribute('role')).toBe('menuitemcheckbox');
      expect(button($beta).getAttribute('aria-checked')).toBe('true');
      $menu.items[1].checked = false;
      expect(button($beta).getAttribute('aria-checked')).toBe('false');
    });

    it('should announce checked icon items', async () => {
      await settle();
      $delta.checked = true;
      expect(button($delta).getAttribute('role')).toBe('menuitemcheckbox');
      expect(button($delta).getAttribute('aria-checked')).toBe('true');
    });

    it('should announce radio items as one choice of a group', async () => {
      $beta.checked = true;
      $beta.radio = true;
      expect(button($beta).getAttribute('role')).toBe('menuitemradio');
      expect(button($beta).getAttribute('aria-checked')).toBe('true');
      expect(button($beta).classList.contains('radio')).toBe(true);
      $beta.radio = false;
      expect(button($beta).getAttribute('role')).toBe('menuitemcheckbox');
      expect(button($beta).classList.contains('radio')).toBe(false);
      // From the items data, and on icon items
      $menu.items[4].checked = false;
      $menu.items[4].radio = true;
      await settle();
      expect(button($delta).getAttribute('role')).toBe('menuitemradio');
      expect(button($delta).getAttribute('aria-checked')).toBe('false');
    });

    it('should keep radio items without checked as plain items', () => {
      $beta.radio = true;
      expect(button($beta).getAttribute('role')).toBe('menuitem');
      expect(button($beta).hasAttribute('aria-checked')).toBe(false);
    });

    it('should read checked from attribute-style strings', () => {
      $beta.checked = 'false';
      expect(button($beta).getAttribute('aria-checked')).toBe('false');
      $beta.checked = '';
      expect(button($beta).getAttribute('aria-checked')).toBe('true');
    });

  });

  describe('radio selection', () => {

    let items: any[];

    beforeEach(() => {
      $menu.items = [
        { label: 'Left', value: 'left', radio: true, checked: true, type: PgMenuItem },
        { label: 'Center', value: 'center', radio: true, checked: false, type: PgMenuItem },
        { label: 'Right', value: 'right', radio: true, checked: false, type: PgMenuItem },
        { type: PgMenuDivider },
        { label: 'Small', value: 'small', radio: true, checked: true, type: PgMenuItem },
        { label: 'Large', value: 'large', radio: true, checked: false, type: PgMenuItem },
        { label: 'Plain', value: 'plain', type: PgMenuItem },
        { label: 'Bold', value: 'bold', checked: false, type: PgMenuItem },
        { label: 'Size', type: PgMenuItem, items: [
          { label: 'One', value: 1, radio: true, checked: true, type: PgMenuItem },
          { label: 'Two', value: 2, radio: true, checked: false, type: PgMenuItem },
        ] },
      ];
      items = children($menu);
    });

    const checkedStates = (from: number, to: number) => {
      return items.slice(from, to + 1).map(($item) => button($item).getAttribute('aria-checked'));
    };

    it('should check the selected radio item and uncheck the rest of its group', () => {
      let checkedAtSelect: boolean | null = null;
      $menu.addEventListener('select', (e: any) => {
        checkedAtSelect = e.detail.item.checked;
      });
      click(button(items[1]), 1);
      expect(checkedStates(0, 2)).toEqual(['false', 'true', 'false']);
      expect($menu.items.slice(0, 3).map((item) => item.checked)).toEqual([false, true, false]);
      // Already checked when select is dispatched
      expect(checkedAtSelect).toBe(true);
      // The group after the divider is its own
      expect(checkedStates(4, 5)).toEqual(['true', 'false']);
    });

    it('should end a group at a non-radio item', () => {
      click(button(items[5]), 1);
      expect(checkedStates(4, 5)).toEqual(['false', 'true']);
      expect(checkedStates(0, 2)).toEqual(['true', 'false', 'false']);
    });

    it('should keep a checked radio item checked when selected again', () => {
      click(button(items[0]), 1);
      expect(checkedStates(0, 2)).toEqual(['true', 'false', 'false']);
    });

    it('should leave checkbox and plain items alone', () => {
      click(button(items[7]), 1);
      click(button(items[6]), 1);
      expect(button(items[7]).getAttribute('aria-checked')).toBe('false');
      expect(button(items[6]).hasAttribute('aria-checked')).toBe(false);
      expect(checkedStates(0, 2)).toEqual(['true', 'false', 'false']);
    });

    it('should check radio items in a sub menu and keep them checked when it reopens', async () => {
      const select = vi.fn();
      $menu.addEventListener('select', select);
      key(button(items[8]), 'ArrowRight');
      await settle();
      click(button(children(subMenus()[0].$menu)[1]), 1);
      await settle();
      expect(select.mock.calls[0][0].detail.item.checked).toBe(true);
      expect($menu.items[8].items.map((item) => item.checked)).toEqual([false, true]);
      key(button(items[8]), 'ArrowRight');
      await settle();
      const reopened = children(subMenus()[0].$menu);
      expect(reopened.map(($item) => button($item).getAttribute('aria-checked'))).toEqual(['false', 'true']);
    });

  });

  describe('selecting and closing', () => {

    it('should select from a sub menu with the indexes of each level', async () => {
      const select = vi.fn();
      $menu.addEventListener('select', select);
      key(button($alpha), 'ArrowRight');
      await settle();
      const second = children(subMenus()[0].$menu)[1];
      click(button(second), 1);
      await settle();
      expect(select).toHaveBeenCalledTimes(1);
      expect(select.mock.calls[0][0].detail.indexes).toEqual([1, 0]);
      expect(select.mock.calls[0][0].detail.item.value).toBe('a2');
      expect(subMenus().length).toBe(0);
    });

    it('should nest sub menus and close every level from the root', async () => {
      key(button($gamma), 'ArrowRight');
      await settle();
      const deep = children(subMenus()[0].$menu)[0];
      key(button(deep), 'ArrowRight');
      await settle();
      expect(subMenus().length).toBe(2);
      // Hovering another root item closes both levels
      pointer(button($beta), 'pointermove');
      await vi.advanceTimersByTimeAsync(HOVER);
      expect(subMenus().length).toBe(0);
      expect($gamma.isSubMenuOpen).toBe(false);
    });

    it('should select from the deepest level', async () => {
      const select = vi.fn();
      $menu.addEventListener('select', select);
      key(button($gamma), 'ArrowRight');
      await settle();
      key(button(children(subMenus()[0].$menu)[0]), 'ArrowRight');
      await settle();
      click(button(children(subMenus()[1].$menu)[0]), 1);
      await settle();
      expect(select.mock.calls[0][0].detail.indexes).toEqual([0, 0, 3]);
      expect(select.mock.calls[0][0].detail.item.value).toBe('deep');
      expect(subMenus().length).toBe(0);
    });

    it('should close quietly on a click elsewhere', async () => {
      const close = vi.fn();
      $menu.addEventListener('close', close);
      click(button($alpha), 1);
      await settle();
      const overlay = subMenus()[0];
      const toggle = new Event('toggle') as any;
      toggle.newState = 'closed';
      overlay.$overlay.dispatchEvent(toggle);
      await settle();
      expect(subMenus().length).toBe(0);
      expect($alpha.isSubMenuOpen).toBe(false);
      expect(button($alpha).getAttribute('aria-expanded')).toBe('false');
      expect(close).not.toHaveBeenCalled();
    });

    it('should stay open when pressing its own parent item dismisses it', async () => {
      click(button($alpha), 1);
      await settle();
      const overlay = subMenus()[0];
      pointer(button($alpha), 'pointerdown');
      const toggle = new Event('toggle') as any;
      toggle.newState = 'closed';
      overlay.$overlay.dispatchEvent(toggle);
      await settle();
      expect(subMenus()).toEqual([overlay]);
      expect($alpha.isSubMenuOpen).toBe(true);
    });

    it('should close its sub menus when the menu is removed', async () => {
      key(button($alpha), 'ArrowRight');
      await settle();
      $menu.remove();
      await settle();
      expect(subMenus().length).toBe(0);
    });

    it('should not open a sub menu closed before it connected', async () => {
      $alpha.openSubMenu();
      $alpha.closeSubMenu();
      await settle();
      expect(subMenus().length).toBe(0);
      expect($alpha.isSubMenuOpen).toBe(false);
    });

  });

});
