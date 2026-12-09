import { LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { TableComponent } from './table-component.js';

@customElement('table-column')
export class TableColumn extends LitElement {
  private table?: TableComponent | null;

  @property({ attribute: 'title' })
  columnTitle = "";

  @property({ attribute: 'id' })
  columnId = "";

  @property({ type: Array })
  data = [];

  @property({ attribute: false, type: Object })
  row: (_row: any) => any = (_row) => "hello";

  override connectedCallback() {
    super.connectedCallback();
    this.table = this.closest('table-component');
    this.table?.addColumn(this);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.table?.removeColumn(this);
    this.table = null;
  }
}
