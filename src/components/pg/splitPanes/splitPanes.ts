import { Component, Prop, Part, normalizeString } from '@pictogrammers/element';
import '../pane/pane';
import type PgPane from '../pane/pane';
import './partials/divider';
import type PgPartialDivider from './partials/divider';

import template from './splitPanes.html';
import style from './splitPanes.css';

function remToPx(rem: number): number {
  const fontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return rem * (fontSize || 16);
}

function pxToRem(px: number): number {
  const fontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return px / (fontSize || 16);
}

// Where a floating pane is, in px from the viewport's top left.
type FloatRect = { left: number; top: number; width: number; height: number };

// Room left around a pane popped out of a narrow or short space.
const FLOAT_OFFSET = 1;
// A pane popped out before it was laid out (ex: `floating` set in markup).
const FLOAT_DEFAULT = { left: 4, top: 4, width: 20, height: 16 };
// The most of the viewport a popped out pane starts at.
const FLOAT_MAX = 0.8;

function viewport() {
  return {
    width: document.documentElement.clientWidth || window.innerWidth,
    height: document.documentElement.clientHeight || window.innerHeight,
  };
}

/**
 * Keep a floating pane on screen: as big as the viewport at most, moved
 * back inside it.
 */
function clampRect(rect: FloatRect): FloatRect {
  const { width: vw, height: vh } = viewport();
  const width = vw > 0 ? Math.min(rect.width, vw) : rect.width;
  const height = vh > 0 ? Math.min(rect.height, vh) : rect.height;
  return {
    width,
    height,
    left: Math.max(0, vw > 0 ? Math.min(rect.left, vw - width) : rect.left),
    top: Math.max(0, vh > 0 ? Math.min(rect.top, vh - height) : rect.top),
  };
}

function supportsPopover(pane: HTMLElement) {
  return typeof pane.showPopover === 'function';
}

@Component({
  selector: 'pg-split-panes',
  style,
  template
})
export default class PgSplitPanes extends HTMLElement {

  @Prop(normalizeString) direction: string = 'vertical';

  @Part() $slot: HTMLSlotElement;

  #panes: PgPane[] = [];
  // The divider rendered before each pane but the first.
  #dividerBefore = new Map<PgPane, PgPartialDivider>();
  // Panes whose float events are handled.
  #wired = new WeakSet<PgPane>();
  // Where each pane last floated, to pop it out there again.
  #floatRects = new WeakMap<PgPane, FloatRect>();

