# Repository Guidelines

## Project Structure

This local web app connects a React workbench to the official Douyin CLI through a Fastify server. Check [PRODUCT_PLAN.md](PRODUCT_PLAN.md) for the current phase and its acceptance criteria.

- `src/app/` owns navigation. Put feature pages in `src/features/`, reusable controls in `src/components/ui/`, and styles in `src/styles/`. Use `DataTable` and `usePageQuery` for paginated lists across pages.
- `server/routes/` handles HTTP requests, `server/services/` holds business logic, and `server/adapters/` integrates the CLI and model providers. Give each provider its own file under `server/adapters/models/`.
- `shared/` holds request, response, and pagination types used on both sides. Runtime assets live in `public/` and README images in `docs/assets/`.

## Development Commands

Use Node.js 24 or newer. Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install dependencies from the lockfile. |
| `npm run dev` | Start local development against the official CLI on port 4177 by default. |
| `npm run demo` | Enable sample data and a separate demo card store. |
| `npm run typecheck` | Check frontend and server TypeScript. |
| `npm test` | Run all server tests. |
| `npm run build` then `npm start` | Build the client and server, then serve the production app. |

## Coding Style

Use strict TypeScript, two-space indentation, single-quoted strings, and semicolons. Name React components in PascalCase (`TopicEditor.tsx`), hooks with a `use` prefix, and multiword server modules in kebab-case (`card-store.ts`). Follow nearby code for formatting. The repository has no configured formatter or lint script.

## Testing

Place tests in `server/tests/*.test.ts` using `node:test` and `node:assert/strict`. Exercise routes with Fastify’s `app.inject()`; use temporary directories and stub CLI or model responses. Cover changed behavior, including pagination, missing fields, or expired authorization where relevant. For UI changes, check the affected flow in official and demo modes and report which used live data.

## Worktrees, Commits, and Pull Requests

Branch parallel worktrees from the same committed `dev` baseline. Follow the short, imperative commit style in history, such as `refactor: organize workbench by feature and server layer`. Target PRs to `dev`, identify the PRD requirement or related issue, and list verification results. Include a screenshot for visible UI changes. Keep API keys, CLI credentials, and local account data out of commits.

用户补充：
1. 能复用现有方法、库则复用
2. 严禁在标题下面添加功能描述、严禁在各功能下添加重复的功能描述
3. 前端组件需要遵守可复用性
4. 编写后端、前端、需要规范目录分层架构
