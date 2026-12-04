import { selectComponent, getProps } from '@pictogrammers/element';

import './inputTextarea';
import PgInputTextarea from './inputTextarea';

const PG_INPUT_TEXTAREA = 'pg-input-textarea';

describe('pg-input-textarea', () => {

  beforeEach(() => {
    var c = document.createElement(PG_INPUT_TEXTAREA);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_INPUT_TEXTAREA)).toBeDefined();
  });

  it('should only expose known props', () => {
    const props = getProps(PG_INPUT_TEXTAREA);
    expect(props.length).toBe(4);
    expect(props).toContain('name');
    expect(props).toContain('value');
    expect(props).toContain('placeholder');
    expect(props).toContain('readOnly');
  });

  it('should default value to empty', () => {
    const component = selectComponent<PgInputTextarea>(PG_INPUT_TEXTAREA);
    const { $input } = component;
    expect($input.value).toEqual('');
  });

  it('should set value to "Hello World!"', () => {
    const component = selectComponent<PgInputTextarea>(PG_INPUT_TEXTAREA);
    component.value = 'Hello World!';
    const { $input } = component;
    expect($input.value).toEqual('Hello World!');
  });

  it('should default placeholder to empty', () => {
    const component = selectComponent<PgInputTextarea>(PG_INPUT_TEXTAREA);
    const { $input } = component;
    expect($input.placeholder).toEqual('');
  });

  it('should set placeholder to "Hello World!"', () => {
    const component = selectComponent<PgInputTextarea>(PG_INPUT_TEXTAREA);
    component.placeholder = 'Hello World!';
    const { $input } = component;
    expect($input.placeholder).toEqual('Hello World!');
  });

  it('should set read-only', () => {
    const component = selectComponent<PgInputTextarea>(PG_INPUT_TEXTAREA);
    component.readOnly = true;
    const { $input } = component;
    expect($input.readOnly).toBe(true);
  });

});
