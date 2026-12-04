import { selectComponent, getProps } from '@pictogrammers/element';

import './inputTextareaAutocomplete';
import PgInputTextareaAutocomplete from './inputTextareaAutocomplete';

const PG_INPUT_TEXTAREA_AUTOCOMPLETE = 'pg-input-textarea-autocomplete';

describe('pg-input-textarea-autocomplete', () => {

  beforeEach(() => {
    var c = document.createElement(PG_INPUT_TEXTAREA_AUTOCOMPLETE);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_INPUT_TEXTAREA_AUTOCOMPLETE)).toBeDefined();
  });

  it('should expose textarea props and tokens', () => {
    const props = getProps(PG_INPUT_TEXTAREA_AUTOCOMPLETE);
    expect(props.length).toBe(5);
    expect(props).toContain('name');
    expect(props).toContain('value');
    expect(props).toContain('placeholder');
    expect(props).toContain('readOnly');
    expect(props).toContain('tokens');
  });

  it('should render a textarea from the parent template', () => {
    const component = selectComponent<PgInputTextareaAutocomplete>(PG_INPUT_TEXTAREA_AUTOCOMPLETE);
    const { $input } = component;
    expect($input.localName).toEqual('textarea');
  });

  it('should set value to "Hello World!"', () => {
    const component = selectComponent<PgInputTextareaAutocomplete>(PG_INPUT_TEXTAREA_AUTOCOMPLETE);
    component.value = 'Hello World!';
    const { $input } = component;
    expect($input.value).toEqual('Hello World!');
  });

  it('should set placeholder to "Hello World!"', () => {
    const component = selectComponent<PgInputTextareaAutocomplete>(PG_INPUT_TEXTAREA_AUTOCOMPLETE);
    component.placeholder = 'Hello World!';
    const { $input } = component;
    expect($input.placeholder).toEqual('Hello World!');
  });

  it('should emit caret with the matched token', () => {
    const component = selectComponent<PgInputTextareaAutocomplete>(PG_INPUT_TEXTAREA_AUTOCOMPLETE);
    component.tokens = [/@\w*/];
    const { $input } = component;
    const fn = vi.fn();
    component.addEventListener('caret', fn);
    $input.value = 'hi @tem';
    $input.setSelectionRange(7, 7);
    $input.dispatchEvent(new Event('input'));
    expect(fn).toHaveBeenCalledTimes(1);
    const { detail } = fn.mock.calls[0][0];
    expect(detail.row).toBe(0);
    expect(detail.column).toBe(7);
    expect(detail.matchIndex).toBe(1);
    expect(detail.matchText).toBe('@tem');
  });

});
