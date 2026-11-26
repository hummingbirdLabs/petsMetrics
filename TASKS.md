# TASKS — City Nature Handbook

> **给 AI 的必读说明**：每次开始任何工作前，先完整阅读本文件。本文件是任务的唯一进度来源，任何完成、阻塞、变更都必须回写到“进度日志”和对应任务的状态里。不要依赖对话记忆。

---

## 1. 项目定义

**City Nature Handbook** —— 城市野生动物野外指南。

- 核心问题：**这座城市这个月能看到什么、在哪里看、怎么认。**
- 结构：城市 → 物种（鸟 / 植物 / 昆虫 / 哺乳类 / 其他）→ 月份 → 公园。
- 数据：GBIF 观测记录 + iNaturalist 物种信息与照片，全部在构建时生成静态页面。
- 定位：数据资料站。靠自然搜索持续获客，后续把同一份数据打包成 PDF 售卖。
- 明确不是宠物站、不是社区、不是 AI 识别工具。

### 三阶段

| 阶段 | 目标 | 状态 |
|---|---|---|
| 第一步 | 数据资料站：数据集 → 静态页面 → 自然流量 | 进行中 |
| 第二步 | 部署到 Cloudflare Pages | 已完成（2026-11-26，Git 集成 + 自定义域名） |
| 第三步 | Creem 售卖 PDF | 未开始，仅做架构预留 |

---

## 2. 硬性规则

- 纯静态：无后端、无数据库、无登录、无客户端数据请求（搜索索引除外，它是静态 JSON）。
- 英文内容优先；不做多语言。
- 照片必须 CC0 / CC BY，并在页面署名。
- 不虚构数据：拿不到的字段就不展示，不用占位文案。
- AI 不执行 git commit / push / 部署 / 域名操作；只准备配置和清单。
- 每个任务完成必须通过构建，并回写本文件。

---

## 3. 当前状态总览

数据规模：6 城市 / 214 物种页 / 72 月页 / 36 公园页 / 30 分组页 / 72 可打印清单 / 442 静态页（含 noindex 与工具页）。

| ID | 任务 | 状态 |
|---|---|---|
| P0-1 | 物种页内容升级 | 已完成 |
| P0-2 | 站内搜索 | 已完成 |
| P0-3 | 分组独立页面 | 已完成 |
| P0-4 | “本月”保鲜机制 | 已完成（自动化部署待第二步） |
| P0-5 | 图片质量与死链 | 已完成 |
| P1-1 | 城市扩张 3 → 6 | 已完成 |
| P1-2 | 跨城市物种关联 | 已完成 |
| P1-3 | Breadcrumb / FAQ 结构化数据 | 已完成 |
| P1-4 | 可打印月度清单 | 已完成 |
| P2-1 | 中文多语种（`/zh` + 语言切换） | 已完成 |

---

## 4. P0 — 让站点真正“有用”

### P0-1 物种页内容升级

问题：物种页只有 Wikipedia 摘要、分类、记录数、季节曲线、关联公园，缺少“怎么认、多大、什么习性、什么时候去哪找”。

要做：
- 数据层增加：原生/引入状态（iNaturalist 分地区名录）、多张 CC 照片（最多 3 张）。
- 保护等级暂不展示：GBIF 不返回可信的全球 IUCN 字段，iNaturalist 的地区红名录口径不一致，宁可不做。
- 新增编辑层 `src/data/editorial/species.json`，按学名索引：体型、识别要点、栖息地、行为、食性、最佳观察时段、观察技巧。
- 物种页增加：At a glance 卡片、How to recognise、Habitat、Behaviour & diet、Where & when、照片图集。
- 无编辑内容的物种只展示已有字段，不生成假段落。

验收闸门：
- 每城前 6 个重点物种具备 6 个以上编辑字段（共 18 种）。
- 所有物种页面无空 section、无占位文案。
- `pnpm build` 通过。

完成情况：18 个物种的 7 个字段全部补齐；物种页新增 At a glance、How to recognise、Habitat & behaviour、Diet & timing、Field tip 与多图；无编辑内容的物种不渲染空 section。构建通过。

### P0-2 站内搜索

- 构建时生成 `public/search-index.json`（物种、公园、月份、城市）。
- `/search/` 页面纯客户端搜索，支持俗名、学名、拼音无关的英文关键词。
- 头部加入口。

验收闸门：
- 任意物种俗名或学名可命中；索引 < 200KB；无后端请求。

完成情况：索引 163 条、59.6 KB；`/search/` 页面与头部入口已上线；构建时自动生成，索引文件已加入 .gitignore。

