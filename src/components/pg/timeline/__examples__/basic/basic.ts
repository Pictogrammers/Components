import { Component, Part } from '@pictogrammers/element';

import PgTimeline, { TimelineKeyframeRef } from '../../timeline';

import template from './basic.html';
import style from './basic.css';

@Component({
  selector: 'x-pg-timeline-basic',
  template,
  style
})
export default class XPgTimelineBasic extends HTMLElement {
  @Part() $timeline: PgTimeline;
  @Part() $zoom: HTMLInputElement;
  @Part() $zoomValue: HTMLOutputElement;
  @Part() $step: HTMLSelectElement;
  @Part() $addLayer: HTMLButtonElement;
  @Part() $selected: HTMLElement;
  @Part() $event: HTMLElement;

  connectedCallback() {
    // Units are milliseconds, a step of 40 is one frame at 25fps.
    this.$timeline.formatTime = (ms) => `${(ms / 1000).toFixed(2)}s`;
    this.$timeline.layers = [{
      label: 'Background',
      keyframes: [
        { start: 0, duration: 800 },
        { start: 1200, duration: 400 },
      ]
    }, {
      label: 'Title',
      keyframes: [
        { start: 160, duration: 480, label: 'Fade in' },
        { start: 800, duration: 1200, label: 'Hold' },
      ]
    }, {
      label: 'Icon',
      keyframes: [
        { start: 400, duration: 240 },
      ]
    }];

    this.$zoom.addEventListener('input', () => {
      this.$timeline.zoom = Number(this.$zoom.value);
      this.$zoomValue.value = `${this.$zoom.value}rem`;
    });
    // Ctrl + / Ctrl - inside the timeline
    this.$timeline.addEventListener('zoom', (e: any) => {
      this.$zoom.value = `${e.detail.zoom}`;
      this.$zoomValue.value = `${e.detail.zoom}rem`;
    });
    this.$step.addEventListener('change', () => {
      this.$timeline.step = Number(this.$step.value);
    });
    this.$addLayer.addEventListener('click', () => {
      this.$timeline.addLayer();
    });

    const format = (refs: TimelineKeyframeRef[]) => refs
      .map(({ layer, keyframe }) => `${layer.label} ${keyframe.start}+${keyframe.duration}`)
      .join(', ') || 'none';

    this.$timeline.addEventListener('select', (e: any) => {
      this.$selected.textContent = format(e.detail.keyframes);
    });
    this.$timeline.addEventListener('move', (e: any) => {
      this.$event.textContent = `move (live) ${format(e.detail.keyframes)}`;
    });
    this.$timeline.addEventListener('resize', (e: any) => {
      this.$event.textContent = `resize ${e.detail.edge} (live) ${format(e.detail.keyframes)}`;
    });
    this.$timeline.addEventListener('change', (e: any) => {
      this.$event.textContent = `change ${e.detail.type} ${format(e.detail.keyframes)}`;
      this.$selected.textContent = format(this.$timeline.getSelected());
    });
    this.$timeline.addEventListener('add', (e: any) => {
      this.$event.textContent = `add ${format([e.detail])}`;
    });
    this.$timeline.addEventListener('remove', (e: any) => {
      this.$event.textContent = `remove ${format(e.detail.keyframes)}`;
    });
    this.$timeline.addEventListener('addlayer', (e: any) => {
      this.$event.textContent = `addlayer ${e.detail.layer.label} at ${e.detail.layerIndex}`;
    });
    this.$timeline.addEventListener('removelayer', (e: any) => {
      this.$event.textContent = `removelayer ${e.detail.layer.label}`;
    });
    this.$timeline.addEventListener('movelayer', (e: any) => {
      this.$event.textContent = `movelayer ${e.detail.layer.label} ${e.detail.previousIndex} → ${e.detail.layerIndex}`;
    });
    this.$timeline.addEventListener('renamekeyframe', (e: any) => {
      this.$event.textContent = `renamekeyframe "${e.detail.previousLabel}" → "${e.detail.label}"`;
    });
    this.$timeline.addEventListener('renamelayer', (e: any) => {
      this.$event.textContent = `renamelayer ${e.detail.previousLabel} → ${e.detail.label}`;
    });
  }
}
