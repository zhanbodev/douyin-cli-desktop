import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { TopicCard, TopicDraft, TopicReference } from '../../shared/topics.ts';
import { AppError } from '../lib/errors.ts';

export function createCardStore(directory: string) {
  const filepath = join(directory, 'cards.json');
  let writes: Promise<unknown> = Promise.resolve();

  async function list(): Promise<TopicCard[]> {
    let stored: unknown;
    try {
      stored = JSON.parse(await readFile(filepath, 'utf8'));
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return [];
      throw new AppError('CARDS_READ', '无法读取本机选题库，请检查选题文件和目录权限。', 500);
    }
    if (!Array.isArray(stored)) throw new AppError('CARDS_READ', '选题文件格式有误，请检查本机选题库。', 500);
    return stored;
  }

  function save(id: string, draft: TopicDraft, references: TopicReference[]): Promise<TopicCard> {
    const operation = writes.then(async () => {
      const cards = await list();
      const previous = cards.find((card) => card.id === id);
      const now = new Date().toISOString();
      const card: TopicCard = { id, draft, references, createdAt: previous?.createdAt ?? now, updatedAt: now };
      const next = [card, ...cards.filter((stored) => stored.id !== id)];
      const temporaryPath = join(directory, `.cards-${randomUUID()}.tmp`);
      try {
        await mkdir(directory, { recursive: true, mode: 0o700 });
        await writeFile(temporaryPath, `${JSON.stringify(next, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
        await rename(temporaryPath, filepath);
      } catch {
        await rm(temporaryPath, { force: true }).catch(() => {});
        throw new AppError('CARDS_WRITE', '无法保存到本机选题库，请检查目录权限后重试。', 500);
      }
      return card;
    });
    writes = operation.catch(() => {});
    return operation;
  }

  return { list, save };
}
