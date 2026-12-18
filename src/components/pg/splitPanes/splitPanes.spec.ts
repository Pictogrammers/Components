import { selectComponent } from '@pictogrammers/element';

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
