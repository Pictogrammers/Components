import { Component, Part, Prop, Local } from '@pictogrammers/element';

import template from './app.html';
import style from './app.css';

// Without it home is placed over main by #placeHome() instead of CSS.
const supportsAnchor = CSS.supports('top: anchor(top)');

@Component({
  selector: 'pg-app',
  style,
  template
})
export default class PgApp extends HTMLElement {
  @Part() $logo: HTMLButtonElement;
  @Part() $main: HTMLDivElement;
  @Part() $home: HTMLDivElement;

  // showHome() before connecting, a popover can only open once connected.
  #showOnConnect = false;

  connectedCallback() {
    // The logo toggles home. As its invoker, clicking the logo does not
    // count as the outside click that closes it.
    this.$logo.popoverTargetElement = this.$home;
    this.$home.addEventListener('beforetoggle', this.#handleBeforeToggle);
    this.$home.addEventListener('toggle', this.#handleToggle);
    if (this.#showOnConnect) {
      this.#showOnConnect = false;
      this.showHome();
    }
  }

  disconnectedCallback() {
    // Removing closes the popover without toggle events.
    this.$logo.classList.remove('selected');
    window.removeEventListener('resize', this.#placeHome);
  }

  #handleBeforeToggle = (event: ToggleEvent) => {
    if (supportsAnchor) { return; }
    if (event.newState === 'open') {
      this.#placeHome();
      window.addEventListener('resize', this.#placeHome);
    } else {
      window.removeEventListener('resize', this.#placeHome);
    }
  };

  #handleToggle = (event: ToggleEvent) => {
    this.$logo.classList.toggle('selected', event.newState === 'open');
  };

  /**
   * Cover main with home, for browsers without anchor positioning.
   */
  #placeHome = () => {
    const { top, left, width, height } = this.$main.getBoundingClientRect();
    this.$home.style.setProperty('--pg-app-_home-top', `${top}px`);
    this.$home.style.setProperty('--pg-app-_home-left', `${left}px`);
    this.$home.style.setProperty('--pg-app-_home-width', `${width}px`);
    this.$home.style.setProperty('--pg-app-_home-height', `${height}px`);
  };

  /**
   * Show the `home` slot over `main`.
   */
  showHome() {
    if (!this.isConnected) {
      this.#showOnConnect = true;
      return;
    }
    this.$home.togglePopover(true);
  }

  /**
   * Hide the `home` slot, revealing `main`.
   */
  hideHome() {
    this.#showOnConnect = false;
    if (!this.isConnected) { return; }
    this.$home.togglePopover(false);
  }
}
