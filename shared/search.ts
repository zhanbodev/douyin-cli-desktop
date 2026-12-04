import type { PageResult } from './pagination.ts';

export type Source = 'sample' | 'official';
export type Sort = 'relevance' | 'likes' | 'newest';
export type PublishWindow = 'day' | 'week' | 'half-year' | 'all';

export interface SearchRequest {
  source: Source;
  keyword: string;
  sort: Sort;
  window: PublishWindow;
}

export interface Work {
  id: string;
  title: string;
  author: string | null;
  publishedAt: string | null;
  likes: number | null;
  comments: number | null;
  coverUrl: string | null;
  sourceUrl: string | null;
  text: string | null;
}

export interface SearchResult extends SearchRequest, PageResult<Work> {}

export interface Connection {
  installed: boolean;
  version: string | null;
  state: 'connected' | 'login-required' | 'expired' | 'unavailable';
  expiresAt?: string;
}

export type LoginResult =
  | { status: 'connected' }
  | { status: 'pending'; expiresAt: string | null; retryAfterSeconds: number; qrUrl: string };

export const publishWindows = {
  day: '近 1 天',
  week: '近 7 天',
  'half-year': '近半年',
  all: '全部时间',
} satisfies Record<PublishWindow, string>;

export const sortOptions = {
  relevance: '综合',
  likes: '最多点赞',
  newest: '最新发布',
} satisfies Record<Sort, string>;
