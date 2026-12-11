# Future Vertex · Publishing Cloud

一个部署在 Cloudflare Pages 上的学术出版 SaaS 演示系统。覆盖「期刊站点 → 作者投稿 → 编辑初审 → 同行评审 → 编辑决定 → 出版发布」的主链路，并演示多租户隔离、角色权限与中英双语界面。

当前版本已完成 **P0 + P1-lite + P3-lite + 通用 AI Agent 工作台**：多租户工作台、完整评审写流程、作者上传 PDF 即投稿（后台异步解析、失败可重试）、作者 AI 投稿助手、审稿人 AI 预审、审稿人 AI 审稿任务、审稿人推荐、期刊政策问答、知识库 RAG，以及基于 Vercel AI SDK 的通用 AI Agent 工作台（角色会话、角色工具目录、直接写操作、Queue 后台任务、SSE 流式输出）。旧的只读编辑 Agent 仍保留；通用 Agent 可以按用户指令直接提交审稿、编辑决定和审稿邀请，并写入审计。

本仓库原为 City Nature Handbook（petsMetrics），现已整体替换为 Future Vertex；Git 历史与 Cloudflare Pages 项目保留。

- 线上地址：https://petsmetrics.com （预览：https://petsmetrics.pages.dev）
- 部署方式：前端走 Cloudflare Pages Git 集成（`main` 分支自动构建）；API 是独立 Worker `petsmetrics-api`，部署在 `api.petsmetrics.com`，用 `pnpm deploy:api` 发布。

## 项目意图（先读）

这个仓库是一个**面向学术出版场景的 SaaS 技术演示**，不是生产系统。它想回答三个问题：

1. **业务**：Future Vertex 这类学术出版平台的核心链路是什么？——期刊站点、作者投稿、编辑初审、同行评审、编辑决定、出版发布，以及多租户、角色权限、中英双语。
2. **工程**：这套系统能否用 Cloudflare 原生能力低成本跑起来？——Pages + 独立 API Worker + D1 + R2，无 ORM、无自建服务器。
3. **AI**：AI Agent 和 RAG 应该长在哪？——长在稳定的工作流和可审计的工具接口之上。当前已实现审稿人推荐、期刊政策问答、知识库 RAG、只读编辑 Agent Harness，以及通用 AI Agent 工作台：任何角色都可以创建持久会话、给 AI 派任务，AI 在角色工具目录内自主调用工具；审稿人/编辑可直接提交审稿、决定和邀请，所有写操作都带权限校验和审计。

行业参照是 ScholarOne / Editorial Manager 这类稿件与同行评审管理系统（Editorial Management System，不是 AI Agent）。它们是编辑部的 system of record；本项目的策略是先把这个 system of record 做对，再用 AI 做差异化，而不是用 Agent 替代流程和权限。

**当前边界：**

- 已完成 P0：登录、租户切换、稿件列表/详情、编辑工作台、中英双语。
- 已完成 P1-lite：作者投稿（PDF 必填 + R2 + 异步解析 + 元数据）、编辑邀请审稿人、审稿人接受/拒绝/提交意见、编辑决定、状态流转与活动审计。
- 已完成 P3-lite：作者上传 PDF 即投稿成功、后台异步解析与失败重试、作者 AI 投稿助手（基于本人稿件全文 + 期刊政策 + 匿名审稿意见的问答；无 AI 时返回相关片段）、审稿人 AI 预审（全文摘要 + AI 写作痕迹启发式；有 AI 时 LLM 分析）、审稿人 AI 审稿任务（DeepSeek + Vercel AI SDK Harness，产出结构化审稿草稿并填入审稿表单）、审稿人推荐（审稿人画像 + 语义匹配 / 关键词回退 + 利益冲突与已邀请过滤）、期刊政策问答（语义检索 + LLM 生成 + 引用；无 AI 时展示检索条款）、知识库 RAG（PDF/文本入库、切块、混合检索、引用；无 AI 时关键词回退）、只读编辑 Agent Harness。
- 已完成通用 AI Agent 工作台：`/agent` 持久会话、作者/审稿人/编辑角色工具目录、DeepSeek + AI SDK tool loop、审稿提交/编辑决定/邀请审稿人的直接写工具、`agent_sessions` + `agent_messages` 会话持久化、Queue 后台任务、SSE 流式输出与工具轨迹审计。
- 已完成 Crossref 能力：稿件详情页「参考文献核验」、`POST /api/manuscripts/:id/references/verify`、Agent 工具 `crossref_lookup_doi` / `crossref_verify_references`，以及最小 MCP 端点 `POST /api/mcp`（Streamable HTTP JSON-RPC）。
- 尚未实现：PDF 校样/批注、邮件通知与催审、修回重投、JATS/DOI、Vectorize 向量库、扫描件 OCR、专业查重/AI 检测服务、更多 MCP 外部工具（OpenAlex、ORCID、邮件/日历）、跨会话长期记忆。
- 非目标：复刻 ScholarOne 全部功能、真实支付、微服务/K8s、多区域容灾、跨租户 Agent。

## 审阅入口（给新对话中的 AI）

如果你是被要求“审阅这个工程目前的能力”，按下面的顺序读，不要先改代码：

1. 读本节 →「项目意图」→「给后续 AI 协作者」→「路线图」，建立目标与边界。
2. 以**代码为事实、README 为声明**。重点核对：`apps/api/src/routes/` 的实际接口、`migrations/0001_schema.sql` + `0003_rag.sql` + `0004_precheck.sql` + `0006_manuscript_file.sql` + `0007_manuscript_files.sql` + `0008_parse_status.sql` + `0009_agent_tasks.sql` + `0010_agent_sessions.sql` 的表结构、`packages/shared/src/index.ts` 的响应类型、`apps/web/src/pages/` 的实际页面。
3. 核对 AI 能力时，必须区分「语义/LLM 路径」与「无绑定回退」（关键词匹配、条款提取、规则 Agent）。本地默认没有 Workers AI binding，`mode` / `method` / `retrieval` 字段会暴露真实路径。
4. 核对多租户与权限时，检查每条 SQL 是否带 `tenant_id`、每个写接口是否服务端校验 membership 与角色。
5. 用 `pnpm typecheck && pnpm build` 验证可构建；需要看页面时用 `pnpm dev`（先 `pnpm db:init`）。
6. 输出能力矩阵（已实现 / 回退实现 / 未实现）、验证证据（文件与行号、命令结果）、风险与缺口；除非用户明确要求，不要直接改代码。

