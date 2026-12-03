import { selectComponent, getProps } from '@pictogrammers/element';

import './inputRating';
import PgInputRating from './inputRating';

const PG_INPUT_RATING = 'pg-input-rating';

const getStars = (component: PgInputRating) => {
  return Array.from(component.$rating.children) as HTMLSpanElement[];
};

describe('pg-input-rating', () => {

  beforeEach(() => {
    var c = document.createElement(PG_INPUT_RATING);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_INPUT_RATING)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_INPUT_RATING);
    expect(props.length).toBe(6);
    expect(props).toContain('value');
    expect(props).toContain('max');
    expect(props).toContain('readOnly');
    expect(props).toContain('disabled');
    expect(props).toContain('name');
    expect(props).toContain('label');
  });

  it('should render max stars', () => {
    const component = selectComponent<PgInputRating>(PG_INPUT_RATING);
    expect(getStars(component).length).toBe(5);
    component.max = 10;
    expect(getStars(component).length).toBe(10);
  });

  it('should fill stars up to value', () => {
    const component = selectComponent<PgInputRating>(PG_INPUT_RATING);
    component.value = 3;
    const full = getStars(component).filter(($s) => $s.classList.contains('full'));
    expect(full.length).toBe(3);
    expect(component.$rating.getAttribute('aria-valuenow')).toEqual('3');
  });

  it('should select on click and dispatch change', () => {
    const component = selectComponent<PgInputRating>(PG_INPUT_RATING);
    const fn = jest.fn();
    component.addEventListener('change', fn);
    getStars(component)[3].click();
    expect(component.value).toBe(4);
    expect(fn.mock.calls[0][0].detail.value).toBe(4);
  });

  it('should change with arrow keys', () => {
    const component = selectComponent<PgInputRating>(PG_INPUT_RATING);
    component.value = 2;
    component.$rating.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(component.value).toBe(3);
    component.$rating.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(component.value).toBe(0);
    component.$rating.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    expect(component.value).toBe(5);
  });

  it('should render half stars and ignore input when read-only', () => {
    const component = selectComponent<PgInputRating>(PG_INPUT_RATING);
    const fn = jest.fn();
    component.addEventListener('change', fn);
    component.readOnly = true;
    component.value = 3.5;
    const stars = getStars(component);
    expect(stars.filter(($s) => $s.classList.contains('full')).length).toBe(3);
    expect(stars[3].classList.contains('half')).toBe(true);
    expect(component.$rating.getAttribute('role')).toEqual('img');
    expect(component.$rating.getAttribute('aria-label')).toEqual('Rating: 3.5 out of 5');
    expect(component.$rating.hasAttribute('tabindex')).toBe(false);
    stars[0].click();
    expect(component.value).toBe(3.5);
    expect(fn).not.toHaveBeenCalled();
  });

  it('should ignore input when disabled', () => {
    const component = selectComponent<PgInputRating>(PG_INPUT_RATING);
    component.disabled = true;
    getStars(component)[2].click();
    expect(component.value).toBe(0);
    expect(component.$rating.getAttribute('aria-disabled')).toEqual('true');
  });

});
