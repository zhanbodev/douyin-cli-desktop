# 抖音创作者工作台

一个浏览器里使用的本地工具。它调用官方抖音 CLI 搜索作品，方便创作者比较参考案例和确定下一条选题。功能安排见 [功能方案](PRODUCT_PLAN.md)。

## 启动

需要 Node.js 24 或更高的受支持版本。

```sh
npm install
npm run dev
```

打开 [本地工作台](http://127.0.0.1:4177)。`npm run dev` 和 `npm start` 都运行正式模式。连接官方抖音 CLI 后可以搜索真实作品。

要用示例数据预览界面，单独运行：

```sh
npm run demo
```

示例模式会提供「示例数据」来源和试搜词。两种模式都可连接官方 CLI，示例模式保存的卡片放在 `.local-data/demo/cards.json`，正式模式保存至 `.local-data/cards.json`。

如果正式模式已占用 4177，可以用 `PORT=4178 npm run demo` 同时打开示例预览。

## 体验完整流程

1. **示例搜索。** 用 `npm run demo` 启动。试搜「本地 AI 工具」，切换排序、发布时间和分页，再打开一条作品详情。
2. **真实搜索。** 按[官方安装指南](https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/douyin-open-cli-installation-guide.md)安装 CLI。工作台识别官方默认安装位置和 `PATH`，也可以通过 `DOUYIN_CLI_PATH` 显式指定可执行文件。点击「连接抖音」，按提示扫码，再搜索自己的关键词。搜索结果和选题库默认每页 5 条，由本地服务逐页查询。
3. **比较作品。** 在搜索结果跨页勾选 2–3 条，点击「对比所选」。并排看发布时间、点赞、评论和可用文本。官方结果缺少文本时，可以单独点击「读取作品文本」。
4. **生成选题。** 在「模型设置」填写兼容 Chat Completions 的 Base URL、模型名称和 API Key。选择「发送所选作品并生成」，可展开结论核对原文。也可以直接手动填写选题卡。模型凭据只保留在本地服务进程内，服务重启后需要重新填写。
5. **保存与导出。** 编辑选题卡后保存到本机，从「选题库」重新打开或导出 Markdown。可通过 `DOUYIN_DESK_DATA_DIR` 指定数据目录，示例模式使用该目录下的 `demo` 子目录。

## 检查与构建

```sh
npm run typecheck
npm test
npm run build
npm start
```

构建后从同一个本地端口提供网页和 API。抖音账号授权由官方 CLI 管理。

## 前端列表组件

数据列表统一使用 `DataTable` 和 `usePageQuery`。新增列表时只定义列和取数接口，共用表格样式、空状态和分页控件。接口返回当前页、下一页游标以及可用的总数。