### 状态快照（2026-12）

| 阶段 | 状态 | 关键内容 |
| --- | --- | --- |
| P0 基础平台 | 已完成 | 登录、JWT Cookie、租户切换、稿件列表/详情、编辑工作台、中英双语 |
| P1-lite 评审写流程 | 已完成 | 作者投稿、邀请审稿人、接受/拒绝/提交意见、编辑决定、状态流转、活动审计 |
| P2 出版生产 | 未开始 | JATS/DOI、卷期编排、期刊站点配置 |
| P3-lite AI | 已完成 | PDF 存 R2 + 解析、作者 AI 投稿助手、审稿人 AI 预审、审稿人 AI 审稿任务（AI SDK Harness）、审稿人推荐、政策问答 RAG、知识库 RAG、通用 Agent 工作台、Crossref 参考文献核验 + MCP 端点、只读编辑 Agent Harness |
| P4 演示打磨 | 未开始 | 更多种子数据、性能与可访问性 |

已知的“代码就绪但本地未实测”：Workers AI 语义匹配、Llama 生成、embedding 入库、作者问答和预审的 LLM 分析需要在绑定 `AI` 后才会执行。审稿人 AI 审稿任务优先走 DeepSeek（`DEEPSEEK_API_KEY`），失败后回退 Workers AI，最后回退规则草稿；本地没有 DeepSeek key 和 AI 绑定时只能验证规则草稿。生产环境在 `apps/api/wrangler.toml` 的 `[env.production]` 中声明了 `AI` 绑定（`pnpm deploy:api` 会带上）；本地 `wrangler dev` 不加载该环境。知识库 PDF 批量入库依赖本地 Python + PyMuPDF，`/api/rag` 入库接口只接收文本；投稿页的 PDF 先保存到 R2，再由后台 `unpdf` 解析，解析失败不阻止投稿。原始 PDF 存在 R2，解析文本在解析成功后写入 R2 的 text object，D1 只存文件元数据、解析状态和 text key。部署侧仍需创建 D1、R2、绑定 `DB`/`MANUSCRIPTS`、设置 `JWT_SECRET` 并推送 `main`，详见「部署到 Cloudflare Pages」。

## 给后续 AI 协作者

- 先读本节和路线图；当前接入了可选的 Workers AI（embedding 用于推荐/政策检索/知识库/作者问稿，`@cf/meta/llama-3.3-70b-instruct-fp8-fast` 用于政策问答、作者问稿和只读编辑 Agent，兜底模型为 `@cf/meta/llama-4-scout-17b-16e-instruct`；生产环境在 `[env.production]` 中启用，本地默认不加载）；审稿人 AI 审稿任务与通用 Agent 工作台使用 Vercel AI SDK + DeepSeek（`deepseek-chat`）；通用 Agent 通过 Cloudflare Queue 跑后台任务，通过 SSE 流式输出；知识库 RAG 使用 D1 存 chunk 与 embedding JSON（演示规模），没有 Vectorize；Agent 有角色工具目录、会话持久化、工具轨迹和审计；没有 AI Gateway；已内置一个最小 MCP 端点（Crossref 工具），不是完整 MCP 网关。
- 不要为了演示而伪造 AI 能力；如果 README 或 UI 写“AI 已接入”，必须同时有真实 binding、接口和可复现的调用链。
- 多租户是硬约束：所有查询、检索、工具调用都必须带 `tenant_id`，并在服务端校验 membership；RAG 向量检索也必须先做租户过滤。
- 写操作边界：旧的审稿人 AI 审稿任务和只读编辑 Agent 仍只产出草稿；通用 AI Agent 工作台的写工具会按用户指令直接执行（提交审稿、提交编辑决定、邀请审稿人），没有二次确认弹窗，但必须在服务端校验角色/租户并写入 `activities`、`agent_messages` 审计。不要把写工具暴露给无权角色。
- 通用 Agent 的模型上下文按角色收窄：作者只能访问自己的稿件；审稿人只能访问被分配的稿件和自己的审稿记录；编辑可读匿名审稿意见但读不到机密备注；所有工具执行时重新校验，不能只依赖 prompt。
- 技术偏好：单仓库 + Cloudflare 原生（D1 / R2 / Workers AI；后续可加 Queue / AI Gateway / Vectorize）、前后端分离部署、无 ORM、最小依赖；不要引入微服务或自建服务器。
- 下一步优先级：P3 增强（Vectorize、AI Gateway、Agent 审计查看页、真实 function calling、专业查重/AI 检测接入、更多只读工具），或补 P1 增强（邮件通知、修回重投、PDF 校样）。
- 改动后至少运行 `pnpm typecheck && pnpm build`；涉及页面或 API 时用 `pnpm dev` 做端到端验证。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | Vite + React 19 + React Router 7，自研 CSS 设计系统（深海军蓝 + 电光靛蓝，Inter / 系统无衬线字体） |
| API | Hono，独立部署为 Cloudflare Worker（`api.petsmetrics.com`） |
| 数据库 | Cloudflare D1（SQLite），手写 SQL，无 ORM |
| 静态资源 | Cloudflare Pages（构建输出 `out/`），Functions 仅负责 SPA 回退 |
| 认证 | JWT（WebCrypto HMAC-SHA256）+ HttpOnly Cookie；密码 PBKDF2-SHA256 |
| AI | Workers AI（`@cf/baai/bge-m3` embedding + `@cf/meta/llama-3.3-70b-instruct-fp8-fast`，兜底 `@cf/meta/llama-4-scout-17b-16e-instruct`；生产环境启用，本地默认不加载）；DeepSeek `deepseek-chat`（审稿人 AI 审稿任务与通用 Agent 主模型，Vercel AI SDK）；通用 Agent 工作台（持久会话 + 角色工具目录 + 直接写工具 + Queue 后台任务 + SSE 流式）；作者 AI 投稿助手；审稿人全文预审；知识库 RAG（D1 chunk + embedding JSON）；只读编辑 Agent Harness；未绑定时回退关键词检索、条款展示、启发式预审与规则 Agent |

