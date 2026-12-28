import { Component, Part } from '@pictogrammers/element';
import '../../properties';
import '../../../propertyGroup/propertyGroup';
import '../../../property/property';
import '../../../button/button';
import PgButtonGroup from '../../../buttonGroup/buttonGroup';
import '../../../icon/icon';
import PgInputText from '../../../inputText/inputText';
import PgInputSelect from '../../../inputSelect/inputSelect';
import PgInputNumber from '../../../inputNumber/inputNumber';
import PgInputToggle from '../../../inputToggle/inputToggle';
import PgInputCheck from '../../../inputCheck/inputCheck';
import PgInputRange from '../../../inputRange/inputRange';
import PgInputColor from '../../../inputColor/inputColor';
import PgInputCombobox from '../../../inputCombobox/inputCombobox';
import PgInputTextarea from '../../../inputTextarea/inputTextarea';
import PgInputTextareaAutocomplete from '../../../inputTextareaAutocomplete/inputTextareaAutocomplete';
import PgInputTextIcon from '../../../inputTextIcon/inputTextIcon';
import PgInputPills from '../../../inputPills/inputPills';
import PgInputRating from '../../../inputRating/inputRating';
import PgInputRadio from '../../../inputRadio/inputRadio';
import PgInputCheckList from '../../../inputCheckList/inputCheckList';
import PgInputFileLocal from '../../../inputFileLocal/inputFileLocal';
import PgInputUserSelect from '../../../inputUserSelect/inputUserSelect';
import PgInputPixelEditor from '../../../inputPixelEditor/inputPixelEditor';
import PgButton from '../../../button/button';
import { users } from '../../../inputUserSelect/__examples__/basic/constants';

import style from './basic.css';
import template from './basic.html';

const USERS = ['Dipper', 'Mabel', 'Stan', 'Wendy', 'Soos'];
const TAGS = ['Gnomes', 'Mystery', 'Cipher', 'Journal'];

@Component({
  selector: 'x-pg-properties-basic',
  style,
  template
})
export default class XPgPropertiesBasic extends HTMLElement {

  @Part() $name: PgInputText;
  @Part() $type: PgInputSelect;
  @Part() $alignHorizontal: PgButtonGroup;
  @Part() $alignVertical: PgButtonGroup;
  @Part() $x: PgInputNumber;
  @Part() $y: PgInputNumber;
  @Part() $rotation: PgInputNumber;
  @Part() $width: PgInputNumber;
  @Part() $height: PgInputNumber;
  @Part() $clip: PgInputToggle;
  @Part() $visible: PgInputCheck;
  @Part() $opacity: PgInputRange;
  @Part() $radius: PgInputNumber;
  @Part() $fill: PgInputColor;
  @Part() $stroke: PgInputColor;
  @Part() $font: PgInputCombobox;
  @Part() $content: PgInputTextarea;
  @Part() $notes: PgInputTextareaAutocomplete;
  @Part() $link: PgInputTextIcon;
  @Part() $addTag: PgButton;
  @Part() $tags: PgInputPills;
  @Part() $rating: PgInputRating;
  @Part() $status: PgInputRadio;
  @Part() $features: PgInputCheckList;
  @Part() $file: PgInputFileLocal;
  @Part() $owner: PgInputUserSelect;
  @Part() $pixels: PgInputPixelEditor;
  @Part() $value: HTMLSpanElement;

  #tagCount = 0;

