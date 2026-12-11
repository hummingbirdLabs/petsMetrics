# 项目进展与交接（2026-12-11）

> 给后续协作者 / 新对话的交接说明。产品与设计细节以 [README.MD](./README.MD) 为准，本文件只记录“现在做到哪、下一步是什么”。

## 当前架构

- 单仓库 pnpm workspace，仓库路径：`D:\prj2\GitHub\petsMetrics`。
- 前端：React SPA → Cloudflare Pages 项目 `petsmetrics`，正式域名 `https://petsmetrics.com`。
- 后端：Hono → 独立 Cloudflare Worker `petsmetrics-api`，域名 `https://api.petsmetrics.com`（自定义域已生效）。
- 数据：D1 `vertex-db`（远程已应用 `0008_parse_status.sql` 与 `0009_agent_tasks.sql`；`0010_agent_sessions.sql` 尚未应用到远程）；R2 `vertex-manuscripts` 存 PDF 原件与解析文本。
- AI：`apps/api/wrangler.toml` 的 `[env.production]` 已声明 `AI` 绑定、D1/R2 副本和 `AGENT_QUEUE` 队列；`pnpm deploy:api` 以 `--env production` 部署，本地 `wrangler dev` 不加载该环境，保持 AI 回退与离线可用。Workers AI chat 使用 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`，兜底 `@cf/meta/llama-4-scout-17b-16e-instruct`；`@cf/meta/llama-3.1-8b-instruct` 已从模型目录移除。
- 审稿人 AI 审稿任务与通用 AI Agent 工作台使用 Vercel AI SDK + DeepSeek `deepseek-chat`；通用 Agent 使用 `ToolLoopAgent`、`agent_sessions`/`agent_messages`、SSE 流式和 Cloudflare Queue 后台任务。
- 跨域：Worker 对 `petsmetrics.com`、`www.petsmetrics.com`、`*.petsmetrics.pages.dev`、本地 `5173` 开放带 credentials 的 CORS；Cookie 仍为 `HttpOnly + SameSite=Lax`（同站点跨子域）。
- 前端生产 API 地址写在 `apps/web/.env.production`；本地开发由 Vite 代理 `/api` → `127.0.0.1:8787`。

## 已完成

### 投稿与异步解析

- 作者上传 PDF 即投稿成功：`POST /api/manuscripts` 只把原文件写入 R2 并创建稿件，返回 201，不再依赖浏览器解析。
- 解析异步：详情页发现 `pending` 时自动调用 `POST /api/manuscripts/:id/parse`；Worker 内用 `unpdf` 从 R2 读取 PDF、抽取文本，成功后写回 R2 的 `extracted.txt`。
- 解析内存优化：pdf.js 关闭系统字体、字体渲染和图片解码，按 4 页一批抽取，并在文本中写入 `[[PAGE:n]]`；生产实测 29 页（145,629 字符）和 185 页（148,776 字符）PDF 均解析成功。
- 状态机：`pending → parsing → ready / failed`；失败可在详情页重试；`parsing` 超过 2 分钟视为过期可接管，避免 Worker 被 CPU/内存杀掉后永久卡死。
- 审稿人 / 编辑 / 作者始终可通过 `GET /api/manuscripts/:id/file` 下载原 PDF，与解析状态无关。
- AI 预审只在 `ready` 后可用；解析失败时预审返回全文不可用。

### 作者 AI 投稿助手

- 作者在自己的稿件详情页看到「AI 投稿助手」，调用 `POST /api/manuscripts/:id/ask`。
- 权限：仅稿件作者本人；编辑仍用编辑 Agent，审稿人仍用 AI 预审。
- 上下文：本人稿件全文（优先 R2 解析文本）、题名/摘要/关键词/状态、同期刊政策、已完成审稿的匿名意见、最近一次决定信；支持最近 4 轮追问；不含审稿人身份、编辑机密备注或他人稿件。
- 检索：全文切块后做中英混合关键词预选，有 AI 时加 `bge-m3` 混合排序；政策复用 `searchPolicyCitations`。
- 生成：Workers AI Llama 3.3 70B 带编号引用回答；无 AI 或生成失败时返回相关片段/条款/匿名意见（`mode=extractive`），UI 标注「检索片段」。
- 全文未解析时返回 409；本地已验证作者提问 200、非作者 403、短问题 400、未解析 409。

### 审稿人 AI 审稿任务

- 审稿人接受邀请后，在稿件详情页看到「AI 审稿草稿」，调用 `POST /api/manuscripts/:id/review-task`。
- Harness：Vercel AI SDK `generateObject` + Zod schema + DeepSeek（`deepseek-chat`）；失败回退 Workers AI 单次 JSON 生成，再失败回退规则草稿。
- 工具：稿件元数据、全文切块检索（章节/页码/原文）、政策、知识库、审稿人自己的记录；固定工作流，模型不自由选工具。
- 隐私：不读取其他审稿人意见、编辑机密备注或作者身份；只读，无写库工具。
- 交付物：推荐意见、置信度、摘要、优点、主要问题、问题清单、审稿意见草稿、机密备注草稿、原文证据、政策引用；证据只保留能在原文片段中匹配到的引用。
- 人审：只能「填入审稿表单」，审稿人修改后手动提交。
- 审计：写入 `agent_tasks`（角色、任务类型、provider/model、交付物、工具轨迹、token、延迟）。
- 本地已验证：已接受审稿人 200（DeepSeek mock 走通 generated，无 key 时 rule）、未接受 409、已提交 409、编辑/作者 403；浏览器验证生成 → 填入表单。

### 通用 AI Agent 工作台

- 入口：`/agent`；稿件详情页「用 AI Agent 处理」可自动创建绑定该稿件的会话。
- 会话：`agent_sessions` + `agent_messages`；持久化用户/助手消息、工具调用、工具结果、provider/model。
- 工具目录按角色构建：
  - 作者：稿件元数据、全文检索、政策、知识库、匿名审稿意见、决定信。
  - 审稿人：被分配稿件、全文、政策、知识库、自己的审稿记录；`review_accept`、`review_submit`。
  - 编辑：全部读 + `reviewers_recommend`、`review_invite`、`decision_submit`。
- 执行：Vercel AI SDK `ToolLoopAgent`，最多 8 步，DeepSeek `deepseek-chat`；SSE 输出 `text` / `tool-call` / `tool-result` / `done` / `error`。
- 写操作：直接执行，无二次确认；服务端重新校验角色/租户/稿件归属，写 `activities` 和会话消息审计。
- 后台任务：`background=true` 写入 `AGENT_QUEUE`，Queue 消费者执行 `runAgent` 并回写会话；本地 `wrangler dev` 可模拟。
- 本地已验证：创建会话、SSE 工具调用、`manuscript_fulltext_search` 结果持久化、`review_submit` 直接把 `rev_003` 改为 completed、后台任务返回 2 条消息；浏览器验证 `/agent` 创建会话 + 流式回复 + 工具芯片。

### 前后端拆分

- Pages 的 `functions/api/[[path]].ts` 已删除；`functions/[[path]].ts` 仅负责 SPA 深链回退。
- 新增 `apps/api/wrangler.toml`：Worker 名称、D1/R2 绑定、`api.petsmetrics.com` 自定义域；`[env.production]` 复制 D1/R2 并启用 `AI`，本地默认不加载。
- 新增 `pnpm deploy:api`（`wrangler deploy --config apps/api/wrangler.toml --env production`）；`pnpm dev:api` 仍为本地 `wrangler dev --config apps/api/wrangler.toml`。
- 本地密钥放在 `apps/api/.dev.vars`（已 gitignore）。

## 已完成的线上操作

- Worker `petsmetrics-api` 已部署，`https://api.petsmetrics.com/api/health` 返回 200。
- Worker 的 `JWT_SECRET` 已通过 `wrangler secret put` 设置（随机值，不在仓库中）。
- 远程 D1 已增加 `parse_status`、`parse_error`、`parsed_at`、`parse_started_at`、`parser` 字段。
- 远程 D1 已应用 `0009_agent_tasks.sql` 与 `0010_agent_sessions.sql`（增量，未 reset）。
- 已创建 Cloudflare Queue `petsmetrics-agent-tasks`；Worker 已部署 producer 与 consumer。
- 通用 Agent 已部署到 `petsmetrics-api`，最新版本 `f0d67439-46ba-444c-8737-a705ad256141`，绑定 `AGENT_QUEUE`、`DB`、`MANUSCRIPTS`、`AI`、DeepSeek vars。
- PDF 解析已修复：原实现一次性加载整份 PDF 并合并所有页文本，生产 Worker 被内存/CPU 杀掉，导致记录卡在 `parsing`。改为关闭字体渲染/图片解码、按 4 页批处理；生产已用 29 页和 185 页 PDF 验证成功。
- 线上已验证通用 Agent 流式会话：`reviewer3@vertex.demo` 对 `ms_002` 的只读任务，真实 DeepSeek 调用 6 个工具（`manuscript_read`、`manuscript_fulltext_search`），输出 4162 字符，工具轨迹持久化。
- 线上已验证后台 Queue 任务：`author@vertex.demo` 对 `ms_004` 提交 `background=true`，返回 202，会话从 `running` 变为 `active`，写入 2 条消息。
- 首次线上流式测试因工具名含点号被 DeepSeek 拒绝（`^[a-zA-Z0-9_-]+$`），已将工具名改为下划线格式并重新部署。
- Worker 已重新部署（`pnpm deploy:api`，`--env production`），带 `AI` 绑定与 `DEEPSEEK_BASE_URL` / `DEEPSEEK_MODEL`；`DEEPSEEK_API_KEY` 已在 Cloudflare Production 以 Secret 形式设置。
- 线上已验证审稿人任务：`reviewer3@vertex.demo` 对 `ms_002` 调用 `review-task`，`provider=deepseek`、`model=deepseek-chat`、`recommendation=major_revision`、5 条原文证据、4 条政策、latency 12.8s、1223 input / 2138 output tokens；审计写入 `agent_tasks`。
- Workers AI chat 模型已从已下线的 `@cf/meta/llama-3.1-8b-instruct` 切换为 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`，兜底 `@cf/meta/llama-4-scout-17b-16e-instruct`；线上已验证作者问稿生成中文回答、政策问答 `mode=generated`/`retrieval=semantic`、预审 `mode=generated`。
- 线上已验证：登录、`/api/auth/me`、CORS 预检。
- 已实现 Crossref 参考文献核验：稿件详情页「参考文献核验」、`POST /api/manuscripts/:id/references/verify`、Agent 工具 `crossref_lookup_doi` / `crossref_verify_references`。
- 已实现最小 MCP 端点 `POST /api/mcp`（Streamable HTTP JSON-RPC：`initialize` / `tools/list` / `tools/call`），暴露 Crossref 两个工具；使用登录 Cookie 鉴权并校验稿件租户/角色。
- 本地已验证：DOI 丰富的 27 页海洋论文（`FQ-2026-019`）5/5 DOI 核验通过；29 页 arXiv 论文无 References 标题时可通过 `[1]…[n]` 编号回退抽取并标题匹配；MCP `initialize`、`tools/list`、`tools/call` 均返回正确 JSON-RPC 结果。Crossref 首次调用本机实测 4–25s，已加 24h 实例内缓存。
- 知识库入库已支持页面多选 PDF：新增 `POST /api/rag/documents/upload`（multipart，≤20MB/文件），标题留空时用文件名、正文留空时仅入库 PDF；文本入库标题留空时用正文首行。本地实测 ICMJE（60 chunks）、两篇本刊论文、公司介绍和一段政策文本均入库成功，中文提问能命中公司介绍第 5–7 页。

## 待办

1. **提交并推送**：通用 Agent 工作台、Queue、`0010_agent_sessions.sql`、PDF 解析内存优化、模型切换、Crossref/MCP、配色与 Markdown 渲染等改动尚未 commit / push（由用户自己完成）。API 已部署旧版本，Crossref/MCP 需要重新部署后才在生产可用。
2. **推送后验证**：`/agent` → 新建绑定 `ms_002` 的会话 → 让 AI 只读总结 / 直接审稿并提交 → 检查会话、工具轨迹和审稿状态；再测试后台运行。
3. **业务回归**：在 `https://petsmetrics.com` 重新登录 → 新建投稿上传 PDF → 详情页 `pending → ready` → 下载原 PDF → 上传损坏 PDF 验证失败与重试；作者 `FQ-2026-011` 验证「AI 投稿助手」。
4. **Crossref 上线验证**：部署 API 后，在稿件详情页核验参考文献，并用 `POST /api/mcp` 的 `tools/list`/`tools/call` 验证生产可用性与延迟。
5. 生产级增强（未做）：Queue 死信/重试策略、独立解析服务/Container + OCR、跨会话长期记忆、更多 MCP 连接器（OpenAlex、ORCID、邮件/日历）。
6. Pages 项目里旧的 D1 / R2 / AI 绑定已不再使用，可择机清理。