## 目录结构

```
petsMetrics/
├── apps/
│   ├── api/                # Hono API，独立部署为 Worker（api.petsmetrics.com）
│   │   ├── wrangler.toml   # Worker 名称 / D1 / R2 / 自定义域 / Workers AI
│   │   └── src/
│   │       ├── index.ts
│   │       ├── middleware/ # 会话与租户权限
│   │       ├── routes/     # auth / manuscripts / reviews / decisions / recommendations / policies / rag / precheck / author-ask / review-task / agent-harness / agent
│   │       ├── data/       # 政策知识库（静态语料）
│   │       └── lib/        # jwt / password / session / row mapping / recommendation / fulltext / harness / rag / pdf / author-ask / review-task / agent
│   └── web/                # React SPA（构建到仓库根目录 out/）
│       └── src/
├── functions/
│   └── [[path]].ts         # 仅 SPA 深链回退，不再承载 API
├── packages/shared/        # 前后端共享类型
├── migrations/             # D1 schema + demo seed + RAG/全文/预审/任务审计表
├── scripts/hash-password.mjs
├── scripts/ingest_pdf.py   # 本地批量 PDF 入库
└── wrangler.toml           # Pages 项目名 / 输出目录 / 本地 D1 与 R2 绑定（供 db 命令使用）
```

## 本地开发

前置：Node 22.22.2+、pnpm 11。

```bash
pnpm install
pnpm db:init          # 初始化本地 D1（schema + 演示数据）
pnpm dev              # 同时启动 API Worker(8787) 与 Vite(5173)
```

打开 http://localhost:5173 。

说明：

- `pnpm dev` 会先执行一次 `vite build` 产出 `out/`，随后并行启动 `wrangler dev`（`apps/api/wrangler.toml`，本地 D1/R2）与 Vite；页面由 Vite HMR 提供，`/api` 代理到 `127.0.0.1:8787`。
- 本地 D1 数据位于 `.wrangler/state/`，`pnpm db:init` 会重置并重新灌入种子数据。
- API 的本地密钥放在 `apps/api/.dev.vars`（已 gitignore）；单独启动：`pnpm dev:api` / `pnpm dev:web`。

### 知识库 RAG 批量入库（PDF）

PDF 解析放在本地脚本里，不塞进 API Worker 请求。先保持 API 运行，再执行：

```bash
python -m pip install -r scripts/requirements-rag.txt
python scripts/ingest_pdf.py \
  --email editor@vertex.demo --password demo1234 \
  --tenant ten_vertex --journal jr_fq \
  ./pdfs/*.pdf
```

脚本会逐页抽取文本，按 `[[PAGE:n]]` 标记页码，分批调用 `/api/rag/documents/:id/chunks`，最后 finalize。几百页的 PDF 建议分批跑；知识库入库接口单次请求限制 20 万字符（稿件投稿不受此限制）。扫描版 PDF 需要先做 OCR，当前脚本只抽取文本层。

入库后可以直接调 API，也可以打开 `/knowledge` 页面粘贴文本入库并提问：

```bash
# 只检索
curl -X POST http://127.0.0.1:8787/api/rag/search \
  -H 'content-type: application/json' \
  -b 'vertex_session=<cookie>' \
  -d '{"tenantId":"ten_vertex","journalId":"jr_fq","query":"数据可用性要求"}'

# 检索 + 生成 + 引用
curl -X POST http://127.0.0.1:8787/api/rag/ask \
  -H 'content-type: application/json' \
  -b 'vertex_session=<cookie>' \
  -d '{"tenantId":"ten_vertex","journalId":"jr_fq","question":"作者可以使用生成式 AI 吗？"}'
```

本地没有 `AI` binding 时，入库不生成 embedding，检索走关键词；有 AI 时自动做向量 + 关键词混合检索。

### 演示账号（密码统一为 `demo1234`）

| 邮箱 | 角色 | 能看到什么 |
| --- | --- | --- |
| `editor@vertex.demo` | 编辑（Future Vertex + Ocean Press） | 全部稿件、匿名审稿意见、审稿人负荷、期刊切换 |
| `author@vertex.demo` | 作者（Liang Chen） | 仅自己的投稿；审稿人匿名、无编辑备注 |
| `reviewer@vertex.demo` | 审稿人（Amina Yusuf） | 仅分配给自己的稿件 |
| `admin@vertex.demo` | 平台管理员 | 跨租户查看所有期刊 |
| `ocean.reviewer@vertex.demo` | 审稿人（Ocean Press） | 海洋科学方向的推荐样本 |

种子数据包含 2 个租户、3 本期刊、8 篇不同状态的稿件，以及审稿记录、编辑决定和时间线。

### 端到端演示路径（P1-lite）

