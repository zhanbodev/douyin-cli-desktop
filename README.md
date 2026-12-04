![抖音创作者工作台 · douyin-cli-desktop](docs/assets/banner.jpg)

# <img src="docs/assets/logo.png" width="44" alt="" align="absmiddle"> douyin-cli-desktop

抖音创作者工作台是一个社区开发的本地网页工具，通过抖音官方 CLI 搜索作品。选两三条同题材的视频，把点赞、评论和原文放在一起看，再把值得尝试的开头和拍摄提纲存成自己的选题卡。

## 用示例数据试一次

准备 Node.js 24 或更高版本，在仓库根目录运行：

```sh
npm ci
npm run demo
```

打开[本地工作台](http://127.0.0.1:4177)。示例数据随项目提供，第一次体验可以跳过抖音登录和模型配置。

1. 在「搜选题」搜索 **本地 AI 工具**，按发布时间筛选，切换排序，看看哪些作品值得细读。
2. 跨页勾选 **2–3 条作品**，点击「对比所选」。并排阅读标题和文案，比较发布时间、点赞和评论，看看作者各自用了什么开头。
3. 点击「手动填写选题卡」，写下目标观众、要解决的问题和拍摄提纲。保存后在「选题库」重新打开，也可以导出附有参考作品的 Markdown。

## 搜索真实作品

先按[抖音官方 CLI 安装指南](https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/douyin-open-cli-installation-guide.md)安装 `douyin-open-cli`。在项目目录运行 `npm run dev`，打开工作台，在侧栏点击「官方抖音 CLI」并按提示扫码。已在示例模式的用户也可以直接切换到「官方抖音」。

官方 CLI 的扫码凭证有效期为 1 天。工作台检测到凭证过期时，会从顶部提醒重新扫码。扫码成功后，会继续因过期中断的搜索或作品文本读取。[抖音开放平台说明](https://developer.open-douyin.com/forum/synthesize/post/6b11b48ad8bbe09fad62690b)

工作台会从官方默认安装目录和 `PATH` 查找 CLI。搜索结果可以打开抖音原作；如果结果里缺少文案，可在对比页点击「读取作品文本」，查看官方 CLI 能提供的内容。

## 用 AI 辅助拆解

打开侧栏「设置」，选择接入方式，填写配置后点击「保存并启用」。「测试连接」只发送固定的测试消息，方便在生成前检查模型能否返回所需格式。

| 接入方式 | 准备工作 |
| --- | --- |
| Codex CLI | 安装 `codex`，在终端执行 `codex login`。模型名称可留空。参见 [Codex 非交互模式](https://developers.openai.com/codex/noninteractive/)。 |
| DeepSeek Harness | 安装 `@deepseek-ai/dsh@latest`，确保终端可以运行 `dsh`。在设置页输入 DeepSeek API Key，或在启动工作台时提供 `DEEPSEEK_API_KEY`。参见 [Harness CLI](https://github.com/deepseek-ai/deepseek-harness/tree/master/apps/cli)。 |
| Claude Code | 安装 `claude` 并在终端登录。模型名称可留空。参见 [Claude Code CLI](https://code.claude.com/docs/en/cli-reference)。 |
| OpenCode | 安装 OpenCode 1.x，连接一个内置支持的供应商，填写 `opencode models` 列出的 `provider/model`。参见 [OpenCode 模型配置](https://opencode.ai/docs/models/)。 |
| Ollama 本地模型 | 启动本机 Ollama，填入 `ollama list` 中已下载的模型名。默认地址为 `http://127.0.0.1:11434`。参见 [Ollama Chat API](https://docs.ollama.com/api/chat)。 |
| Chat Completions 兼容 API | 填写服务地址、模型名称和 API Key。远程服务使用 HTTPS，本机服务支持 HTTP。 |

在对比页点击「发送所选作品并生成」时，工作台会给当前启用的模型提供**本次选中作品的标题、可用文本、发布时间和互动指标**。生成后可展开引用核对原文，再编辑选题卡。

每种接入各保留一份配置，同一时间启用一种。配置和在页面输入的 Key 保存在本地服务进程中，重启后需要重新应用，CLI 自身的登录由各工具管理。工作台从 `PATH` 调用 CLI。若找错版本，可用 `DOUYIN_DESK_CODEX_PATH`、`DOUYIN_DESK_DSH_PATH`、`DOUYIN_DESK_CLAUDE_PATH` 或 `DOUYIN_DESK_OPENCODE_PATH` 指定可执行文件的绝对路径。

## 本地数据与配置

网页和后端共用一个本机端口，抖音账号授权由官方 CLI 管理。正式选题库存放在 `.local-data/cards.json`，示例模式使用独立的 `.local-data/demo/cards.json`。

| 环境变量 | 什么时候用 |
| --- | --- |
| `PORT` | 更改默认端口 4177。例如在 macOS 或 Linux 上用 `PORT=4178 npm run demo`，可与正式模式同时运行。 |
| `DOUYIN_CLI_PATH` | 手动指定官方 CLI 可执行文件的完整路径。 |
| `DOUYIN_DESK_DATA_DIR` | 更改选题库目录。示例模式会使用该目录下的 `demo` 子目录。 |

## 开发与构建

前端使用 React、TypeScript 和 Vite，后端使用 Node.js 和 Fastify。

- `src/app/` 放应用入口组件和工作台布局，`src/features/` 按搜索、选题、连接组织页面和业务逻辑。
- `src/components/` 放共享组件，`src/lib/` 放 API 请求和分页逻辑，`src/styles/` 放基础主题、表单、表格和各功能样式。搜索结果和选题库共用 `DataTable` 和 `usePageQuery`。
- `server/routes/` 定义 HTTP 接口，`server/adapters/` 对接官方 CLI 和模型服务，`server/storage/` 保存选题卡，`server/fixtures/` 提供示例数据。
- `server/adapters/models/` 每种模型接入一个文件。适配器实现统一的 `generate` 接口，提示词、选题格式和证据检查由 `server/services/` 共用。
- `shared/` 放前后端共用的请求、响应和分页类型。

```sh
npm run typecheck
npm test
npm run build
npm start
```

`npm run dev` 适合边改边看，`npm start` 提供已构建的网页和 API。产品面向的用户和功能优先级见[功能方案](PRODUCT_PLAN.md)。
