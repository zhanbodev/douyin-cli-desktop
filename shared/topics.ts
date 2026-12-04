import type { Source, Work } from './search.ts';

export const topicFields = {
  title: { label: '选题名称', limit: 180 },
  audience: { label: '目标观众', limit: 1000 },
  problem: { label: '要解决的问题', limit: 1000 },
  opening: { label: '建议开头', limit: 1500 },
  outline: { label: '拍摄提纲', limit: 3000 },
  observation: { label: '发布后观察', limit: 1500 },
} as const;

export type TopicDraft = Record<keyof typeof topicFields, string>;

export interface TopicReference {
  id: string;
  title: string;
  source: Source;
  url: string | null;
}

export interface TopicCard {
  id: string;
  draft: TopicDraft;
  references: TopicReference[];
  createdAt: string;
  updatedAt: string;
}

export type AnalysisWork = Pick<Work, 'id' | 'title' | 'publishedAt' | 'likes' | 'comments' | 'text'>;

export interface AnalysisRequest {
  source: Source;
  target: { baseUrl: string; model: string };
  works: AnalysisWork[];
}

export interface AnalysisEvidence {
  workId: string;
  excerpt: string;
  observation: string;
}

export interface AnalysisResult {
  draft: TopicDraft;
  evidence: AnalysisEvidence[];
}

export type ModelSettings = { configured: false } | { configured: true; baseUrl: string; model: string };

export function blankDraft(title = ''): TopicDraft {
  return { title, audience: '', problem: '', opening: '', outline: '', observation: '' };
}

export function topicMarkdown(draft: TopicDraft, references: TopicReference[]): string {
  const markdown = [`# ${draft.title.replace(/\s+/g, ' ').trim()}`];
  for (const key of Object.keys(topicFields) as Array<keyof TopicDraft>) {
    if (key === 'title' || !draft[key].trim()) continue;
    markdown.push(`## ${topicFields[key].label}\n\n${draft[key].trim()}`);
  }
  if (references.length > 0) {
    const links = references.map((reference) => {
      const title = reference.title.replace(/\s+/g, ' ').replace(/[\\\[\]]/g, '\\$&');
      const label = reference.source === 'sample' ? `${title}（示例）` : title;
      return reference.url ? `- [${label}](<${reference.url}>)` : `- ${label}`;
    });
    markdown.push(`## 参考作品\n\n${links.join('\n')}`);
  }
  return `${markdown.join('\n\n')}\n`;
}
