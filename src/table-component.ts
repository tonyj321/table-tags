import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit-html/directives/class-map.js';
import { repeat } from 'lit-html/directives/repeat.js';
import type { TableColumn } from './table-column.js';
import type { TableGroup } from './table-group.js';

@customElement('table-component')
export class TableComponent extends LitElement {
  private columns: TableColumn[] = [];

  private rowKeys = new Map<unknown, symbol[]>();

  private hasGroupedColumns = false;

  @state()
  private showColumnDialog = false;

  @state()
  private hiddenColumnKeys = new Set<string>();

  @state()
  private hiddenGroupKeys = new Set<string>();

  static override styles = css`
        .transient {
          background-color: #AFE1AF;
        }
        .alignRight {
          text-align: right;
        }
        .even {
          background-color: #dde2dd
        }
        .odd {
          background-color: white;
        }
        .tableControls {
          display: flex;
          justify-content: flex-end;
          margin-bottom: 0.25rem;
          position: relative;
        }
        .visibilityDialog {
          position: absolute;
          top: calc(100% + 0.25rem);
          right: 0;
          z-index: 10;
          margin: 0;
          border: 1px solid #a8a8a8;
          border-radius: 8px;
          padding: 0.75rem;
          min-width: 16rem;
          background-color: white;
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.12);
        }
        .visibilityGroup {
          margin-bottom: 0.5rem;
        }
        .visibilityColumns {
          margin-left: 1rem;
        }
    `;

  @property({ type: Array })
  data: any[] = [];

  @property()
  rowPredicate = (_row: any) => true;

  @property({ attribute: false })
  uniqueIndex: (row: any) => unknown = row => row;

  @property()
  rowClass = (_index: number, _row: any) => ({});

  @property({ type: Boolean, attribute: 'allow-hide', reflect: true })
  allowHide = false;

  @property({ attribute: 'persist-key' })
  persistKey = "";

  addColumn(column: TableColumn) {
    this.columns.push(column);
  }

  removeColumn(column: TableColumn) {
    this.columns = this.columns.filter(item => item !== column);
  }

  override connectedCallback() {
    super.connectedCallback();
    this.loadVisibilityState();
  }

  private normalizeKey(value: string) {
    return value.toLowerCase().trim().replace(/\s+/g, '-');
  }

  private columnKey(column: TableColumn, index: number) {
    return column.columnId || `column-${this.normalizeKey(column.columnTitle || `${index}`)}-${index}`;
  }

  private groupKey(group: TableGroup | null, groupTitle: string) {
    if (!groupTitle) {
      return '';
    }

    return group?.groupId || `group-${this.normalizeKey(groupTitle)}`;
  }

  private saveVisibilityState() {
    if (!this.persistKey) {
      return;
    }

    localStorage.setItem(this.persistKey, JSON.stringify({
      version: 1,
      hiddenColumns: Array.from(this.hiddenColumnKeys),
      hiddenGroups: Array.from(this.hiddenGroupKeys)
    }));
  }

  private loadVisibilityState() {
    if (!this.persistKey) {
      return;
    }

    const raw = localStorage.getItem(this.persistKey);
    if (!raw) {
      return;
    }

    const parsed = JSON.parse(raw);
    this.hiddenColumnKeys = new Set(parsed.hiddenColumns ?? []);
    this.hiddenGroupKeys = new Set(parsed.hiddenGroups ?? []);
  }

  private toggleColumn(columnKey: string, checked: boolean) {
    const next = new Set(this.hiddenColumnKeys);
    if (checked) {
      next.delete(columnKey);
    } else {
      next.add(columnKey);
    }
    this.hiddenColumnKeys = next;
    this.saveVisibilityState();
  }

  private toggleGroup(groupKey: string, checked: boolean) {
    const next = new Set(this.hiddenGroupKeys);
    if (checked) {
      next.delete(groupKey);
    } else {
      next.add(groupKey);
    }
    this.hiddenGroupKeys = next;
    this.saveVisibilityState();
  }

  private showAllColumns() {
    this.hiddenColumnKeys = new Set<string>();
    this.hiddenGroupKeys = new Set<string>();
    this.saveVisibilityState();
  }

