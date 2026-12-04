import { Component, Prop, Part, forEach } from '@pictogrammers/element';

import template from './node.html';
import style from './node.css';
import PgNodeResize from '../nodeResize/nodeResize';
import PgNodeOutput from '../nodeOutput/nodeOutput';

const ANCHOR_NAME = '--node-resize-anchor';

@Component({
  selector: 'pg-node',
  style,
  template,
})
export default class PgNode extends HTMLElement {
  @Prop() x: number = 0;
  @Prop() y: number = 0;
  @Prop() width: number = 12;
  @Prop() height: number = 3;
  // The node type's declared width; nodes cannot be resized below it.
  @Prop() minWidth: number = 6;
  @Prop() itemId: number = 0;
  @Prop() label: string = '';
  @Prop() fields: any = [];
  @Prop() outputs: any = [];
  @Prop() debug: boolean = false;
  // The debug run stopped here with an error
  @Prop() failed: boolean = false;
  // Pause play() before running this node
  @Prop() breakpoint: boolean = false;
  @Prop() editors: any = [];

  @Part() $node: HTMLDivElement;
  @Part() $items: HTMLDivElement;
  @Part() $outputs: HTMLDivElement;
  @Part() $header: HTMLDivElement;
  @Part() $label: HTMLSpanElement;
  @Part() $breakpoint: HTMLButtonElement;