  connectedCallback() {
    this.$slot.addEventListener('slotchange', this.#handleSlotChange.bind(this));
    this.addEventListener('hidechange', this.#handleHideChange.bind(this));
    this.addEventListener('labelchange', this.#handleLabelChange.bind(this));
    this.addEventListener('floatingchange', this.#handleFloatingChange.bind(this));
    window.addEventListener('resize', this.#handleWindowResize);
  }

  disconnectedCallback() {
    window.removeEventListener('resize', this.#handleWindowResize);
  }

  render(changes: any) {
    if (changes.direction) {
      this.classList.toggle('horizontal', this.direction === 'horizontal');
      for (const divider of this.#dividers()) {
        divider.direction = this.direction;
      }
    }
  }

  #dividers(): PgPartialDivider[] {
    return Array.from(this.querySelectorAll(':scope > pg-partial-divider')) as PgPartialDivider[];
  }

  #handleSlotChange() {
    const panes = this.$slot.assignedElements().filter(
      (el) => el.tagName === 'PG-PANE'
    ) as PgPane[];

    const unchanged = panes.length === this.#panes.length
      && panes.every((pane, i) => pane === this.#panes[i]);
    if (unchanged) {
      return;
    }
    // A pane moved elsewhere doesn't float over this one's page.
    for (const pane of this.#panes) {
      if (!panes.includes(pane)) {
        this.#unfloat(pane);
      }
    }
    this.#panes = panes;
    for (const pane of panes) {
      this.#wirePane(pane);
      // `floating` set before the pane was slotted.
      if (pane.floating && !pane.classList.contains('floating')) {
        this.#float(pane);
      }
    }

    for (const divider of this.#dividers()) {
      divider.remove();
    }
    this.#dividerBefore.clear();

    panes.forEach((pane, i) => {
      if (i === 0) {
        return;
      }
      const divider = document.createElement('pg-partial-divider') as PgPartialDivider;
      divider.direction = this.direction;
      divider.label = this.#dividerLabel(pane);
      this.insertBefore(divider, pane);
      this.#dividerBefore.set(pane, divider);
      this.#wireDivider(divider, pane);
    });
    this.#syncDividers();
  }

  #handleHideChange(e: Event) {
    // Also bubbles up from panes of nested pg-split-panes.
    if (this.#panes.includes(e.target as PgPane)) {
      this.#syncDividers();
    }
  }

  #handleLabelChange(e: Event) {
    // Also bubbles up from panes of nested pg-split-panes.
    const pane = e.target as PgPane;
    const divider = this.#dividerBefore.get(pane);
    if (divider) {
      divider.label = this.#dividerLabel(pane);
    }
  }

  /**
   * A divider shows the label of the pane after it, unless that pane's
   * header (`popout`) shows it.
   */
  #dividerLabel(pane: PgPane) {
    return pane.popout ? '' : pane.label;
  }

  #handleFloatingChange(e: Event) {
    // Also bubbles up from panes of nested pg-split-panes.
    const pane = e.target as PgPane;
    if (!this.#panes.includes(pane)) { return; }
    if (pane.floating) {
      this.#float(pane);
    } else {
      this.#dock(pane);
    }
  }

  /**
   * A pane in the layout: not hidden, and not floating.
   */
  #docked(pane: PgPane) {
    return !pane.hide && !pane.floating;
  }

  /**
   * Dividers only sit between panes in the layout: one is hidden with the
   * pane after it, or when every pane before it is hidden or floating.
   */
  #syncDividers() {
    let visibleBefore = false;
    for (const pane of this.#panes) {
      const divider = this.#dividerBefore.get(pane);
      if (divider) {
        divider.classList.toggle('hide', !this.#docked(pane) || !visibleBefore);
      }
      if (this.#docked(pane)) {
        visibleBefore = true;
      }
    }
  }

  /**
   * The nearest pane in the layout before this one, which its divider
   * resizes.
   */
  #visiblePaneBefore(pane: PgPane): PgPane | undefined {
    const index = this.#panes.indexOf(pane);
    return this.#panes.slice(0, index).reverse().find((p) => this.#docked(p));
  }

  // Floating

