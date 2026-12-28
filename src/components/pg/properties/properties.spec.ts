import { selectComponent, getProps } from '@pictogrammers/element';

import './properties';
import PgProperties from './properties';

const PG_PROPERTIES = 'pg-properties';

describe('pg-properties', () => {

  beforeEach(() => {
    var c = document.createElement(PG_PROPERTIES);
    document.body.appendChild(c);
  });

  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it('should be registered', () => {
    expect(customElements.get(PG_PROPERTIES)).toBeDefined();
  });

  it('should not expose props', () => {
    const props = getProps(PG_PROPERTIES);
    expect(props.length).toBe(0);
  });

  it('should slot its content', () => {
    const component = selectComponent<PgProperties>(PG_PROPERTIES);
    const { $properties } = component;
    expect($properties.querySelector('slot')).not.toBeNull();
  });

});
