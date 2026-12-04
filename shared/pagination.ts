export const pageSize = 5;

export interface PageQuery {
  cursor?: string;
}

export interface PageResult<Row> {
  items: Row[];
  pageSize: number;
  nextCursor: string | null;
  total: number | null;
  paginationWarning?: string;
}