  /**
   * Pop a pane out over the page, where it last floated or just off where
   * it sat in the layout. The other panes take its space.
   */
  #float(pane: PgPane) {
    if (pane.classList.contains('floating')) { return; }
    // Measured before it leaves the layout.
    const rect = this.#floatRects.get(pane) ?? this.#startRect(pane.getBoundingClientRect());
    pane.classList.add('floating');
    this.#place(pane, rect);
    if (supportsPopover(pane)) {
      // Only while floating: a closed popover isn't shown at all.
      pane.setAttribute('popover', 'manual');
      try {
        pane.showPopover();
      } catch {
        // Not connected yet: shown over the page by its z-index instead.
      }
    }
    this.#syncDividers();
  }

  /**
   * Put a floating pane back in the layout, remembering where it was.
   */
  #dock(pane: PgPane) {
    if (!pane.classList.contains('floating')) { return; }
    const { left, top, width, height } = pane.getBoundingClientRect();
    if (width > 0 && height > 0) {
      this.#floatRects.set(pane, { left, top, width, height });
    }
    this.#unfloat(pane);
    this.#syncDividers();
  }

  /**
   * Clear what floating a pane set.
   */
  #unfloat(pane: PgPane) {
    if (!pane.classList.contains('floating')) { return; }
    if (pane.hasAttribute('popover')) {
      try {
        pane.hidePopover();
      } catch {
        // Already hidden.
      }
      pane.removeAttribute('popover');
    }
    pane.classList.remove('floating');
    for (const property of ['left', 'top', 'width', 'height']) {
      pane.style.removeProperty(property);
    }
  }

  /**
   * Where a pane first floats: offset from where it sat, so it reads as
   * popped out, at most most of the viewport.
   */
  #startRect(docked: DOMRect): FloatRect {
    const rem = remToPx(1);
    if (docked.width < 1 || docked.height < 1) {
      return clampRect({
        left: FLOAT_DEFAULT.left * rem,
        top: FLOAT_DEFAULT.top * rem,
        width: FLOAT_DEFAULT.width * rem,
        height: FLOAT_DEFAULT.height * rem,
      });
    }
    const { width: vw, height: vh } = viewport();
    return clampRect({
      left: docked.left + FLOAT_OFFSET * rem,
      top: docked.top + FLOAT_OFFSET * rem,
      width: Math.min(docked.width, vw * FLOAT_MAX),
      height: Math.min(docked.height, vh * FLOAT_MAX),
    });
  }

  #place(pane: PgPane, rect: FloatRect) {
    const { left, top, width, height } = clampRect(rect);
    pane.style.left = `${left}px`;
    pane.style.top = `${top}px`;
    pane.style.width = `${width}px`;
    pane.style.height = `${height}px`;
  }

  /**
   * Move a floating pane by dragging its header.
   */
  #wirePane(pane: PgPane) {
    if (this.#wired.has(pane)) { return; }
    this.#wired.add(pane);
    let start: FloatRect | null = null;
    pane.addEventListener('floatdragstart', () => {
      if (!this.#panes.includes(pane) || !pane.classList.contains('floating')) { return; }
      const { left, top, width, height } = pane.getBoundingClientRect();
      start = { left, top, width, height };
    });
    pane.addEventListener('floatdrag', (e: any) => {
      if (!start) { return; }
      this.#place(pane, { ...start, left: start.left + e.detail.dx, top: start.top + e.detail.dy });
    });
    pane.addEventListener('floatdragend', () => {
      start = null;
    });
  }

  /**
   * Keep floating panes on screen as the window shrinks.
   */
  #handleWindowResize = () => {
    for (const pane of this.#panes) {
      if (!pane.classList.contains('floating')) { continue; }
      const { left, top, width, height } = pane.getBoundingClientRect();
      this.#place(pane, { left, top, width, height });
    }
  };

  #wireDivider(divider: PgPartialDivider, after: PgPane) {
    let before: PgPane | undefined;
    let startBefore = 0;
    let startAfter = 0;

    divider.addEventListener('dragstart', () => {
      before = this.#visiblePaneBefore(after);
      if (!before) { return; }
      const horizontal = this.direction === 'horizontal';
      const beforeRect = before.getBoundingClientRect();
      const afterRect = after.getBoundingClientRect();
      startBefore = horizontal ? beforeRect.width : beforeRect.height;
      startAfter = horizontal ? afterRect.width : afterRect.height;
    });

    divider.addEventListener('drag', (e: any) => {
      if (!before) { return; }
      const horizontal = this.direction === 'horizontal';
      const delta = horizontal ? e.detail.dx : e.detail.dy;
      const beforeMin = remToPx(before.minSize);
      const afterMin = remToPx(after.minSize);

      let beforePx = startBefore + delta;
      let afterPx = startAfter - delta;

      if (beforePx < beforeMin) {
        afterPx -= beforeMin - beforePx;
        beforePx = beforeMin;
      }
      if (afterPx < afterMin) {
        beforePx -= afterMin - afterPx;
        afterPx = afterMin;
      }
      beforePx = Math.max(beforePx, beforeMin);
      afterPx = Math.max(afterPx, afterMin);

      before.size = pxToRem(beforePx);
      after.size = pxToRem(afterPx);
    });
  }
}
