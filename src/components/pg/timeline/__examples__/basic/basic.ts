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
  @Part() $fps: HTMLSelectElement;
  @Part() $addLayer: HTMLButtonElement;
  @Part() $selected: HTMLElement;
  @Part() $event: HTMLElement;

  connectedCallback() {
    // Whole frames at 24fps: 24 is a second.
    this.$timeline.layers = [{
      label: 'Background',
      keyframes: [
        { start: 0, duration: 24 },
        { start: 36, duration: 12 },
      ]
    }, {
      label: 'Title',
      keyframes: [
        { start: 6, duration: 18, label: 'Fade in' },
        { start: 24, duration: 36, label: 'Hold' },
      ]
    }, {
      label: 'Icon',
      keyframes: [
        { start: 12, duration: 6 },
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
    this.$fps.addEventListener('change', () => {
      this.$timeline.fps = Number(this.$fps.value);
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