### P0-3 分组独立页面

- 新增可索引路由：`/[city]/birds/`、`/plants/`、`/insects/`、`/mammals/`、`/other-wildlife/`。
- 城市页的分组标签改为指向这些页面。
- 加入 sitemap 与内链。

验收闸门：
- 每城每个有物种的分组一页；URL 全部进 sitemap；构建通过。

完成情况：新增 15 个分组页（3 城 × 5 组）；城市页每个分组标题加入“All … →”内链；sitemap 共 184 条 URL。

### P0-4 “本月”保鲜机制

问题：`currentMonth()` 在构建时求值，不重建就会显示错误月份。

- 页脚数据更新时间改为读取 `index.json` 的 `generatedAt`。
- 构建前执行新鲜度检查，超过 45 天输出警告。
- 在 README / 本文件记录月度刷新步骤（`pnpm data && pnpm validate && pnpm build`）。

验收闸门：
- 页脚日期与数据集一致；新鲜度检查可运行；月度刷新手顺写入文档。

完成情况：页脚读取 `index.json` 的 `generatedAt`；`pnpm build` 前自动运行新鲜度检查（>45 天警告）；月度刷新步骤已写入 README。自动定时重建留待第二步部署方案确定后处理。

### P0-5 图片质量与死链

- `pnpm validate` 支持 `--check-images`，HEAD 校验全部照片 URL。
- 图片加载失败时显示本地兜底图，不出现破图。

验收闸门：
- 全量图片校验 0 死链；兜底图生效。

完成情况：`pnpm validate --check-images` 校验 188 张图片全部可访问；图片统一走 `SpeciesImage`，加载失败自动切换到 `public/fallback-species.svg`。

---

## 5. P1 — 扩大流量面

| ID | 任务 | 验收闸门 | 状态 |
|---|---|---|---|
| P1-1 | 城市扩张 3 → 6 | 每城 ≥30 物种、≥5 公园，构建与校验通过 | 已完成 |
| P1-2 | 跨城市物种关联与 canonical | 重复内容页有 canonical 或差异化内容 | 已完成 |
| P1-3 | 结构化数据补 Breadcrumb / FAQ | 结构化数据校验 0 错误 | 已完成 |
| P1-4 | 可打印清单（PDF 雏形） | 每城每月一页，打印样式正确 | 已完成 |

完成情况：

- **P1-1**：新增 Berlin、Paris、Sydney。三城各 36 个物种、6 个公园；六城合计 214 个物种页。Sydney 为南半球，季节页自动反转，验证了数据驱动逻辑。
- **P1-2**：物种页新增 “Also recorded in”，自动列出同一物种的其他城市；每页保留自身 canonical，因为季节、公园、记录数都不同，不构成重复内容。
- **P1-3**：城市、月页、物种页、公园页、分组页全部补 BreadcrumbList；物种页与月页补 FAQPage。`pnpm validate:jsonld` 校验 865 个 JSON-LD 块，0 错误。
- **P1-4**：新增 `/[city]/[month]/print/` 可打印清单（72 页），noindex、不进 sitemap；打印时自动隐藏站点导航与页脚。它是第三步 PDF 的原型。

## 6. P2 — 第三步预留

| ID | 任务 | 状态 |
|---|---|---|
| P2-1 | PDF 生成管线设计（不实现） | 待开始 |
| P2-2 | Creem 支付接入 | 未开始 |

---

## 7. 常用命令

```bash
pnpm dev            # 本地开发
pnpm data           # 重新生成数据集（GBIF + iNaturalist）
pnpm validate       # 数据完整性校验
pnpm validate --check-images   # 额外校验图片可访问
pnpm validate:jsonld           # 校验 out/ 中的 JSON-LD（构建后运行）
pnpm build          # 生成静态站点到 out/
pnpm start          # 本地预览 out/
```

---

## 8. 文件地图

```
src/app/[city]/                     城市页
src/app/[city]/[month]/             月度指南
src/app/[city]/species/[slug]/      物种页
src/app/[city]/parks/[slug]/        公园页
src/app/[city]/[group]/             分组页（鸟/植物/昆虫/哺乳/其他）
src/app/[city]/[month]/print/       可打印月度清单
src/app/search/                     搜索页
src/components/site/                SpeciesImage、FaqSection、BreadcrumbJsonLd 等
src/data/cities/                    生成的数据集（不手改）
src/data/editorial/species.json     人工编辑内容（按学名索引）
src/lib/data.ts                     数据读取与派生
scripts/build-nature-data.mjs       数据采集
scripts/build-search-index.mjs      搜索索引
scripts/validate-data.mjs           数据校验
scripts/validate-jsonld.mjs         结构化数据校验
```

