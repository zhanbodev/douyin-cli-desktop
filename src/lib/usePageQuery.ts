import { useEffect, useRef, useState } from 'react';
import { pageSize, type PageResult } from '../../shared/pagination';
import { useToast } from '../components/ui/Toast';
import { errorText } from './api';

interface Position<Query> {
  query: Query;
  index: number;
  cursors: Array<string | undefined>;
}

export interface PageControls {
  page: number;
  pageSize: number;
  total: number | null;
  busy: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  previous(): void;
  next(): void;
}

export function usePageQuery<Query, Row, Result extends PageResult<Row> = PageResult<Row>>(
  loadPage: (query: Query, cursor: string | undefined, signal: AbortSignal) => Promise<Result>,
  onError?: (error: unknown) => boolean,
) {
  const { notify } = useToast();
  const request = useRef<AbortController | null>(null);
  const attempted = useRef<Position<Query> | null>(null);
  const [loaded, setLoaded] = useState<{ page: Result; position: Position<Query> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => () => request.current?.abort(), []);

  function reset() {
    request.current?.abort();
    attempted.current = null;
    setLoaded(null);
    setError(null);
    setBusy(false);
  }

  function run(position: Position<Query>) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    attempted.current = position;
    setBusy(true);
    setError(null);
    void loadPage(position.query, position.cursors[position.index], controller.signal).then((page) => {
      if (controller.signal.aborted) return;
      setLoaded({ page, position });
      if (page.paginationWarning) notify({ tone: 'warning', message: page.paginationWarning });
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setError(cause);
      if (!onError?.(cause)) notify({ tone: 'error', message: errorText(cause) });
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
  }

  function first(query: Query) {
    setLoaded(null);
    run({ query, index: 0, cursors: [undefined] });
  }

  const position = loaded?.position;
  const nextCursor = loaded?.page.nextCursor;
  const controls: PageControls = {
    page: (position?.index ?? 0) + 1,
    pageSize: loaded?.page.pageSize ?? pageSize,
    total: loaded?.page.total ?? null,
    busy,
    hasPrevious: Boolean(position && position.index > 0),
    hasNext: Boolean(nextCursor),
    previous() {
      if (busy || !position || position.index === 0) return;
      run({ ...position, index: position.index - 1 });
    },
    next() {
      if (busy || !position || !nextCursor) return;
      run({ ...position, index: position.index + 1, cursors: [...position.cursors.slice(0, position.index + 1), nextCursor] });
    },
  };

  return {
    data: loaded?.page ?? null,
    controls,
    error,
    first,
    reset,
    retry() { if (attempted.current) run(attempted.current); },
  };
}