1. 作者登录 → 稿件中心 → 新建投稿 → 上传 PDF 即提交成功（状态「已投稿」）→ 详情页后台解析全文，失败可重试 → 解析完成后在「AI 投稿助手」里问稿件内容、格式要求或审稿意见
2. 编辑登录 → 打开该稿件 → 查看「审稿人推荐」→ 邀请同租户审稿人 → 状态变为「审理中」
3. 审稿人登录 → 打开稿件 → 接受审稿 → AI 预审（总结全文 / 检查 AI 痕迹）→ 生成 AI 审稿草稿并填入表单 → 人工修改后提交 → 状态变为「审稿完成」
4. 编辑登录 → 打开稿件 → 提交编辑决定（接收 / 小修 / 大修 / 拒稿）→ 状态推进，并写入流转记录
5. 任意账号 → AI 期刊知识问答 → 选择期刊范围 → 提问，回答附政策来源
6. 编辑登录 → 打开稿件 → AI 编辑助手 → 总结审稿 / 起草决定信 → 填入决定面板 → 人工提交
7. 编辑登录 → 知识库页面 → 粘贴文档入库 → 提问，回答带文档、章节和页码引用；PDF 用 `scripts/ingest_pdf.py` 批量入库
8. 任意角色 → AI Agent 工作台 → 新建绑定稿件的会话 → 给任务（例如“审这篇稿子并提交”“总结审稿并提交决定”“推荐审稿人并邀请”）→ Agent 调工具并交付；写操作直接执行，审计写入会话和 `activities`

推荐优先使用审稿人画像做语义匹配；本地未配置 Workers AI 时会明确显示为「关键词匹配」，不会伪装成语义结果。政策问答和知识库问答在未配置 AI 或生成失败时，会返回检索到的条款/文档片段（`mode=extractive`、`answer=null`）；编辑 Agent 会回退为规则分析，并仍然只生成草稿。

所有写操作都会校验角色与租户，并在 `activities` 中留下审计记录。

## 部署到 Cloudflare Pages

这个仓库有两个部署目标：前端 Pages 项目 `petsmetrics`（`main` push 自动构建），后端 Worker `petsmetrics-api`（`api.petsmetrics.com`，`pnpm deploy:api` 发布）。首次接入时按顺序配置：

1. **确认前端构建配置**（Workers & Pages → petsmetrics → Settings → Builds & deployments）
   - Build command: `pnpm build`
   - Build output directory: `out`
   - Node 版本：22.22.2（`.nvmrc` 已提供；如 Pages 仍用旧版本，在环境变量里加 `NODE_VERSION=22.22.2`）
   - API 地址已写在 `apps/web/.env.production`（`VITE_API_BASE=https://api.petsmetrics.com`），无需在 Pages 面板额外配置；如需换域名，可在 Pages 环境变量里覆盖 `VITE_API_BASE`。

2. **创建 D1、R2 与 Queue**（新系统的表结构与旧站完全不同，不复用旧数据）
   ```bash
   npx wrangler d1 create vertex-db
   npx wrangler r2 bucket create vertex-manuscripts
   npx wrangler queues create petsmetrics-agent-tasks
   ```
   把输出的 `database_id` 同时填进根目录 [wrangler.toml](./wrangler.toml) 和 [apps/api/wrangler.toml](./apps/api/wrangler.toml)（后者有顶层与 `[env.production]` 两处）。API Worker 的绑定（`DB` / `MANUSCRIPTS` / `AGENT_QUEUE`）都在 `apps/api/wrangler.toml` 里，不需要再在 Pages 面板添加。

3. **初始化数据库**
   ```bash
   pnpm db:init:remote
   ```
   会先 DROP 再建表（含 `0003_rag.sql` 的 RAG 表、`0004_precheck.sql` 的全文/预审表、`0005_seed_fulltext.sql` 的演示全文、`0006_manuscript_file.sql` 的文件名字段、`0007_manuscript_files.sql` 的 R2 文件元数据表、`0008_parse_status.sql` 的异步解析状态字段、`0009_agent_tasks.sql` 的任务审计表、`0010_agent_sessions.sql` 的 Agent 会话/消息表），仅用于演示环境。

4. **设置 API 密钥**
   ```bash
   npx wrangler secret put JWT_SECRET --config apps/api/wrangler.toml
   npx wrangler secret put DEEPSEEK_API_KEY --config apps/api/wrangler.toml --env production
   ```
   本地开发用 `apps/api/.dev.vars`（已 gitignore）；把 `DEEPSEEK_API_KEY` 也放在这里即可本地调用 DeepSeek，不要把 key 提交到仓库。

5. **部署 API Worker**
   ```bash
   pnpm deploy:api
   ```
   `pnpm deploy:api` 等价于 `wrangler deploy --config apps/api/wrangler.toml --env production`，会同时应用 `[env.production]` 中的 D1 / R2 / Queue / Workers AI 绑定；部署前请确认 `petsmetrics-agent-tasks` 队列已创建。`apps/api/wrangler.toml` 已声明自定义域 `api.petsmetrics.com`；当 `petsmetrics.com` 的 DNS 在同一个 Cloudflare 账户时，部署会自动创建解析。也可以在 Dashboard → Workers → `petsmetrics-api` → Settings → Domains & Routes 手动绑定。
   验证：`curl https://api.petsmetrics.com/api/health`。