  override render() {
    const filteredData = this.data.filter(row => this.rowPredicate(row));
    const nextRowKeys = new Map<unknown, symbol[]>();
    const keyedRows = filteredData.map(row => {
      const identity = this.uniqueIndex(row) ?? row;
      const occurrences = nextRowKeys.get(identity) ?? [];
      // Give repeated values distinct DOM keys while reusing each occurrence across updates.
      const key = this.rowKeys.get(identity)?.[occurrences.length] ?? Symbol();
      occurrences.push(key);
      nextRowKeys.set(identity, occurrences);
      return { row, key };
    });
    this.rowKeys = nextRowKeys;

    const columnMeta = this.columns.map((column, index) => {
      const group = column.closest('table-group') as TableGroup | null;
      const groupTitle = group?.columnTitle ?? '';
      const groupKey = this.groupKey(group, groupTitle);
      return {
        column,
        index,
        key: this.columnKey(column, index),
        groupTitle,
        groupKey
      };
    });

    const visibleColumns = columnMeta.filter(({ key, groupKey }) => !this.hiddenColumnKeys.has(key) && (!groupKey || !this.hiddenGroupKeys.has(groupKey)));

    const groupCounts = new Map<string, number>();
    for (const { groupTitle } of visibleColumns) {
      if (groupTitle) {
        groupCounts.set(groupTitle, (groupCounts.get(groupTitle) ?? 0) + 1);
      }
    }

    this.hasGroupedColumns = groupCounts.size > 0;

    type HeaderCell = {
      key: string;
      title: string;
      colspan?: number;
      rowspan?: number;
      isGroup?: boolean;
    };

    const topHeaderCells: HeaderCell[] = [];
    const groupedHeaderCells: HeaderCell[] = [];
    const emittedGroups = new Set<string>();

    visibleColumns.forEach(({ column, index, groupTitle }) => {
      if (groupTitle) {
        if (!emittedGroups.has(groupTitle)) {
          emittedGroups.add(groupTitle);
          topHeaderCells.push({
            key: `group-${groupTitle}-${index}`,
            title: groupTitle,
            colspan: groupCounts.get(groupTitle) ?? 1,
            isGroup: true
          });
        }

        groupedHeaderCells.push({
          key: `column-${groupTitle}-${index}`,
          title: column.columnTitle
        });
      } else {
        topHeaderCells.push({
          key: `column-${index}`,
          title: column.columnTitle,
          rowspan: this.hasGroupedColumns ? 2 : 1
        });
      }
    });

    return html`
      ${this.allowHide ? html`
        <div class="tableControls">
          <button @click=${() => this.showColumnDialog = !this.showColumnDialog} aria-label="Choose visible columns">⚙️ Columns</button>
          ${this.showColumnDialog ? html`<div class="visibilityDialog">
            <div>
              ${repeat(columnMeta.filter(({ groupTitle }) => !groupTitle), (meta: { key: string; column: TableColumn }) => meta.key, (meta: { key: string; column: TableColumn }) => html`
                <label><input type="checkbox" .checked=${!this.hiddenColumnKeys.has(meta.key)} @change=${(e: Event) => this.toggleColumn(meta.key, (e.target as HTMLInputElement).checked)} /> ${meta.column.columnTitle}</label><br />
              `)}
            </div>
            ${repeat(Array.from(new Set(columnMeta.filter(({ groupTitle }) => !!groupTitle).map((meta) => meta.groupTitle))), (groupTitle: string) => groupTitle, (groupTitle: string) => {
              const groupItems = columnMeta.filter((meta: { groupTitle: string }) => meta.groupTitle === groupTitle);
              const groupKey = groupItems[0]?.groupKey ?? '';
              const groupChecked = !this.hiddenGroupKeys.has(groupKey);
              return html`
                <div class="visibilityGroup">
                  <label><input type="checkbox" .checked=${groupChecked} @change=${(e: Event) => this.toggleGroup(groupKey, (e.target as HTMLInputElement).checked)} /> ${groupTitle}</label>
                  <div class="visibilityColumns">
                    ${repeat(groupItems, (meta: { key: string; column: TableColumn }) => meta.key, (meta: { key: string; column: TableColumn }) => html`
                      <label><input type="checkbox" .checked=${!this.hiddenColumnKeys.has(meta.key)} ?disabled=${this.hiddenGroupKeys.has(groupKey)} @change=${(e: Event) => this.toggleColumn(meta.key, (e.target as HTMLInputElement).checked)} /> ${meta.column.columnTitle}</label><br />
                    `)}
                  </div>
                </div>
              `;
            })}
            <div>
              <button @click=${() => this.showAllColumns()}>Show all</button>
              <button @click=${() => this.showColumnDialog = false}>Close</button>
            </div>
          </div>` : ''}
        </div>
      ` : ''}
      <table>
          <thead>
            <tr>
              ${repeat(topHeaderCells, (cell: HeaderCell) => cell.key, (cell: HeaderCell) => html`<th colspan=${cell.colspan ?? 1} rowspan=${cell.rowspan ?? 1}>${cell.title}</th>`)}
            </tr>
            ${this.hasGroupedColumns ? html`
              <tr>
                ${repeat(groupedHeaderCells, (cell: HeaderCell) => cell.key, (cell: HeaderCell) => html`<th>${cell.title}</th>`)}
              </tr>
            ` : ''}
          </thead>
          <tbody>
            ${repeat(keyedRows, ({ key }) => key, ({ row }, index) => html`
              <tr class=${classMap(this.rowClass(index, row))}>
                ${repeat(visibleColumns, (item: { key: string }) => item.key, (item: { column: TableColumn }) => html`<td>${item.column.row(row)}</td>`)}
              </tr>
            `)}
          </tbody>
      </table>
    `;
  }
}