  connectedCallback() {
    // The height synced from the item (a persisted resize) is recomputed
    // below as the intrinsic minimum; keep the larger of the two.
    const requestedHeight = this.height;
    this.height = 2;
    forEach({
      container: this.$items,
      items: this.fields,
      type: (item) => {
        const comp = this.editors.find(x => x.type === item.type);
        if (!comp) {
          throw new Error(`"${item.name}" missing in editors array.`);
        }
        return comp;
      },
      create: ($item: any, item) => {
        this.height += $item.height;
        this.#fieldHeights.set(item.itemKey, $item.height);
        $item.addEventListener('input', (e: any) => {
          this.#dispatchArg('input', item.itemKey, e.detail.value);
        });
        $item.addEventListener('change', (e: any) => {
          // Editors can grow or shrink on change (e.g. TextArray rows);
          // reflow first so change listeners see the final geometry.
          this.#syncFieldHeight(item.itemKey, $item);
          this.#dispatchArg('change', item.itemKey, e.detail.value);
        });
        // Editor events don't compose past this shadow root; proxy the
        // Link editor's events up for pg-nodes.
        $item.addEventListener('nodepulse', (e: any) => {
          this.dispatchEvent(new CustomEvent('nodepulse', { detail: e.detail }));
        });
        $item.addEventListener('nodeselection', (e: any) => {
          this.dispatchEvent(new CustomEvent('nodeselection', { detail: e.detail }));
        });
      },
    });

    forEach({
      container: this.$outputs,
      items: this.outputs,
      type: (item) => {
        return item.key === 'then' ? null : PgNodeOutput;
      },
      create: ($item: PgNodeOutput, _item) => {
        this.height += $item.height;
      },
      connect: ($item: any, item) => {
        let height = 0;
        this.#fieldHeights.forEach((value) => {
          height += value;
        });
        const index = Array.from(this.$outputs.children).indexOf($item);
        this.#registerOutputPin(item.key, item.label, ((height + index + 2) * 16) + 5);
      },
    });
    this.#intrinsicHeight = this.height;
    if (requestedHeight > this.height) {
      this.height = requestedHeight;
    }
    this.$breakpoint.addEventListener('click', () => {
      this.breakpoint = !this.breakpoint;
      this.dispatchEvent(new CustomEvent('breakpoint', {
        detail: {
          nodeId: this.itemId,
          breakpoint: this.breakpoint,
        }
      }));
    });
    this.$node.addEventListener('pointerover', this.#handlePointerOver.bind(this));
    // Leaving the node or its resize overlay (a shadow child) hides the handles.
    // Pointer capture keeps this from firing mid-drag.
    this.addEventListener('pointerleave', this.#handlePointerOut.bind(this));
    this.$node.addEventListener('animationend', (e: AnimationEvent) => {
      if (e.animationName === 'pg-node-pulse') {
        this.$node.classList.remove('pulse');
      }
    });
  }

  // Editor heights are cached by field key so a change event only triggers a
  // reflow (node height + output pin offsets) when a height actually changed.
  #fieldHeights = new Map<string, number>();
  #intrinsicHeight = 2;
  #syncFieldHeight(key: string, $item: any) {
    const previous = this.#fieldHeights.get(key) ?? 0;
    if ($item.height === previous) return;
    this.#fieldHeights.set(key, $item.height);
    // Auto-sized nodes track their content; manually resized nodes only grow
    // when the content no longer fits.
    const wasAuto = this.height === this.#intrinsicHeight;
    this.#intrinsicHeight += $item.height - previous;
    this.height = wasAuto ? this.#intrinsicHeight : Math.max(this.height, this.#intrinsicHeight);
    this.#registerOutputPins();
  }

  #dispatchArg(type: 'input' | 'change', key: string, value: any) {
    this.dispatchEvent(new CustomEvent(type, {
      detail: {
        type: 'arg',
        id: this.itemId,
        key,
        value,
      }
    }));
  }

  #registerOutputPin(key: string, label: string, offset: number) {
    this.dispatchEvent(new CustomEvent('registernodeoutput', {
      detail: {
        node: this.itemId,
        key,
        label,
        offset,
      }
    }));
  }

  // Re-measures every rendered output row. 'then' outputs render no row
  // (their pin stays on the header line), so the DOM index advances only
  // for outputs that produced an element.
  #registerOutputPins() {
    const top = this.$node.getBoundingClientRect().top;
    let domIndex = 0;
    this.outputs.forEach((output: any) => {
      if (output.key === 'then') return;
      const $output = this.$outputs.children[domIndex++];
      if (!$output) return;
      this.#registerOutputPin(output.key, output.label, $output.getBoundingClientRect().top - top + 9);
    });
  }

  render(changes: any) {
    if (changes.outputs) {
      this.outputs.forEach(({ key, label }: any) => {
        this.dispatchEvent(new CustomEvent('registernode', {
          detail: {
            node: this.itemId,
            key,
            label,
          }
        }));
      });
    }
    if (changes.label) {
      this.$label.textContent = this.label;
    }
    if (changes.breakpoint) {
      this.$breakpoint.setAttribute('aria-pressed', `${this.breakpoint === true}`);
    }
    if (changes.x) {
      this.style.setProperty('left', `${this.x}rem`);
    }
    if (changes.y) {
      this.style.setProperty('top', `${this.y}rem`);
    }
    if (changes.width) {
      this.style.setProperty('--pg-node-width', `${this.width}rem`);
    }
    if (changes.height) {
      this.style.setProperty('--pg-node-height', `${this.height}rem`);
    }
    if (changes.debug) {
      this.$node.classList.toggle('debug', this.debug);
    }
    if (changes.failed) {
      this.$node.classList.toggle('failed', this.failed);
    }
    if (this.#resizeElement) {
      if (changes.x) this.#resizeElement.x = this.x;
      if (changes.y) this.#resizeElement.y = this.y;
      if (changes.width) this.#resizeElement.width = this.width;
      if (changes.height) this.#resizeElement.height = this.height;
    }
  }

  #handleSelect(e: any) {
    this.dispatchEvent(new CustomEvent('select', {
      detail: {
        nodeId: this.itemId,
        addToSelection: !!(e?.detail?.shiftKey || e?.detail?.ctrlKey),
      }
    }));
  }

  #resizeElement: PgNodeResize | null = null;
  #handlePointerOver(_e: any) {
    if (this.#resizeElement) {
      this.#resizeElement.style.visibility = 'visible';
      this.$node.classList.toggle('resize', true);
      return;
    }
    // @ts-ignore
    this.$node.style.anchorName = ANCHOR_NAME;
    const ele = document.createElement('pg-node-resize') as PgNodeResize;
    ele.style.setProperty('position-anchor', ANCHOR_NAME);
    ele.x = this.x;
    ele.y = this.y;
    ele.width = this.width;
    ele.height = this.height;
    ele.minHeight = this.getMinHeight();
    ele.minWidth = this.getMinWidth();
    ele.addEventListener('change', (e: any) => {
      const { x, y, width, height, final } = e.detail;
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
      ele.x = x;
      ele.y = y;
      ele.width = width;
      ele.height = height;
      this.dispatchEvent(new CustomEvent('change', { detail: { type: 'transform', gesture: 'resize', x, y, width, height, final } }));
    });
    ele.addEventListener('dragstart', () => {
      this.dispatchEvent(new CustomEvent('nodedragstart', { detail: { nodeId: this.itemId } }));
    });
    ele.addEventListener('dragmove', (e: any) => {
      this.dispatchEvent(new CustomEvent('nodedragmove', { detail: e.detail }));
    });
    ele.addEventListener('dragend', (e: any) => {
      const { dx, dy, complete } = e.detail;
      this.dispatchEvent(new CustomEvent('nodedragend', { detail: { nodeId: this.itemId } }));
      // Only commit when the node actually landed on a new grid position.
      if (!complete || (dx === 0 && dy === 0)) return;
      this.x += dx;
      this.y += dy;
      this.dispatchEvent(new CustomEvent('change', {
        detail: { type: 'transform', gesture: 'move', x: this.x, y: this.y, width: this.width, height: this.height, final: true },
      }));
    });
    ele.addEventListener('select', this.#handleSelect.bind(this));
    this.shadowRoot?.appendChild(ele);
    this.#resizeElement = ele;
    this.$node.classList.toggle('resize', true);
  }

  #handlePointerOut(_e: any) {
    this.$node.classList.toggle('resize', false);
    if (this.#resizeElement) {
      this.#resizeElement.style.visibility = 'hidden';
    }
  }

  select() {
    this.$node.classList.toggle('selected', true);
  }

  deselect() {
    this.$node.classList.toggle('selected', false);
  }

  getMinHeight() {
    return Array.from(this.$items.children).reduce((val, $item: any) => {
      return val + $item.height;
    }, 2);
  }

  getMinWidth() {
    return this.minWidth;
  }

  focus() {
    if (this.$items.children.length) {
      (this.$items.children[0] as any).focus();
    }
  }

  // Blue attention pulse (3 flashes); the animationend listener added in
  // connectedCallback clears the class so it can run again later.
  pulse() {
    this.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    // Restart the animation when a pulse is already running.
    this.$node.classList.remove('pulse');
    void this.$node.offsetWidth;
    this.$node.classList.add('pulse');
  }
}