  connectedCallback() {
    this.$type.options.push(
      { label: 'Frame', value: 'frame' },
      { label: 'Group', value: 'group' },
      { label: 'Component', value: 'component' },
    );
    this.$type.value = 'frame';
    this.$font.options = [
      { label: 'Roboto', value: 'Roboto' },
      { label: 'Inter', value: 'Inter' },
      { label: 'Noto Sans', value: 'Noto Sans' },
      { label: 'Source Code Pro', value: 'Source Code Pro' },
    ];
    // The label shown comes from the matching option
    this.$font.value = 'Roboto';
    this.$notes.tokens = [
      /@([a-zA-Z]+\w*)?/, // @username
      /#([a-zA-Z]+\w*)?/, // #TagName
    ];
    this.$notes.addEventListener('caret', (e: any) => {
      const { matchIndex, matchText, setOptions } = e.detail;
      const query = matchText.slice(1).toLowerCase();
      const list = matchIndex === 1 ? USERS : matchIndex === 2 ? TAGS : [];
      setOptions(
        list
          .filter(x => x.toLowerCase().startsWith(query))
          .map(x => ({ label: x, value: x }))
      );
    });
    this.$tags.items.push(
      { label: 'Header', value: 'header' },
      { label: 'Hero', value: 'hero' },
    );
    this.$status.items.push(
      { label: 'Draft', value: 'draft' },
      { label: 'Review', value: 'review' },
      { label: 'Done', value: 'done' },
    );
    this.$features.value.push('shadow');
    this.$features.options.push(
      { value: 'shadow', label: 'Drop shadow' },
      { value: 'blur', label: 'Background blur' },
    );
    this.$owner.options = users;

    // Inputs that are told their new value
    [
      [this.$type, 'Type'],
      [this.$x, 'X'],
      [this.$y, 'Y'],
      [this.$rotation, 'Rotation'],
      [this.$width, 'Width'],
      [this.$height, 'Height'],
      [this.$opacity, 'Opacity'],
      [this.$radius, 'Radius'],
      [this.$font, 'Font'],
      [this.$status, 'Status'],
    ].forEach(([$input, label]: [any, string]) => {
      this.#watch($input, label, true);
    });
    // Inputs that keep their own value
    [
      [this.$name, 'Name'],
      [this.$clip, 'Clip'],
      [this.$visible, 'Visible'],
      [this.$fill, 'Fill'],
      [this.$stroke, 'Stroke'],
      [this.$rating, 'Rating'],
      [this.$content, 'Content'],
      [this.$notes, 'Notes'],
      [this.$link, 'Link'],
      [this.$features, 'Features'],
      [this.$owner, 'Owner'],
    ].forEach(([$input, label]: [any, string]) => {
      this.#watch($input, label, false);
    });
    this.$tags.addEventListener('change', (e: any) => {
      this.$value.textContent = `Tags: removed "${e.detail.label}"`;
    });
    this.$addTag.addEventListener('click', () => {
      this.#tagCount += 1;
      this.$tags.items.push({
        label: `Tag ${this.#tagCount}`,
        value: `tag${this.#tagCount}`,
      });
    });
    this.$file.addEventListener('change', (e: any) => {
      this.$value.textContent = `Import: ${e.detail.name}`;
    });
    this.$pixels.addEventListener('change', () => {
      this.$value.textContent = 'Pixels: edited';
    });
    this.#segmented(this.$alignHorizontal, 'Align');
    this.#segmented(this.$alignVertical, 'Align');
  }

  #watch($input: any, label: string, update: boolean) {
    const handler = (e: Event) => {
      // Native events (ex: a range's "input") also reach the host; only the
      // component's own CustomEvent carries a detail.
      if (!(e instanceof CustomEvent)) {
        return;
      }
      const value = e.detail?.value ?? $input.value;
      if (update) {
        $input.value = value;
      }
      this.$value.textContent = `${label}: ${this.#format(value)}`;
    };
    $input.addEventListener('input', handler);
    $input.addEventListener('change', handler);
  }

  #format(value: any) {
    if (Array.isArray(value)) {
      return value.join(', ');
    }
    if (value && typeof value === 'object') {
      return value.name ?? JSON.stringify(value);
    }
    return `${value}`;
  }

  // Only one button of the group is active at a time
  #segmented($group: PgButtonGroup, label: string) {
    const $buttons = Array.from($group.querySelectorAll('pg-button')) as PgButton[];
    $buttons.forEach(($button) => {
      $button.addEventListener('click', () => {
        $buttons.forEach(($b) => {
          $b.active = $b === $button;
        });
        this.$value.textContent = `${label}: ${$button.dataset.value}`;
      });
    });
  }
}
