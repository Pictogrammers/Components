import { Component, Prop, Part } from '@pictogrammers/element';

import template from './icon.html';
import style from './icon.css';

const noIcon = 'M0 0h24v24H0V0zm2 2v20h20V2H2z';
const defaultViewBox = '0 0 24 24';

// Icons waiting to read `--pg-icon-viewbox`. Reading computed style forces
// a style recalculation, so doing it per icon made building many icons at
// once (ex: a long tree) slow. Pending icons are all read after the
// current task, then written, so the browser recalculates once.
const pending = new Set<PgIcon>();
let scheduled = false;

function flushViewBoxes() {
  scheduled = false;
  const icons = [...pending];
  pending.clear();
  const viewBoxes = icons.map((icon) => icon.isConnected
    ? getComputedStyle(icon).getPropertyValue('--pg-icon-viewbox').trim()
    : '');
  icons.forEach((icon, i) => {
    icon.$svg.setAttribute('viewBox', viewBoxes[i] || defaultViewBox);
  });
}

@Component({
  selector: 'pg-icon',
  style,
  template
})
export default class PgIcon extends HTMLElement {
  @Prop() path: string = noIcon;

  @Part() $svg: SVGSVGElement;
  @Part() $path: SVGPathElement;

  render(changes) {
    if (changes.path) {
      // The template's default viewBox shows until the batched read.
      pending.add(this);
      if (!scheduled) {
        scheduled = true;
        queueMicrotask(flushViewBoxes);
      }
      if (!this.path) {
        throw new Error('invalid path set on pg-icon');
      }
      this.$path.setAttribute('d', this.path);
    }
  }
}