## 验证命令

```bash
pnpm typecheck
pnpm build
pnpm dev            # API Worker 8787 + Vite 5173
curl https://api.petsmetrics.com/api/health
```

## 已知限制

- 解析在 Worker 请求内同步完成，受 Cloudflare CPU / 内存限制；已通过关闭字体渲染/图片解码 + 4 页批处理显著降低内存，但超大 PDF 或扫描件仍可能失败（扫描件无文本层会明确报错）。
- 本地 `wrangler dev` 不加载 `[env.production]`，因此本地作者问稿与预审都走抽取式/启发式回退；审稿人任务与通用 Agent 需在 `.dev.vars` 配 `DEEPSEEK_API_KEY` 才会走 DeepSeek。
- 通用 Agent 的写工具会直接执行；如果用户只想拿草稿，必须在指令里明确说“不要提交”。
- Crossref 延迟波动大（本机 4–25s），核验结果按 DOI 在 Worker 实例内缓存 24h；超时会标记 `unavailable` 而不是误判 `not_found`。
- 通用 Agent 单次运行最多 8 步、无持久长期记忆；后台任务受 Queue 消费限制和 Worker CPU 限制。
- 审稿人任务 DeepSeek 调用设置 45 秒超时、不重试；超时后回退 Workers AI/规则草稿，避免 Worker 请求挂死。
- 解析失败不影响投稿和下载，但 AI 预审、作者 AI 投稿助手与审稿人 AI 草稿不可用。
- `https://petsmetrics.pages.dev` 预览域与 API 不同站点，`SameSite=Lax` Cookie 不会发送；登录请用正式域名 `petsmetrics.com`。
- 工作区中仍有未提交改动，具体见 `git status`。
