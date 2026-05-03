import { LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('table-group')
export class TableGroup extends LitElement {
  @property({ attribute: 'title' })
  columnTitle = "";

  @property({ attribute: 'id' })
  groupId = "";
}