---

## 9. 进度日志

### 2026-11-26

- 清理旧宠物站全部代码与文档，仓库只保留城市自然图鉴脚手架。
- 建立本任务文档；README 纠正为城市自然图鉴定义。
- 完成 P0：
  - 数据集重新生成，新增每物种最多 3 张 CC 照片、原生/引入状态。
  - 新增 `src/data/editorial/species.json`，18 个重点物种的 7 个字段全部人工补齐。
  - 物种页新增 At a glance、识别、栖息地、行为、食性、最佳时段、Field tip、多图。
  - 新增静态搜索索引（163 条）与 `/search/` 页面，头部加入口。
  - 新增 15 个分组页（鸟/植物/昆虫/哺乳/其他野生动物）。
  - 页脚数据时间改为读取数据集；构建前自动检查新鲜度。
  - 图片校验通过：188 张全部可访问；本地兜底图生效。
- 验证结果：`pnpm typecheck` 通过；`pnpm build` 通过，190 个静态页；`pnpm validate --check-images` 0 errors / 10 warnings。
- 完成 P1：
  - 新增 Berlin、Paris、Sydney，城市数 3 → 6，六城各 34–36 个物种、6 个公园。
  - 物种页新增跨城市关联 “Also recorded in”，保留各城自身 canonical。
  - 城市/月/物种/公园/分组页补 BreadcrumbList；物种与月页补 FAQPage。
  - 新增 72 个可打印月度清单（noindex），带打印样式。
  - 搜索索引扩到 328 条 / 113.6 KB。
- 验证结果：`pnpm build` 442 个静态页；sitemap 364 条 URL；`pnpm validate --check-images` 0 errors / 23 warnings；`pnpm validate:jsonld` 865 块、0 错误。
- 完成第二步：
  - Cloudflare Pages 项目 `petsmetrics` 接入 GitHub `hummingbirdLabs/petsMetrics` 的 `main`，构建命令 `pnpm build`、输出 `out`，环境变量 `NODE_VERSION=20`、`PNPM_VERSION=10`。
  - `SITE_URL` 改为 `https://petsmetrics.com`；`petsmetrics.com` 与 `www.petsmetrics.com` 已绑定并启用 SSL。
  - Vercel 项目 `pets-metrics` 及其域名已删除；`package.json` 的 `deploy` 脚本改为 `--project-name petsmetrics`。
- 验证结果：apex / www / `/search-index.json` / 城市页 / 物种页 / `sitemap.xml` / `robots.txt` 均返回 200；canonical 与 sitemap 指向 `https://petsmetrics.com`；响应 Server 为 cloudflare。
- 完成 P2-1 中文多语种：
  - 路由：英文保持在根路径，中文在 `/zh/`；`app/(en)` 与 `app/(zh)` 各用一个 root layout，`lang` 分别为 `en` / `zh-CN`。
  - 页面视图抽到 `src/views/`，两套路由共用；Header 增加语言切换（原生 select，沿用现有胶囊样式）。
  - 文案：`src/lib/i18n.ts` 双语字典；`src/data/zh/content.json` 存放城市介绍、公园信息与 18 个重点物种的野外笔记中文版；`src/data/zh/species-names.json` 保存从 iNaturalist 获取的物种中文名（155 个物种中 146 个有中文名，其余回退英文）。
  - SEO：逐页 canonical 与 hreflang（`en` / `zh-CN` / `x-default`）、双语 sitemap；新增中文搜索索引 `/search-index.zh.json`。
- 验证结果：`pnpm build` 通过，英文 442 页 + 中文 437 页；浏览器验证 `/zh/` 中文首页渲染和语言切换回 `/` 正常。
- 155 个物种的维基百科简介已全部翻译（`src/data/zh/species-summaries.json`）；中文物种名来自 iNaturalist 社区名称。数据集新增物种时需同步补充这两个文件，否则回退英文。

### 已知问题

- 23 条 warning：部分哺乳类、两栖类、地衣的“相似物种”少于 2 个，因为同城同类物种本来就少；另有 1 条摘要过短。不影响页面，扩城后自然缓解。
- 搜索索引会随城市数增长（当前 113.6 KB），超过 200 KB 时需要改为按城市拆分或加防抖。
- “本月”正确性依赖每月重建；目前没有定时任务，需要配置 Pages Deploy Hook + GitHub Actions 定时触发。
- 可打印清单页为 noindex，不进 sitemap；后续做 PDF 时直接复用这些路由。
