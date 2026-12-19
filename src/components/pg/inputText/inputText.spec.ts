import { selectComponent, getProps } from '@pictogrammers/element';

import './inputText';
import PgInputText from './inputText';

const PG_INPUT_TEXT = 'pg-input-text';

describe('pg-input-text', () => {

  beforeEach(() => {
    var c = document.createElement(PG_INPUT_TEXT);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_INPUT_TEXT)).toBeDefined();
  });

  it('should delegate focus to the inner input', () => {
    expect(PgInputText.delegatesFocus).toBe(true);
  });

  it('should only expose known props', () => {
    const props = getProps(PG_INPUT_TEXT);
    expect(props.length).toBe(5);
    expect(props).toContain('name');
    expect(props).toContain('value');
    expect(props).toContain('placeholder');
    expect(props).toContain('readOnly');
    expect(props).toContain('label');
  });

  it('should name the field with label', () => {
    const component = selectComponent<PgInputText>(PG_INPUT_TEXT);
    const { $input } = component;
    expect($input.hasAttribute('aria-label')).toBe(false);
    component.label = 'Name';
    expect($input.getAttribute('aria-label')).toEqual('Name');
    component.label = '';
    expect($input.hasAttribute('aria-label')).toBe(false);
  });

  it('should default value to empty', () => {
    const component = selectComponent<PgInputText>(PG_INPUT_TEXT);
    const { $input } = component;
    expect($input.value).toEqual('');
  });

  it('should set value to "Hello World!"', () => {
    const component = selectComponent<PgInputText>(PG_INPUT_TEXT);
    component.value = 'Hello World!';
    const { $input } = component;
    expect($input.value).toEqual('Hello World!');
  });

  it('should default placeholder to empty', () => {
    const component = selectComponent<PgInputText>(PG_INPUT_TEXT);
    const { $input } = component;
    expect($input.placeholder).toEqual('');
  });

  it('should set placeholder to "Hello World!"', () => {
    const component = selectComponent<PgInputText>(PG_INPUT_TEXT);
    component.placeholder = 'Hello World!';
    const { $input } = component;
    expect($input.placeholder).toEqual('Hello World!');
  });

  it('should be read-only with the read-only attribute', () => {
    const component = selectComponent<PgInputText>(PG_INPUT_TEXT);
    const { $input } = component;
    expect($input.readOnly).toBe(false);
    component.setAttribute('read-only', '');
    expect(component.readOnly).toBe(true);
    expect($input.readOnly).toBe(true);
    component.setAttribute('read-only', 'false');
    expect(component.readOnly).toBe(false);
    expect($input.readOnly).toBe(false);
    component.setAttribute('read-only', '');
    component.removeAttribute('read-only');
    expect(component.readOnly).toBe(false);
    expect($input.readOnly).toBe(false);
  });

});
