import { selectComponent, selectPart } from '@pictogrammers/element';

import './splitPanes';
import PgSplitPanes from './splitPanes';
import PgPane from '../pane/pane';

const PG_SPLIT_PANES = 'pg-split-panes';

function nextSlotChange() {
  return new Promise((resolve) => setTimeout(resolve));
}

function dividers(component: HTMLElement) {
  return Array.from(component.querySelectorAll(':scope > pg-partial-divider'));
}

function shownDividers(component: HTMLElement) {
  return dividers(component).filter((divider) => !divider.classList.contains('hide'));
}

describe('pg-split-panes', () => {

  let panes: PgPane[];

  beforeEach(async () => {
    const c = document.createElement(PG_SPLIT_PANES);
    panes = [0, 1, 2].map(() => document.createElement('pg-pane') as PgPane);
    c.append(...panes);
    document.body.appendChild(c);
    await nextSlotChange();
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_SPLIT_PANES)).toBeDefined();
  });

  it('should render a divider before every pane but the first', () => {
    const component = selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
    expect(dividers(component).length).toBe(2);
    expect(shownDividers(component).length).toBe(2);
  });

  it('should hide the divider before a hidden pane', () => {
    const component = selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
    panes[2].hide = true;
    expect(shownDividers(component)).toEqual([panes[1].previousElementSibling]);
    panes[2].hide = false;
    expect(shownDividers(component).length).toBe(2);
  });

  it('should hide the divider after hidden leading panes', () => {
    const component = selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
    panes[0].hide = true;
    expect(shownDividers(component)).toEqual([panes[2].previousElementSibling]);
    panes[1].hide = true;
    expect(shownDividers(component).length).toBe(0);
  });

  it('should keep one divider around a hidden middle pane', () => {
    const component = selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
    panes[1].hide = true;
    expect(shownDividers(component)).toEqual([panes[2].previousElementSibling]);
  });

  it('should label a divider with the pane after it, unless that pane has a header', async () => {
    const c = document.createElement(PG_SPLIT_PANES);
    const [first, second, third] = [0, 1, 2].map(() => document.createElement('pg-pane') as PgPane);
    second.label = 'Layers';
    second.popout = true;
    third.label = 'Details';
    c.append(first, second, third);
    document.body.appendChild(c);
    await nextSlotChange();
    const label = (pane: PgPane) => {
      const $label = selectPart<HTMLElement>(pane.previousElementSibling as HTMLElement, 'label');
      return $label.classList.contains('hide') ? null : $label.textContent;
    };
    // The popout pane's header shows its label instead.
    expect(label(second)).toBeNull();
    expect(label(third)).toBe('Details');

    second.popout = false;
    expect(label(second)).toBe('Layers');
    third.popout = true;
    expect(label(third)).toBeNull();
    third.popout = false;
    third.label = 'Info';
    expect(label(third)).toBe('Info');
  });

  describe('floating panes', () => {
    const proto = HTMLElement.prototype as any;
    const hadPopover = 'showPopover' in proto;
    let shown: Set<HTMLElement>;

    beforeEach(() => {
      // jsdom has no popover API.
      shown = new Set();
      if (!hadPopover) {
        proto.showPopover = function (this: HTMLElement) { shown.add(this); };
        proto.hidePopover = function (this: HTMLElement) { shown.delete(this); };
      }
      // A 1000 x 800 viewport.
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      if (!hadPopover) {
        delete proto.showPopover;
        delete proto.hidePopover;
      }
    });

    function rect(pane: HTMLElement, left: number, top: number, width: number, height: number) {
      vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue({
        left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON() {},
      } as DOMRect);
    }

    function placed(pane: HTMLElement) {
      const { left, top, width, height } = pane.style;
      return { left, top, width, height };
    }

    it('should pop a pane out over the page, just off where it sat', () => {
      const component = selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
      rect(panes[1], 0, 100, 300, 200);
      panes[1].floating = true;
      expect(panes[1].classList.contains('floating')).toBe(true);
      // Offset by 1rem (16px) from where it sat.
      expect(placed(panes[1])).toEqual({ left: '16px', top: '116px', width: '300px', height: '200px' });
      if (!hadPopover) {
        expect(panes[1].getAttribute('popover')).toBe('manual');
        expect(shown.has(panes[1])).toBe(true);
      }
      // Out of the layout: its divider goes, the next one stays.
      expect(shownDividers(component)).toEqual([panes[2].previousElementSibling]);
    });

    it('should put a pane back when it closes, and pop it out where it last floated', () => {
      const component = selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
      rect(panes[2], 0, 100, 300, 200);
      panes[2].floating = true;
      // Moved and resized while floating.
      rect(panes[2], 400, 300, 250, 150);
      selectPart<HTMLButtonElement>(panes[2], 'popout').click();
      expect(panes[2].floating).toBe(false);
      expect(panes[2].classList.contains('floating')).toBe(false);
      expect(panes[2].hasAttribute('popover')).toBe(false);
      expect(placed(panes[2])).toEqual({ left: '', top: '', width: '', height: '' });
      expect(shownDividers(component).length).toBe(2);
      if (!hadPopover) {
        expect(shown.has(panes[2])).toBe(false);
      }

      panes[2].floating = true;
      expect(placed(panes[2])).toEqual({ left: '400px', top: '300px', width: '250px', height: '150px' });
    });

    it('should start a pane popped out of a large space smaller than the viewport', () => {
      selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
      rect(panes[0], 0, 0, 1000, 800);
      panes[0].floating = true;
      // 80% of the viewport, kept on screen.
      expect(placed(panes[0])).toEqual({ left: '16px', top: '16px', width: '800px', height: '640px' });
    });

    it('should move a floating pane by its header, keeping it on screen', () => {
      selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
      rect(panes[1], 0, 100, 300, 200);
      panes[1].floating = true;
      rect(panes[1], 16, 116, 300, 200);
      panes[1].dispatchEvent(new CustomEvent('floatdragstart'));
      panes[1].dispatchEvent(new CustomEvent('floatdrag', { detail: { dx: 100, dy: 50 } }));
      expect(placed(panes[1])).toEqual({ left: '116px', top: '166px', width: '300px', height: '200px' });
      panes[1].dispatchEvent(new CustomEvent('floatdrag', { detail: { dx: 5000, dy: -5000 } }));
      expect(placed(panes[1])).toEqual({ left: '700px', top: '0px', width: '300px', height: '200px' });
      panes[1].dispatchEvent(new CustomEvent('floatdragend'));
      // Drags after it ended are ignored.
      panes[1].dispatchEvent(new CustomEvent('floatdrag', { detail: { dx: 0, dy: 0 } }));
      expect(placed(panes[1]).left).toBe('700px');
    });

    it('should keep floating panes on screen when the window shrinks', () => {
      selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
      rect(panes[1], 0, 100, 300, 200);
      panes[1].floating = true;
      rect(panes[1], 600, 500, 300, 200);
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(500);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(400);
      window.dispatchEvent(new Event('resize'));
      expect(placed(panes[1])).toEqual({ left: '200px', top: '200px', width: '300px', height: '200px' });
    });

    it('should resize the panes either side of a floating pane from the divider after it', () => {
      selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
      rect(panes[0], 0, 0, 300, 100);
      rect(panes[2], 0, 300, 300, 100);
      panes[1].floating = true;
      const divider = panes[2].previousElementSibling!;
      divider.dispatchEvent(new CustomEvent('dragstart'));
      divider.dispatchEvent(new CustomEvent('drag', { detail: { dx: 0, dy: 32 } }));
      // 100 + 32 px and 100 - 32 px, in rem.
      expect(panes[0].size).toBe(8.25);
      expect(panes[2].size).toBe(4.25);
      expect(panes[1].size).toBe(0);
    });

    it('should float a pane set floating before it was slotted', async () => {
      const c = document.createElement(PG_SPLIT_PANES);
      const first = document.createElement('pg-pane') as PgPane;
      const second = document.createElement('pg-pane') as PgPane;
      second.floating = true;
      c.append(first, second);
      document.body.appendChild(c);
      await nextSlotChange();
      expect(second.classList.contains('floating')).toBe(true);
      // Not laid out yet: a default place and size, 4rem in.
      expect(placed(second)).toEqual({ left: '64px', top: '64px', width: '320px', height: '256px' });
      expect(shownDividers(c).length).toBe(0);
    });

    it('should stop floating a pane moved out of it', async () => {
      const component = selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
      rect(panes[2], 0, 100, 300, 200);
      panes[2].floating = true;
      document.body.appendChild(panes[2]);
      await nextSlotChange();
      expect(panes[2].classList.contains('floating')).toBe(false);
      expect(panes[2].hasAttribute('popover')).toBe(false);
      expect(dividers(component).length).toBe(1);
    });

    it('should ignore panes of a nested pg-split-panes', async () => {
      const component = selectComponent<PgSplitPanes>(PG_SPLIT_PANES);
      const nested = document.createElement(PG_SPLIT_PANES);
      const inner = [0, 1].map(() => document.createElement('pg-pane') as PgPane);
      nested.append(...inner);
      panes[0].appendChild(nested);
      await nextSlotChange();
      inner[1].floating = true;
      // Floated by its own pg-split-panes only.
      expect(inner[1].classList.contains('floating')).toBe(true);
      expect(shownDividers(component).length).toBe(2);
      expect(shownDividers(nested).length).toBe(0);
    });
  });

  it('should apply hide set before the panes were slotted', async () => {
    const c = document.createElement(PG_SPLIT_PANES);
    const first = document.createElement('pg-pane') as PgPane;
    const second = document.createElement('pg-pane') as PgPane;
    second.hide = true;
    c.append(first, second);
    document.body.appendChild(c);
    await nextSlotChange();
    expect(shownDividers(c).length).toBe(0);
  });

});
