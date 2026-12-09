import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit-html/directives/class-map.js';
import { repeat } from 'lit-html/directives/repeat.js';
import type { TableColumn } from './table-column.js';
import type { TableGroup } from './table-group.js';

type GroupPath = Array<['id', string] | ['title', string, number]>;

type GroupMeta = {
  key: string;
  title: string;
  depth: number;
  path: GroupPath;
};

type ColumnMeta = {
  column: TableColumn;
  key: string;
  groups: GroupMeta[];
  legacyGroupKey: string;
};

@customElement('table-component')
export class TableComponent extends LitElement {
  private columns: TableColumn[] = [];

  private rowKeys = new Map<unknown, symbol[]>();

  private legacyHiddenGroupKeys = new Set<string>();

  @state()
  private showColumnDialog = false;

  @state()
  private hiddenColumnKeys = new Set<string>();

  @state()
  private hiddenGroupKeys = new Set<string>();

  @state()
  private hasSlottedControls = false;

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
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          margin-bottom: 0.25rem;
          position: relative;
        }
        .slottedControls {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 0.5rem;
        }
        .columnControls {
          position: relative;
          margin-left: auto;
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
          margin-bottom: 0.35rem;
        }
        .nestedVisibilityGroup {
          margin-top: 0.1rem;
          margin-bottom: 0.1rem;
        }
        .visibilityColumns {
          margin-left: 1rem;
        }
        table {
          border-collapse: collapse;
        }
        thead th {
          border: 1px solid #b9c5d1;
          padding: 0.25rem 0.45rem;
          background-color: #e9f0f6;
          color: #25313d;
          font-weight: 600;
          text-align: center;
        }
        thead tr:nth-child(even) th {
          background-color: #f3f7fa;
        }
        thead tr:last-child th {
          border-bottom-color: #8fa1b3;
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

  private columnGroups(column: TableColumn) {
    const groups: TableGroup[] = [];
    let parent = column.parentElement;

    while (parent && parent !== this) {
      if (parent.tagName.toLowerCase() === 'table-group') {
        groups.unshift(parent as TableGroup);
      }
      parent = parent.parentElement;
    }

    return groups;
  }

  private getColumnMeta(): ColumnMeta[] {
    const groupsByElement = new Map<TableGroup, GroupMeta>();
    const groupOccurrences = new Map<string, number>();

    return this.columns.map((column, index) => {
      const ancestors = this.columnGroups(column);
      const groups: GroupMeta[] = [];
      let parentPath: GroupPath = [];

      for (const group of ancestors) {
        const title = group.columnTitle;
        if (!title) {
          continue;
        }

        let meta = groupsByElement.get(group);
        if (!meta) {
          let path: GroupPath;
          if (group.groupId) {
            path = [['id', group.groupId]];
          } else {
            const siblingKey = JSON.stringify([parentPath, title]);
            const occurrence = groupOccurrences.get(siblingKey) ?? 0;
            groupOccurrences.set(siblingKey, occurrence + 1);
            path = [...parentPath, ['title', title, occurrence]];
          }
          meta = { key: JSON.stringify(path), title, depth: groups.length, path };
          groupsByElement.set(group, meta);
        }

        groups.push(meta);
        parentPath = meta.path;
      }

      const closest = ancestors[ancestors.length - 1];
      const legacyGroupKey = closest?.columnTitle
        ? closest.groupId || `group-${this.normalizeKey(closest.columnTitle)}`
        : '';
      return {
        column,
        key: this.columnKey(column, index),
        groups,
        legacyGroupKey
      };
    });
  }

  private migrateGroupVisibility(columns: ColumnMeta[]) {
    if (this.legacyHiddenGroupKeys.size === 0) {
      return;
    }

    // Version 1 only hid columns whose closest group matched the saved key.
    const groupsWithOtherColumns = new Set<GroupMeta>();
    for (const { groups, legacyGroupKey } of columns) {
      const directGroupCount = legacyGroupKey ? 1 : 0;
      for (const group of groups.slice(0, groups.length - directGroupCount)) {
        groupsWithOtherColumns.add(group);
      }
    }

    const migratedKeys = new Set<string>();
    for (const { key, groups, legacyGroupKey } of columns) {
      const closest = groups[groups.length - 1];
      if (closest && this.legacyHiddenGroupKeys.has(legacyGroupKey)) {
        if (groupsWithOtherColumns.has(closest)) {
          this.hiddenColumnKeys.add(key);
        } else {
          this.hiddenGroupKeys.add(closest.key);
        }
        migratedKeys.add(legacyGroupKey);
      }
    }

    for (const key of migratedKeys) {
      this.legacyHiddenGroupKeys.delete(key);
    }
  }

  private saveVisibilityState() {
    if (!this.persistKey) {
      return;
    }

    localStorage.setItem(this.persistKey, JSON.stringify({
      version: 2,
      hiddenColumns: Array.from(this.hiddenColumnKeys),
      hiddenGroups: Array.from(this.hiddenGroupKeys),
      legacyHiddenGroups: Array.from(this.legacyHiddenGroupKeys)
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
    this.hiddenGroupKeys = new Set(parsed.version === 2 ? parsed.hiddenGroups ?? [] : []);
    this.legacyHiddenGroupKeys = new Set(
      (parsed.version === 2 ? parsed.legacyHiddenGroups : parsed.hiddenGroups) ?? []
    );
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
    this.legacyHiddenGroupKeys.clear();
    this.saveVisibilityState();
  }

  private controlsSlotChanged(event: Event) {
    const slot = event.target as HTMLSlotElement;
    this.hasSlottedControls = slot.assignedElements({ flatten: true }).length > 0;
  }

  override render() {
    const filteredData = this.data.filter(row => this.rowPredicate(row));
    const nextRowKeys = new Map<unknown, symbol[]>();
    const keyedRows = filteredData.map(row => {
      const identity = this.uniqueIndex(row) ?? row;
      const occurrences = nextRowKeys.get(identity) ?? [];
      // Repeated values need distinct DOM keys that survive updates.
      const key = this.rowKeys.get(identity)?.[occurrences.length] ?? Symbol();
      occurrences.push(key);
      nextRowKeys.set(identity, occurrences);
      return { row, key };
    });
    this.rowKeys = nextRowKeys;

    const columnMeta = this.getColumnMeta();
    this.migrateGroupVisibility(columnMeta);

    const visibleColumns = columnMeta.filter(({ key, groups }) => !this.hiddenColumnKeys.has(key) && !groups.some(group => this.hiddenGroupKeys.has(group.key)));

    type HeaderCell = {
      key: string;
      title: string;
      colspan?: number;
      rowspan?: number;
    };

    type HeaderNode = {
      type: 'group' | 'column';
      key: string;
      title: string;
      children: HeaderNode[];
    };

    const root: HeaderNode = {
      type: 'group',
      key: 'root',
      title: '',
      children: []
    };

    const leafCounts = new Map<string, number>();

    const leafCount = (node: HeaderNode): number => {
      if (node.type === 'column') {
        return 1;
      }

      const cached = leafCounts.get(node.key);
      if (cached !== undefined) {
        return cached;
      }

      const count = node.children.reduce((total, child) => total + leafCount(child), 0);
      leafCounts.set(node.key, count);
      return count;
    };

    visibleColumns.forEach(({ column, key, groups }) => {
      let parentNode = root;

      groups.forEach(group => {
        let groupNode = parentNode.children.find(child => child.type === 'group' && child.key === group.key);
        if (!groupNode) {
          groupNode = {
            type: 'group',
            key: group.key,
            title: group.title,
            children: []
          };
          parentNode.children.push(groupNode);
        }
        parentNode = groupNode;
      });

      parentNode.children.push({
        type: 'column',
        key,
        title: column.columnTitle,
        children: []
      });
    });

    const maxGroupDepth = visibleColumns.reduce((max, meta) => Math.max(max, meta.groups.length), 0);
    const headerRowCount = maxGroupDepth + 1;
    const headerRows: HeaderCell[][] = Array.from({ length: headerRowCount }, () => []);

    const addHeaderCells = (nodes: HeaderNode[], depth: number) => {
      nodes.forEach(node => {
        if (node.type === 'group') {
          headerRows[depth].push({
            key: `group:${node.key}`,
            title: node.title,
            colspan: leafCount(node)
          });
          addHeaderCells(node.children, depth + 1);
        } else {
          headerRows[depth].push({
            key: `column:${node.key}`,
            title: node.title,
            rowspan: headerRowCount - depth
          });
        }
      });
    };

    addHeaderCells(root.children, 0);

    const groupMeta = Array.from(new Map(columnMeta.flatMap(meta => meta.groups).map(group => [group.key, group])).values());
    const parentGroupsHidden = (groups: { key: string }[]) => groups.some(group => this.hiddenGroupKeys.has(group.key));

    const showToolbar = this.allowHide || this.hasSlottedControls;

    return html`
      ${showToolbar ? html`
        <div class="tableControls">
          <div class="slottedControls">
            <slot name="controls" @slotchange=${this.controlsSlotChanged}></slot>
          </div>
          ${this.allowHide ? html`
            <div class="columnControls">
              <button @click=${() => this.showColumnDialog = !this.showColumnDialog} aria-label="Choose visible columns">⚙️ Columns</button>
              ${this.showColumnDialog ? html`<div class="visibilityDialog">
                <div>
                  ${repeat(columnMeta.filter(({ groups }) => groups.length === 0), (meta: { key: string; column: TableColumn }) => meta.key, (meta: { key: string; column: TableColumn }) => html`
                    <label><input type="checkbox" .checked=${!this.hiddenColumnKeys.has(meta.key)} @change=${(e: Event) => this.toggleColumn(meta.key, (e.target as HTMLInputElement).checked)} /> ${meta.column.columnTitle}</label><br />
                  `)}
                </div>
                ${repeat(groupMeta, (group) => group.key, (group) => {
                  const groupItems = columnMeta.filter((meta) => meta.groups[meta.groups.length - 1]?.key === group.key);
                  const groupChecked = !this.hiddenGroupKeys.has(group.key);
                  return html`
                    <div class=${classMap({ visibilityGroup: true, nestedVisibilityGroup: group.depth > 0 })} style=${`margin-left: ${group.depth}rem`}>
                      <label><input type="checkbox" .checked=${groupChecked} @change=${(e: Event) => this.toggleGroup(group.key, (e.target as HTMLInputElement).checked)} /> ${group.title}</label>
                      <div class="visibilityColumns">
                        ${repeat(groupItems, (meta: { key: string; column: TableColumn }) => meta.key, (meta: { key: string; column: TableColumn; groups: { key: string }[] }) => html`
                          <label><input type="checkbox" .checked=${!this.hiddenColumnKeys.has(meta.key)} ?disabled=${parentGroupsHidden(meta.groups)} @change=${(e: Event) => this.toggleColumn(meta.key, (e.target as HTMLInputElement).checked)} /> ${meta.column.columnTitle}</label><br />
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
        </div>
      ` : html`<slot name="controls" @slotchange=${this.controlsSlotChanged}></slot>`}
      <table>
          <thead>
            ${repeat(headerRows, (_row: HeaderCell[], index: number) => `header-row-${index}`, (row: HeaderCell[]) => html`
              <tr>
                ${repeat(row, (cell: HeaderCell) => cell.key, (cell: HeaderCell) => html`<th colspan=${cell.colspan ?? 1} rowspan=${cell.rowspan ?? 1}>${cell.title}</th>`)}
              </tr>
            `)}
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
