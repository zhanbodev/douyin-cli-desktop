import type { SearchRequest, Work } from '../../shared/search.ts';
import { AppError } from '../lib/errors.ts';

export function requireDemo(enabled: boolean, requested: boolean) {
  if (requested && !enabled) throw new AppError('DEMO_DISABLED', '示例数据仅在示例模式下可用。', 403);
}

const samples = [
  { title: '我把 AI 助手装进了自己的电脑', author: '阿澈的开发手记', hours: 32, likes: 12846, comments: 419, tags: '本地 AI 工具 开源 自部署', text: '开头先展示断网时仍能正常回答的效果。接着演示下载安装到第一次对话的过程，最后对比本地运行与云端服务的使用场景。' },
  { title: '3 个我每天都用的开源小工具', author: '一鸣做工具', hours: 60, likes: 8362, comments: 276, tags: '本地 AI 工具 开源 效率', text: '从三个日常的重复操作切入，每个场景先展示旧做法，再展示工具把流程缩短后的效果。' },
  { title: '本地模型到底要多少内存？拿三台电脑测给你看', author: '硬件小周', hours: 19, likes: 7058, comments: 518, tags: '本地 AI 工具 开源 评测', text: '先抛出相同模型的三台机器对比，再解释内存、响应速度和模型大小之间的关系。' },
  { title: '普通人第一次用本地 AI，从哪里开始', author: '橙子工作流', hours: 87, likes: 4924, comments: 182, tags: '本地 AI 工具 开源 入门', text: '用一次文档整理任务演示最短上手路径，结尾提醒用户按设备配置选择模型。' },
  { title: '不加会员，试试这套开源视频剪辑流程', author: '小北剪片', hours: 72, likes: 3646, comments: 116, tags: '本地 AI 工具 开源 视频剪辑', text: '用同一段素材演示剪切、字幕和导出，重点展示各步骤各自省下的操作。' },
  { title: '我用一个本地工具整理了 200 条灵感', author: '橙子工作流', hours: 8, likes: 2150, comments: 88, tags: '本地 AI 工具 效率 笔记', text: '先展示已经归类的选题，然后拆开展示如何把零散记录整理成一个主题。' },
  { title: '周末自己写了个小工具，给项目自动加字幕', author: '阿澈的开发手记', hours: 112, likes: 1524, comments: null, tags: '本地 AI 工具 开源 视频剪辑', text: '先展示自动字幕结果，再用一段录音说明常见识别问题与修正方式。' },
  { title: '换了四款剪辑工具，我留下了哪两款', author: '小北剪片', hours: 159, likes: 764, comments: 35, tags: '本地 AI 工具 评测 视频剪辑', text: null },
  { title: '用旧电脑搭一台家用 AI 服务器', author: '硬件小周', hours: 272, likes: 16392, comments: 604, tags: '本地 AI 工具 开源 自部署', text: '从一台闲置设备切入，记录安装、远程访问和实际功耗。' },
];

export function searchSample(request: SearchRequest, now = Date.now()): Work[] {
  const hours = { day: 24, week: 168, 'half-year': 4320, all: Infinity }[request.window];
  const terms = request.keyword.toLowerCase().split(/\s+/);
  const works: Work[] = [];

  for (const [index, sample] of samples.entries()) {
    if (sample.hours > hours) continue;
    const searchable = `${sample.title} ${sample.tags} ${sample.author}`.toLowerCase();
    if (!terms.every((term) => searchable.includes(term))) continue;
    works.push({
      id: `sample-${index + 1}`,
      title: sample.title,
      author: sample.author,
      publishedAt: new Date(now - sample.hours * 3_600_000).toISOString(),
      likes: sample.likes,
      comments: sample.comments,
      coverUrl: null,
      sourceUrl: null,
      text: sample.text,
    });
  }

  if (request.sort === 'likes') works.sort((left, right) => (right.likes ?? -1) - (left.likes ?? -1));
  if (request.sort === 'newest') {
    works.sort((left, right) => (right.publishedAt ?? '').localeCompare(left.publishedAt ?? ''));
  }
  return works;
}
