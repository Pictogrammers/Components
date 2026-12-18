import { Component, Prop, Part } from '@pictogrammers/element';

import template from './timelineKeyframe.html';
import style from './timelineKeyframe.css';

const defaultFormat = (value: number) => `${value}`;

/**
 * A single key frame bar inside a `pg-timeline-layer`. Render only: the
 * parent `pg-timeline` handles pointer and keyboard input by delegation, so
 * thousands of key frames carry no listeners of their own.
 *
 * The host is the focusable `option`, positioned with CSS from
 * `start` / `duration` and the timeline's `step` / `zoom` variables.
 */
@Component({
  selector: 'pg-timeline-keyframe',
  style,
  template
})
export default class PgTimelineKeyframe extends HTMLElement {
  @Prop() index: number;
  @Prop() start: number = 0;
  @Prop() duration: number = 0;
  @Prop() selected: boolean = false;
  @Prop() label: string = '';

  @Part() $text: HTMLSpanElement;

  #formatTime: (value: number) => string = defaultFormat;

  // Not a @Prop: a function shared down from the timeline.
  get formatTime() {
    return this.#formatTime;
  }
  set formatTime(value: (value: number) => string) {
    this.#formatTime = value ?? defaultFormat;
    this.#updateLabel();
  }

  connectedCallback() {
    this.setAttribute('role', 'option');
    if (!this.hasAttribute('tabindex')) {
      this.tabIndex = -1;
    }
  }

  render(changes: Record<string, boolean>) {
    if (changes.start || changes.duration) {
      this.style.setProperty('--pg-_timeline-start', `${this.start}`);
      this.style.setProperty('--pg-_timeline-duration', `${this.duration}`);
      // Lets the timeline grow its track when the data changes.
      this.dispatchEvent(new CustomEvent('keyframeextent', {
        bubbles: true,
        composed: true,
      }));
    }
    if (changes.selected) {
      this.setAttribute('aria-selected', `${this.selected}`);
    }
    if (changes.label) {
      this.$text.textContent = this.label;
    }
    if (changes.start || changes.duration || changes.label || changes.index) {
      this.#updateLabel();
    }
  }

  #updateLabel() {
    const name = this.label || `Key frame ${(this.index ?? 0) + 1}`;
    const format = this.#formatTime;
    this.setAttribute(
      'aria-label',
      `${name}, start ${format(this.start)}, duration ${format(this.duration)}`
    );
  }
}
