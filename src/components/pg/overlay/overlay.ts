import { Component, Prop } from '@pictogrammers/element';

const layers: Set<HTMLElement> = new Set();
const promises: Map<HTMLElement, (value: any) => void> = new Map();

type OmitByPrefix<T, Prefix extends string> = {
  [K in keyof T as K extends `${Prefix}${string}` ? never : K]: T[K];
};

/**
 * Where new overlays should be appended.
 *
 * An open modal `<dialog>` makes everything outside of it inert, so a menu or
 * popover appended to `document.body` would be unclickable and hidden from
 * assistive technology. Overlays opened while a modal is open go inside the
 * topmost modal's `<dialog>` instead.
 */
export function getOverlayContainer(): HTMLElement {
  for (const layer of [...layers].reverse()) {
    const $dialog = layer.shadowRoot?.querySelector('dialog');
    if ($dialog?.isConnected && $dialog.matches(':modal')) {
      return $dialog;
    }
  }
  return document.body;
}

@Component()
export default class PgOverlay extends HTMLElement {
  static open<T extends typeof PgOverlay>(this: T, props: Partial<OmitByPrefix<Omit<InstanceType<T>, keyof PgOverlay>, '$'>>): Promise<any> {
    var ele = document.createElement(this.name) as PgOverlay;
    props && Object.assign(ele, props);
    getOverlayContainer().appendChild(ele);
    layers.add(ele);
    const promise = new Promise((resolve) => {
      promises.set(ele, resolve);
    });
    ele.openCallback();
    return promise;
  }

  /**
   * Runs after `open()` has connected the overlay. Its shadow DOM exists,
   * but a subclass `connectedCallback` may not have run yet.
   */
  openCallback() {

  }

  // Focus runs before the browser settles the overlay's position, and a
  // position-try fallback can then shrink it into a scroll area. Keep the
  // focused item visible once placement is done.
  scrollFocusIntoView() {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      let active: Element | null | undefined = this.shadowRoot?.activeElement;
      while (active?.shadowRoot?.activeElement) {
        active = active.shadowRoot.activeElement;
      }
      active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }));
  }

  close(result?: any) {
    this.remove();
    layers.delete(this);
    const resolve = promises.get(this);
    if (resolve) {
      resolve(result);
    }
    promises.delete(this);
  }
}
