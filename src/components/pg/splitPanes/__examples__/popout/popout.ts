import { Component, Part } from '@pictogrammers/element';
import PgSplitPanes from '../../splitPanes';

import template from './popout.html';
import style from './popout.css';

@Component({
  selector: 'x-pg-split-panes-popout',
  template,
  style
})
export default class XPgSplitPanesPopout extends HTMLElement {

  @Part() $splitPanes: PgSplitPanes;
  @Part() $value: HTMLElement;

  connectedCallback() {
    this.$splitPanes.addEventListener('floatingchange', this.#handleFloatingChange.bind(this));
  }

  #handleFloatingChange(e: any) {
    const { label } = e.target;
    this.$value.textContent = `${label} ${e.detail.floating ? 'popped out' : 'put back'}`;
  }
}