6. **Workers AI 与 DeepSeek**
   - `apps/api/wrangler.toml` 的 `[env.production.ai]` 已声明 `AI` 绑定，执行 `pnpm deploy:api` 后生产环境即启用；不需要再手动取消注释。
   - 审稿人 AI 审稿任务优先使用 DeepSeek：`[env.production.vars]` 已写 `DEEPSEEK_BASE_URL=https://api.deepseek.com`、`DEEPSEEK_MODEL=deepseek-chat`；`DEEPSEEK_API_KEY` 通过 `wrangler secret put` 设置。
   - 本地开发：在 `apps/api/.dev.vars` 加 `DEEPSEEK_API_KEY=...` 即可真跑 DeepSeek；不加载 `[env.production]`，所以 Workers AI 仍不绑定，embedding 走关键词回退。
   - 失败链：DeepSeek 超时/失败 → Workers AI 单次生成（生产有绑定）→ 规则草稿；UI 会标明实际路径。通用 AI Agent 工作台需要 DeepSeek（工具循环），未配置时返回 `deepseek_not_configured`。
   - 启用 Workers AI 后：审稿人推荐从关键词匹配切换为 `@cf/baai/bge-m3` 语义匹配；政策问答、知识库问答、作者问稿用 embedding 检索 + `@cf/meta/llama-3.3-70b-instruct-fp8-fast` 生成带引用的回答；编辑 Agent 使用同一模型生成分析与决定信草稿。`@cf/meta/llama-3.1-8b-instruct` 已从 Workers AI 模型目录移除，不要再使用。
   - 不启用也能运行：推荐显示「关键词匹配」，问答显示检索条款/片段与来源，作者问稿显示「检索片段」，审稿人任务显示「规则草稿」，编辑 Agent 显示「规则分析」。
   - 如需关闭生产 AI，删除 `[env.production.ai]` 后重新部署。
   - 模型名可以通过 `AI_CHAT_MODEL`、`AI_CHAT_FALLBACK_MODEL`、`AI_EMBEDDING_MODEL`、`AI_EMBEDDING_FALLBACK_MODEL`、`DEEPSEEK_MODEL` 覆盖；默认值在 `apps/api/wrangler.toml` 的 `[env.production.vars]`。
   - 知识库 PDF 入库脚本在本地或 CI 运行；线上投稿把 PDF 原文件存入 R2，详情页调用 `POST /api/manuscripts/:id/parse` 由 Worker 内的 `unpdf` 异步解析，抽取文本写回 R2，解析失败可重试，审稿人始终能下载原 PDF。Worker 内解析关闭了字体渲染与图片解码，并按 4 页一批抽取（文本带 `[[PAGE:n]]` 页码标记），以降低内存占用。

7. **推送前端**
   ```bash
   git push origin main
   ```
   Pages 会自动重新构建并发布到 https://petsmetrics.com ；生产构建读取 `apps/web/.env.production`，API 请求指向 `https://api.petsmetrics.com`。

**上线顺序：先部署 API 并确认 `/api/health` 可访问，再推送前端。** 反过来会让页面先去请求一个还不存在的 API。

手动部署（不走 Git 集成时）：

```bash
pnpm deploy:api   # wrangler deploy --config apps/api/wrangler.toml --env production
pnpm deploy       # pnpm build && wrangler pages deploy out --project-name petsmetrics
```

### 路由与跨域

- Pages 只服务 SPA 静态资源；`functions/[[path]].ts` 对无扩展名的 GET 请求回退到 `index.html`，保证 React Router 深链可用。
- 所有 `/api/*` 由独立 Worker 的 Hono 处理；CORS 只允许 `petsmetrics.com`、`www.petsmetrics.com`、`*.petsmetrics.pages.dev` 和本地 `5173`，并允许携带 Cookie。
- `petsmetrics.com` 与 `api.petsmetrics.com` 属于同一个站点（same-site），登录 Cookie 保持 `HttpOnly + SameSite=Lax`，生产环境自动加 `Secure`，不需要改成 `SameSite=None`。

## 设计要点

- **多租户**：`tenants → journals → manuscripts` 全链路带 `tenant_id`；服务端对每个请求做 membership 校验，不依赖前端传参。租户切换会重新签发 JWT 并重置期刊筛选。
- **角色最小权限**：编辑/主编/平台管理员看全量；作者只看自己的稿件；审稿人只看被分配的稿件。详情接口对作者与审稿人隐藏审稿人身份和编辑机密备注。
- **前后端分离部署**：SPA 在 Pages，API 在 `api.petsmetrics.com` 的独立 Worker；同站点但跨源，Worker 开启带 credentials 的 CORS。Cookie 为 `HttpOnly + SameSite=Lax`（跨子域仍属 same-site），生产环境自动加 `Secure`。
- **无 ORM**：SQL 全部显式书写并参数绑定，便于在 D1 上审阅与优化索引。
- **知识库 RAG**：`rag_documents` / `rag_chunks` 都带 `tenant_id`；切块保留章节和页码；检索先做租户/期刊过滤，再做关键词 + 可选 embedding 的混合排序；D1 版本面向演示规模，生产应换 Vectorize。
- **全文预审**：`manuscript_text` 存全文，`precheck_runs` 存审计；启发式统计 + 可选 LLM 分析；只读、按“编辑或被分配审稿人”授权，所有结果要求人工复核。
- **Agent Harness（旧编辑入口）**：工具注册 + 模型路由 + 固定工作流/有界只读执行 + `agent_runs` 审计；只读，没有写数据库工具。
- **通用 AI Agent 工作台**：`agent_sessions` + `agent_messages` 持久会话；按角色构建工具目录；`ToolLoopAgent` 自主调用工具，最多 8 步；写工具直接执行并写 `activities`/`agent_messages` 审计；后台任务走 Cloudflare Queue；流式输出走 SSE；工具执行时重新校验角色/租户/稿件归属。
- **演示级安全**：PBKDF2 迭代次数为 10,000（适配 Workers 免费计划 CPU 限制）；真实生产应提高迭代次数或改用 Argon2 / 托管身份服务。

## 路线图

- **P1 · 评审工作流（P1-lite 已完成）**：已实现 PDF 必填投稿、PDF 存 R2、后台异步解析与重试、编辑邀请审稿人、审稿人接受/拒绝/提交意见、编辑决定、状态流转与审计。剩余：PDF 校样、邮件通知与催审、修回重投、可配置审稿表单。
- **P2 · 出版生产**：JATS XML 生成、DOI mock 注册、卷期编排、期刊站点与品牌配置。
- **P3 · AI 辅助（P3-lite 已完成）**：已实现审稿人推荐、期刊政策问答（语义检索 + LLM 生成 + 引用）、知识库 RAG（文档入库 + 混合检索 + 引用）、作者 AI 投稿助手、审稿人 AI 审稿任务（Vercel AI SDK + DeepSeek）、只读编辑 Agent Harness，以及通用 AI Agent 工作台（角色会话 + 工具目录 + 直接写操作 + Queue + SSE）。剩余：Vectorize、AI Gateway、MCP、跨会话长期记忆、更多角色工具。
- **P4 · 演示打磨**：更多种子数据、性能与可访问性检查。

