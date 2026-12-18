import { Component, Prop, Part, forEach } from '@pictogrammers/element';

import PgTimelineKeyframe from '../timelineKeyframe/timelineKeyframe';

import template from './timelineLayer.html';
import style from './timelineLayer.css';

const defaultFormat = (value: number) => `${value}`;

/**
 * One row of a `pg-timeline`: a label button (opens the layer menu) and a
 * track (`listbox`) holding the layer's key frames. Render only, the parent
 * `pg-timeline` handles all input by delegation.
 */
@Component({
  selector: 'pg-timeline-layer',
  style,
  template
})
export default class PgTimelineLayer extends HTMLElement {
  @Prop() index: number;
  @Prop() label: string = '';
  @Prop() keyframes: any[] = [];

  @Part() $label: HTMLButtonElement;
  @Part() $labelText: HTMLSpanElement;
  @Part() $track: HTMLDivElement;

  #formatTime: (value: number) => string = defaultFormat;

  // Not a @Prop: a function shared down from the timeline.
  get formatTime() {
    return this.#formatTime;
  }
  set formatTime(value: (value: number) => string) {
    this.#formatTime = value ?? defaultFormat;
    if (this.$track) {
      for (const $keyframe of this.$track.children) {
        ($keyframe as PgTimelineKeyframe).formatTime = this.#formatTime;
      }
    }
  }

  connectedCallback() {
    forEach({
      container: this.$track,
      items: this.keyframes,
      type: () => PgTimelineKeyframe,
      create: ($keyframe: any) => {
        $keyframe.formatTime = this.#formatTime;
      },
      disconnect: () => {
        this.dispatchEvent(new CustomEvent('keyframeextent', {
          bubbles: true,
          composed: true,
        }));
      },
    });
  }

  render(changes: Record<string, boolean>) {
    if (changes.label) {
      this.$labelText.textContent = this.label;
      this.$label.setAttribute('aria-label', `${this.label} layer, rename`);
      this.$track.setAttribute('aria-label', `${this.label} key frames`);
    }
  }

  /** Key frame element by data index. */
  getKeyframeElement(index: number): PgTimelineKeyframe | null {
    return (this.$track.children[index] as PgTimelineKeyframe) ?? null;
  }
}
