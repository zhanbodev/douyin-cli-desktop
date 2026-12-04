import type { ReactNode } from 'react';
import { errorText } from '../../lib/api';
import type { PageControls } from '../../lib/usePageQuery';
import { Icon } from './ui';

export interface DataColumn<Row> {
  id: string;
  label: string;
  render: (row: Row) => ReactNode;
  align?: 'start' | 'end' | 'center';
  width?: string;
}

interface Props<Row> {
  label: string;
  columns: DataColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  selected?: (row: Row) => boolean;
  empty: ReactNode;
  page: PageControls;
  error?: unknown;
  warning?: string;
  toolbar?: ReactNode;
}

export function DataTable<Row>({ label, columns, rows, rowKey, selected, empty, page, error, warning, toolbar }: Props<Row>) {
  const maxPage = page.total === null ? null : Math.max(1, Math.ceil(page.total / page.pageSize));
  return <div className="data-panel" aria-busy={page.busy}>
    {toolbar && <div className="data-toolbar">{toolbar}</div>}
    {Boolean(error) && <p className="notice danger table-notice" role="alert">{errorText(error)}</p>}
    <div className="data-scroll">
      <table className="data-table" aria-label={label} style={{ minWidth: columns.length * 96 }}>
        <thead><tr>{columns.map((column) => <th key={column.id} scope="col" data-align={column.align} style={column.width ? { width: column.width } : undefined}>{column.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => <tr key={rowKey(row)} data-selected={selected?.(row) || undefined}>{columns.map((column) => <td key={column.id} data-align={column.align}>{column.render(row)}</td>)}</tr>)}
          {rows.length === 0 && <tr><td className="data-empty" colSpan={columns.length}>{page.busy ? <span className="data-loading" role="status"><i className="spinner" /> 正在加载…</span> : error ? '暂时无法加载列表。' : empty}</td></tr>}
        </tbody>
      </table>
    </div>
    {warning && <p className="table-warning" role="status">{warning}</p>}
    <nav className="pagination" aria-label={`${label}分页`}>
      <span className="page-summary" aria-live="polite">{page.busy ? '正在查询…' : `${page.total === null ? `本页 ${rows.length} 条` : `共 ${page.total} 条`} · 每页 ${page.pageSize} 条`}</span>
      <div className="page-actions">
        <button className="button secondary page-button" type="button" disabled={!page.hasPrevious || page.busy} onClick={page.previous}><Icon name="chevron-left" size={15} /> 上一页</button>
        <span className="page-position" aria-live="polite">第 {page.page}{maxPage !== null ? ` / ${maxPage}` : ''} 页</span>
        <button className="button secondary page-button" type="button" disabled={!page.hasNext || page.busy} onClick={page.next}>下一页 <Icon name="chevron-right" size={15} /></button>
      </div>
    </nav>
  </div>;
}