### AI / RAG 现状与计划（P3）

- **已实现：审稿人推荐**
  - 数据：`reviewer_profiles` 存审稿人 expertise 与 recent topics；未配置 AI 时直接用于关键词匹配。
  - 语义路径：API Worker 绑定 Workers AI 后，用 `@cf/baai/bge-m3` 生成稿件与审稿人画像的 embedding，余弦相似度排序；画像向量缓存在 D1，避免重复调用。
  - 规则：同租户过滤、排除作者本人、同单位利益冲突、已邀请或已分配审稿人；结果带匹配理由和当前审稿负荷。
  - 回退：没有 AI 绑定时自动使用关键词匹配，API 与 UI 都会标明 `lexical`，不会伪装成语义结果。
- **已实现：期刊政策问答**
  - 语料：`apps/api/src/data/policies.ts` 内置租户/期刊政策（scope、格式、评审、伦理、AI、数据、费用），不新增 D1 表，便于演示和回滚。
  - 检索：用 `@cf/baai/bge-m3` 生成问题与政策条款 embedding，在 Worker 内做余弦排序；embedding 只缓存在实例内存，不落库。
  - 生成：用 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`，严格依据命中的政策条款生成回答，要求用 [1][2] 标注来源，并使用提问语言作答。
  - 回退：未配置 AI 或生成失败时，返回检索到的条款与来源，UI 标注「检索结果」，不伪造生成回答。
  - 边界：租户 + 期刊过滤；任意成员可提问；只读，不修改政策或稿件。
- **已实现：知识库 RAG**
  - 数据：`rag_documents` + `rag_chunks`，都带 `tenant_id`；chunk 保留 `section`、`page_start`、`page_end` 和 embedding JSON。
  - 入库：页面支持一次选择多个 PDF，逐文件调用 `POST /api/rag/documents/upload`（multipart，单文件 ≤20MB，Worker 内用 `unpdf` 抽取文本，标题留空时自动使用文件名）；也支持 `POST /api/rag/documents` 建文档后分批追加文本。标题和正文都可选，但至少要有 PDF 或正文。`scripts/ingest_pdf.py` 仍可用于大批量/离线入库。
  - 检索：先按租户/期刊过滤，再做关键词（中英混合分词）+ 可选 `bge-m3` embedding 余弦的混合排序；默认 top 6，低于阈值不返回。
  - 生成：`POST /api/rag/ask` 用 Llama 基于编号片段生成回答，要求 `[1][2]` 引用；没有 AI 时返回片段与来源，`mode=extractive`。
  - 边界：D1 版本每次最多扫描 4000 个 chunk，适合演示/中小知识库；大规模语料应接 Vectorize。
- **RAG 在哪里体验**
  - 期刊政策问答：`/assistant`（侧栏「AI 期刊知识问答」），任意角色可用，回答附政策条款标题/章节。
  - 知识库问答：`/knowledge`（侧栏「知识库」）；编辑/所有者/平台管理员额外看到「入库文档」表单，可多选 PDF 直接上传（标题/正文可选），也可粘贴文本或用 `scripts/ingest_pdf.py` 批量入库。
  - 稿件内 RAG：作者详情页「AI 投稿助手」、审稿人「AI 审稿草稿」、编辑「AI 预审」都复用同一套检索（稿件全文 + 政策 + 知识库）。
  - Agent 工具：`/agent` 对话中的 `policy_search` 与 `knowledge_search` 会直接调用 RAG。
  - 注意：政策条款来自 seed 数据；知识库必须先入库，否则检索为空。作者/审稿人看不到入库表单是角色限制，不是功能缺失。
- **已实现：Crossref 参考文献核验（MCP 工具）**
  - 入口：稿件详情页「参考文献核验」卡片；接口 `POST /api/manuscripts/:id/references/verify`；作者、编辑和被分配审稿人均可运行。
  - 抽取：识别 References / Bibliography / 参考文献标题，兼容 `[1]` 编号、APA/Harvard 作者-年份和 DOI 直扫；PDF 的 `[[PAGE:n]]` 标记会被清理。
  - 核验：有 DOI 时查 Crossref `/works/{doi}`，比对题名并检查 `updated-by` 的撤稿/撤销状态；无 DOI 的条目用 `query.bibliographic` 做标题匹配（每次最多 3 条）。
  - 状态：`verified` / `matched` / `retracted` / `doi_mismatch` / `not_found` / `unavailable`（Crossref 超时）/ `unchecked`。
  - MCP：`POST /api/mcp` 提供 Streamable HTTP JSON-RPC（`initialize` / `tools/list` / `tools/call`），暴露 `crossref_lookup_doi` 与 `crossref_verify_references`；使用当前登录 Cookie 鉴权，稿件工具会校验租户与角色。
  - Agent：`crossref_lookup_doi`、`crossref_verify_references` 已加入角色工具目录，可在 `/agent` 对话中直接核验。
  - 性能：Crossref 首次调用可能较慢（本机实测 4–25s），结果按 DOI 在 Worker 实例内缓存 24h；UI 默认核验 5 条，可用 `CROSSREF_MAILTO` 配置礼貌池邮箱。
- **已实现：作者 PDF 投稿 + 异步解析 + 审稿人 AI 预审**
  - 作者上传 PDF 即投稿成功，原文件立即存入 R2；解析在后台进行，失败不阻止投稿和审稿。
  - 解析状态：`pending → parsing → ready / failed`；失败可在稿件详情页重试。
  - 原始 PDF 存入 R2（`manuscripts/{tenant}/{manuscript}/v1/original.pdf`）；解析成功后，文本写入 `extracted.txt`；D1 的 `manuscript_files` 记录文件名、大小、R2 key 和解析状态。
  - 作者、编辑和被分配审稿人可通过 `/api/manuscripts/:id/file` 下载原始 PDF，始终不受解析状态影响。
  - AI 预审只在解析状态为 `ready` 时可用；解析失败时审稿人仍可下载原 PDF 人工审稿。
  - 有 AI：先分块摘要，再用 Llama 输出结构化摘要、信号、置信度和风险提示；无 AI：返回启发式统计与抽取式摘要，`mode=heuristic`。
  - 权限：编辑或被分配的审稿人可调用；作者不能调用。审计写入 `precheck_runs`。
  - 边界：这不是查重，也不是可靠的 AI 检测；信号只能作为辅助，不能作为拒稿依据。
- **已实现：审稿人 AI 审稿任务（Harness）**
  - 入口：审稿人接受邀请后，在稿件详情页「AI 审稿草稿」生成；接口为 `POST /api/manuscripts/:id/review-task`。
  - Harness：Vercel AI SDK + DeepSeek `deepseek-chat`（Zod 结构化交付）；DeepSeek 失败或未配置时回退 Workers AI 单次生成，再失败回退规则草稿。
  - 工具：稿件元数据、全文切块检索（章节/页码/原文）、期刊政策、知识库、该审稿人自己的审稿记录；固定工作流，模型不自由选工具。
  - 隐私：不读取其他审稿人的意见、编辑机密备注或作者身份；只读，无写库工具。
  - 交付物：推荐意见、置信度、摘要、优点、主要问题、给作者的问题、审稿意见草稿、机密备注草稿、原文证据、政策引用；原文证据只保留能在稿件片段中匹配到的引用。
  - 人审：只能「填入审稿表单」，最终由审稿人修改并提交；Agent 不提交审稿。
  - 审计：写入 `agent_tasks`（角色、任务类型、provider/model、交付物、工具轨迹、token、延迟）。
- **已实现：作者 AI 投稿助手**
  - 入口：作者打开自己的稿件详情页 →「AI 投稿助手」；接口为 `POST /api/manuscripts/:id/ask`。
  - 权限：仅稿件作者本人可调用；编辑使用编辑 Agent，审稿人使用 AI 预审，三个入口互不复用。
  - 上下文：只读取该作者自己的稿件全文（优先 R2 的解析文本）、题名/摘要/关键词/状态、同期刊政策、已完成审稿的匿名意见和最近一次决定信；支持最近 4 轮追问；**不包含**审稿人姓名/单位、编辑机密备注或其他人的稿件。
  - 检索：全文结构感知切块后做中英混合关键词预选；有 AI 时加 `bge-m3` embedding 混合排序；政策检索复用 `searchPolicyCitations`。
  - 生成：Workers AI Llama 3.3 70B 基于编号上下文回答，要求 `[1][2]` 引用；无 AI 或生成失败时返回相关稿件片段、政策条款与匿名意见，`mode=extractive`，UI 标注「检索片段」。
  - 边界：只读；不预测录用结果、不替代编辑决定；全文未解析时返回 `full_text_missing`（409）。
- **已实现：通用 AI Agent 工作台**
  - 入口：`/agent`；可从稿件详情页「用 AI Agent 处理」自动创建绑定该稿件的会话。
  - 会话：`agent_sessions` + `agent_messages`，持久化消息、工具调用和工具结果；支持多轮追问。
  - 角色工具目录：作者（读自己稿件/全文/政策/知识库/匿名意见/决定）、审稿人（读被分配稿件/全文/政策/知识库/自己的审稿；接受邀请、提交审稿）、编辑（全部读 + 审稿人推荐 + 邀请审稿人 + 提交决定）。
  - 写操作：`review_submit`、`review_invite`、`decision_submit` 直接执行，没有二次确认；服务端按角色/租户/稿件归属校验，并写 `activities` 和会话消息审计。
  - 执行：Vercel AI SDK `ToolLoopAgent`，最多 8 步；DeepSeek `deepseek-chat`；支持 SSE 流式文本、工具调用/结果事件。
  - 后台任务：`POST /api/agent/sessions/:id/messages` 带 `background=true` 时写入 Cloudflare Queue，消费者执行后回写会话。
  - 隐私：作者不能读他人稿件；审稿人只能读自己的审稿记录；编辑读匿名审稿意见但不读机密备注；工具执行时重新校验。
- **已实现：只读编辑 Agent Harness**
  - 工具：`manuscript.read`、`reviews.read`（匿名、不含编辑机密备注）、`policy.search`、`knowledge.search`、`reviewers.recommend`。工具是显式注册的函数，不再是路由里的内联 SQL。
  - 模型路由：`ModelRouter` 按 `AI_CHAT_MODEL` / `AI_CHAT_FALLBACK_MODEL` 和 `AI_EMBEDDING_MODEL` / `AI_EMBEDDING_FALLBACK_MODEL` 依次尝试，响应会记录实际使用的模型；没有 AI binding 时直接走规则回退。
  - 执行：默认 `mode=workflow`，由代码决定工具顺序；可选 `mode=bounded`，让模型在工具白名单内用 JSON 协议选择工具，最多 4 步。
  - 隐私：作者身份、已分配审稿人身份和编辑机密备注**不进入模型上下文**；命中审稿人意图时，候选审稿人的姓名/单位会进入 prompt，用于推荐分析。草稿中的作者称呼由服务端在本地补全。
  - 人审：草稿只能“填入决定信”，最终提交仍走现有编辑决定接口；Agent 没有任何写数据库工具。
  - 回退：未配置 AI、生成失败或 JSON 解析失败时，使用规则分析生成摘要和模板草稿，UI 标注「规则分析」。
  - 审计：每次运行写入 `agent_runs`（租户、稿件、用户、模式、模型、工具轨迹、引用、延迟）；编辑可通过 `GET /api/agent/runs` 查看最近记录。
- **为什么暂不上 Vectorize**：政策语料和审稿人池都很小，知识库当前是演示规模；D1 里存 embedding JSON + Worker 内余弦足够跑通链路。当语料变成编辑可维护、chunk 数到数万以上，再把 embedding 写入 Vectorize 并加 `tenant_id` 元数据过滤。
- **下一步：Agent 增强**：Vectorize、AI Gateway、更多 MCP 连接器（OpenAlex、ORCID、邮件/日历）、跨会话长期记忆、更多角色工具、Agent 审计查看页；通用 Agent 的写工具已经按产品要求直接执行，修改时必须保持服务端权限校验和审计。

## 常见问题

- **Pages 构建报 `next: not found`**：项目仍在用 Next.js 框架预设。把 Build command 改为 `pnpm build`，Build output directory 改为 `out`。
- **登录接口返回 500**：API Worker 没有设置 `JWT_SECRET`。执行 `npx wrangler secret put JWT_SECRET --config apps/api/wrangler.toml`，或在 Dashboard → Workers → `petsmetrics-api` → Settings → Variables 中加密添加。
- **出现 `DB is not defined` 或 D1 相关报错**：`apps/api/wrangler.toml` 里的 `DB` 绑定没有生效，或 deployment 与配置不一致；重新执行 `pnpm deploy:api`。
- **深链 404**：确认 `functions/[[path]].ts` 已随仓库部署，且 Build output directory 指向仓库根目录的 `out/`。
- **本地首次启动失败**：先确认 `pnpm db:init` 已执行；`pnpm dev` 会自动先构建一次 `out/`，无需手动 build。
- **审稿人推荐显示“关键词匹配”**：Pages 项目没有绑定 Workers AI。添加变量名为 `AI` 的 Workers AI binding 后会自动切换为语义匹配；不配置也可正常演示。
- **政策问答显示“检索结果”**：Workers AI 未绑定或 LLM 生成失败，系统会返回检索条款与来源；绑定 `AI` 后会生成带引用的回答。
- **编辑 Agent 显示“规则分析”**：Workers AI 未绑定或生成失败，系统会用规则汇总审稿意见并生成模板草稿；绑定 `AI` 后使用 Llama 3.3 生成分析与决定信。
- **知识库问答没有结果**：先确认文档已入库且状态为 `ready`（`GET /api/rag/documents`）；如果查询与文档没有关键词/语义重合，系统会按阈值返回空，而不是硬编答案。
- **PDF 入库报错**：确认已安装 `scripts/requirements-rag.txt`、API 正在运行、账号有编辑权限；PDF 解析在本地脚本里完成，不在 Pages 请求里。
- **Agent 审计在哪看**：旧编辑 Agent 调 `GET /api/agent/runs?tenantId=...&manuscriptId=...`；通用 Agent 的会话、消息和工具轨迹在 `agent_sessions` / `agent_messages`，写操作同时写 `activities`。
- **AI Agent 工作台报 `deepseek_not_configured`**：没有配置 `DEEPSEEK_API_KEY`。本地放到 `apps/api/.dev.vars`，线上用 Cloudflare Secret 设置。
- **AI Agent 后台任务一直运行中**：确认 `petsmetrics-agent-tasks` 队列已创建、`AGENT_QUEUE` 生产绑定已部署；本地 `wrangler dev` 会模拟 Queue。
- **Agent 直接提交了审稿/决定/邀请**：这是当前产品设计，写工具不弹确认；权限和审计在服务端。若只想拿草稿，明确告诉 Agent“不要提交，只给草稿”。
- **AI 预审显示“启发式分析”或没有信号**：本地没有绑定 `AI`，系统只做重复句、模板词、句长等启发式统计；没有信号不代表稿件一定不是 AI 写作。绑定 `AI` 后会增加 LLM 全文摘要和结构化信号。
- **作者上传 PDF 失败**：只支持 PDF；上传成功即投稿成功，后台解析失败不影响审稿，可在稿件详情页重试。稿件 PDF 不做应用层字符数限制；超大 PDF 受 Cloudflare 请求体/Worker 内存约束。原始 PDF 存 R2，解析文本在解析成功后写入 R2。Worker 解析已按 4 页批处理并禁用字体渲染/图片解码；若仍卡在 `parsing`，超过 2 分钟可在详情页重试。
- **审稿人看不到 AI 预审**：只有编辑或被分配的审稿人可以使用；作者不能调用 AI 预审，但作者在自己的稿件详情页有独立的「AI 投稿助手」；稿件还必须已有全文。
- **作者 AI 投稿助手显示「检索片段」**：本地没有 Workers AI 绑定，或生成失败；系统会返回最相关的稿件片段、政策条款与匿名审稿意见，不会伪造生成回答。
- **作者 AI 投稿助手提示解析中**：PDF 全文还没 `ready`；等解析完成或由作者/编辑在详情页重试后再提问。
- **审稿人 AI 审稿草稿显示「规则草稿」**：没有配置 `DEEPSEEK_API_KEY`，且 Workers AI 不可用或生成失败；配置 DeepSeek key 后重新生成即可。
- **审稿人看不到 AI 审稿草稿**：先接受审稿邀请；只有被分配的审稿人可用；稿件还必须已完成全文解析。
- **AI 审稿草稿可以自动提交吗**：不能。AI 只生成草稿，「填入审稿表单」后必须由审稿人核对、修改并手动提交。

## 常用命令

```bash
pnpm typecheck        # 全仓库类型检查（web / api / shared）
pnpm build            # 构建 SPA 到根目录 out/
pnpm dev              # 本地全栈开发（API Worker + Vite）
pnpm deploy           # 构建并手动部署 SPA 到 Pages 项目 petsmetrics
pnpm deploy:api       # 部署 API Worker 到 api.petsmetrics.com（--env production，含 AI 绑定）
pnpm db:init          # 重置本地 D1（schema + demo data + RAG/审计表）
pnpm db:init:remote   # 重置线上 D1（危险，仅演示）
node scripts/hash-password.mjs <password>   # 生成 seed 用的密码哈希
python -m pip install -r scripts/requirements-rag.txt   # PDF 入库依赖
python scripts/ingest_pdf.py --help                     # 查看 PDF 入库参数
```
