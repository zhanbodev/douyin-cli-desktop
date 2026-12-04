import { pageSize, type PageResult } from '../shared/pagination.ts';
import { AppError } from './errors.ts';

export const cursorSchema = { type: 'string', pattern: '^[A-Za-z0-9_-]{1,1024}$' } as const;

export function offsetPage<Row>(rows: Row[], cursor?: string): PageResult<Row> {
  const offset = cursor === undefined ? 0 : Number(cursor);
  if ((cursor !== undefined && !/^\d+$/.test(cursor)) || !Number.isSafeInteger(offset) || offset < 0) {
    throw new AppError('PAGE_CURSOR', '分页位置无效，请回到第一页重新查询。', 400);
  }
  const next = offset + pageSize;
  return { items: rows.slice(offset, next), pageSize, nextCursor: next < rows.length ? String(next) : null, total: rows.length };
}

export function requireDemo(enabled: boolean, requested: boolean) {
  if (requested && !enabled) throw new AppError('DEMO_DISABLED', '示例数据仅在示例模式下可用。', 403);
}
