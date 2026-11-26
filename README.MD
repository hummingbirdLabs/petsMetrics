# City Nature Handbook

城市野生动物野外指南：把 GBIF + iNaturalist 的开放观测数据在构建时展开成静态页面，回答“这座城市这个月能看到什么、在哪里看、怎么认”，靠自然搜索持续获客，后续把同一份数据打包成 PDF 出售。

**Live:** https://petsmetrics.com (Cloudflare Pages preview: https://petsmetrics.pages.dev)

**当前规模:** 6 个城市、214 个物种页、72 个月度指南、36 个公园页、30 个分组页、72 个可打印清单，共 442 个静态页。

## 分阶段目标

| 阶段 | 目标 | 状态 |
|---|---|---|
| 第一步 | 数据资料站：数据集 → 静态页面 → 自然流量 | 进行中（P0 已完成） |
| 第二步 | 部署到 Cloudflare Pages | 待执行（部署动作由用户完成） |
| 第三步 | 用 Creem 售卖 PDF | 未开始（架构上预留） |

### 第一步 — 数据资料站

- 内容本身具备搜索价值，不投广告，靠长尾自然流量持续获客。
- 一份结构化数据集是唯一事实来源。城市、月份、物种、公园、分组页面全部在构建时从数据集生成，页面规模随数据增长自动扩张。
- 无登录、无后端、无数据库；唯一的客户端请求是静态搜索索引 `/search-index.json`。

### 第二步 — Cloudflare

- `next build` 输出 `out/`，托管在 Cloudflare Pages。
- 纯静态，运行时零成本。

### 第三步 — Creem

- 用 Creem 卖 PDF：城市年度手册、月度清单、公园清单等可下载资料。
- 现在不实现。只在架构上预留：PDF 应当是同一份数据集的另一种渲染产物，而不是人工另写一份文档。

---

## 工作文档

**所有任务、状态、验收闸门和进度日志都在 [TASKS.md](./TASKS.md)。开始任何工作前先读它。**

下面的技术文档只描述代码与数据管线本身。

---

## Stack

- Next.js 14 (App Router, `output: 'export'`)
- Tailwind CSS
- Static JSON dataset committed under `src/data/cities`
- Bilingual routing: English at `/`, Chinese at `/zh/`
- Cloudflare Pages for hosting

No database, no server runtime. The only client-side fetch is the static
search index at `/search-index.json`.

---

## Local development

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build        # freshness check + search index + writes ./out
pnpm start        # serve ./out locally
```

`pnpm build` runs three steps: `scripts/check-freshness.mjs` (warns when the
dataset is older than 45 days), `scripts/build-search-index.mjs` (writes
`public/search-index.json`) and `next build`.

## Rebuilding the dataset

The site ships with a committed dataset. To refresh it:

```bash
pnpm data
pnpm validate
pnpm validate --check-images   # optional: HEAD-check every photo URL
```

The site is fully static, so "what is in season now" is only correct while the
build is recent. Rebuild at least once a month so the current-month pages match
the calendar.

### Where the data comes from

| What you see on the site | Source | Exact API |
|---|---|---|
| Species ranking per city | GBIF | `GET https://api.gbif.org/v1/occurrence/search` |
| Month-by-month seasonality | GBIF | same endpoint, one call per month, `facet=speciesKey` |
| Taxonomy (family, order, class) | GBIF | `GET https://api.gbif.org/v1/species/{key}` |
| Common names, short description | iNaturalist | `GET https://api.inaturalist.org/v1/taxa?q={name}&rank=species`, then `GET /v1/taxa/{id}` |
| Species photo | iNaturalist | `GET https://api.inaturalist.org/v1/observations?taxon_id={id}&photo_license=cc0,cc-by&quality_grade=research&order_by=votes&per_page=1` |
| Extra gallery photos (up to 3, CC0 / CC BY only) | iNaturalist | `taxon_photos` on `GET /v1/taxa/{id}` |
| Native / introduced status | iNaturalist | `listed_taxa` on `GET /v1/taxa/{id}`, matched by place |
| Image files | iNaturalist Open Data S3 | `https://inaturalist-open-data.s3.amazonaws.com/photos/{id}/{size}.jpg` |
| Park locations & map | OpenStreetMap | curated coordinates in `CITIES`; map embed via `openstreetmap.org/export/embed.html` |
| Field notes (size, identification, habitat, behaviour, diet, timing, tips) | Local editorial file | `src/data/editorial/species.json`, keyed by scientific name |

Important details:

- Descriptions are Wikipedia text rendered by iNaturalist (`wikipedia_summary`),
  not a direct Wikipedia API call.
- Wikidata is **not** used in the current pipeline.
- OSM Overpass is **not** called at build time. Parks are a curated list with
  coordinates and a search radius; GBIF is queried around each point.
- GBIF query parameters: `country`, `decimalLatitude` / `decimalLongitude`
  bounding box, `hasCoordinate=true`, `taxonRank=SPECIES`,
  `basisOfRecord=HUMAN_OBSERVATION`, `year=2018,2026`, `month`, `limit=0`,
  `facet=speciesKey`, `facetLimit=500`.

### Data flow

1. 12 monthly GBIF facet queries per city produce a species × month count table.
2. Species are ranked and selected with per-group quotas (birds, plants,
   insects, mammals, other wildlife).
3. Each selected species gets a GBIF species record, an iNaturalist taxon record
   and one CC0 / CC BY photo.
4. Each park gets a GBIF facet query within its configured radius.
5. The script derives seasonality, similar species and park associations, then
   writes `src/data/cities/{city}.json`.
6. `next build` reads the JSON and generates every page statically.

Every request is cached in `scripts/.cache` (gitignored), so re-runs are cheap.
The generated JSON is deterministic and safe to commit.

### Adding a city

1. Add an entry to `CITIES` in `scripts/build-nature-data.mjs` (bbox, intro,
   curated parks with coordinates).
2. Run `pnpm data`.
3. Run `pnpm build`.

All city, month, species and park routes are generated automatically from the
new JSON file.

---

## Optional enrichments (not used in the current build)

The scaffold deliberately keeps its dependency surface small: GBIF + iNaturalist only.
Two open APIs are worth adding in later phases. They are documented here so the
next iteration does not have to rediscover the endpoints or the caveats.

### Wikidata — multilingual names, conservation status, cross-database IDs

**Status:** not called at build time. **Licence:** CC0.

Use it when:

- adding non-English locales (labels and aliases per language);
- showing IUCN conservation status when GBIF returns an empty
  `iucnRedListCategory`;
- reconciling species IDs across GBIF, iNaturalist, NCBI and Wikipedia.

Endpoints:

- Search entities:
  `https://www.wikidata.org/w/api.php?action=wbsearchentities&search={name}&language=en&format=json`
- SPARQL query service:
  `https://query.wikidata.org/sparql?query={SPARQL}&format=json`
- Entity JSON:
  `https://www.wikidata.org/wiki/Special:EntityData/{QID}.json`

Useful properties:

| Property | Meaning |
|---|---|
| P225 | taxon name |
| P171 | parent taxon |
| P141 | IUCN conservation status |
| P3151 | iNaturalist taxon ID |
| P846 | GBIF taxon ID |
| P685 | NCBI taxonomy ID |
| P18 | image (Wikimedia Commons) |
| P373 | Commons category |

Example SPARQL — labels and conservation status for a GBIF taxon key:

```sparql
SELECT ?taxon ?taxonLabel ?statusLabel WHERE {
  ?taxon wdt:P846 "2495455" .
  OPTIONAL { ?taxon wdt:P141 ?status . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
```

Caveats:

- Coverage and freshness vary; conservation status can be unsourced or stale.
- Do **not** use it as the primary taxonomy source — GBIF stays authoritative.
- Wikidata is best used as an enrichment layer, not as the pipeline's backbone.

### OpenStreetMap Overpass — automatic park discovery and real boundaries

**Status:** not called at build time. Parks are curated manually in `CITIES`.
**Licence:** ODbL (attribution required; derived databases share alike).

Use it when:

- adding a city without hand-picking parks;
- replacing search radii with real park polygons for species lists;
- adding entrances, trails, toilets and public-transport stops to park pages.

Endpoint:

`POST https://overpass-api.de/api/interpreter` with a `data=<query>` body.
Mirrors exist (for example `overpass.kumi.systems`); use them if the main
instance is rate-limited.

Example — find parks and protected areas in a city bounding box:

```overpassql
[out:json][timeout:60];
(
  way["leisure"="park"](51.28,-0.51,51.70,0.33);
  relation["leisure"="park"](51.28,-0.51,51.70,0.33);
  way["leisure"="nature_reserve"](51.28,-0.51,51.70,0.33);
  relation["boundary"="protected_area"](51.28,-0.51,51.70,0.33);
);
out tags center;
```

Example — entrances and toilets around a park centre:

```overpassql
[out:json][timeout:25];
(
  node["entrance"](around:800,51.5073,-0.1657);
  node["amenity"="toilets"](around:800,51.5073,-0.1657);
);
out body;
```

Integration notes:

- Convert a park polygon to WKT (longitude-latitude order) and pass it to GBIF
  as `geometry=POLYGON((...))` to get species recorded inside the real boundary.
- Simplify large polygons before sending; GBIF rejects oversized geometries.
- Respect the Overpass usage policy: one request at a time, cache results, and
  set a descriptive `User-Agent`.
- Because OSM is ODbL, attribute OpenStreetMap and keep any redistributed
  derived database open.

Why it is not used yet:

- The launch cities have well-known parks, so curated coordinates produce
  better pages than automated extraction.
- Overpass adds a fragile build-time dependency; the current pipeline stays
  reproducible with GBIF + iNaturalist only.

---

## Deploying to Cloudflare Pages

### Option A — Git integration (recommended)

Connect the repository in the Cloudflare dashboard and use:

- Framework preset: **Next.js (Static HTML Export)**
- Build command: `pnpm build`
- Build output directory: `out`
- Environment variables: `NODE_VERSION=20`, `PNPM_VERSION=10`

`wrangler.toml` declares `name = "petsmetrics"` and
`pages_build_output_dir = "./out"`.

### Option B — CLI

```bash
pnpm build
npx wrangler pages deploy out --project-name petsmetrics
```

The first run will open a browser to authenticate Wrangler.

### Domain

The site runs on `https://petsmetrics.com` (project `petsmetrics`, preview at
`https://petsmetrics.pages.dev`). Both the apex and `www` are attached in
Cloudflare. Canonical URLs, the sitemap and Open Graph tags all derive from
`SITE_URL` in `src/constants/index.ts`, so update it and redeploy if the domain
ever changes.

---

## Project structure

```
src/
  app/(en)/            English routes at the site root
  app/(zh)/zh/         Chinese routes under /zh
  views/               shared page views, rendered by both language trees
  components/site/     header, language switcher, footer, species card,
                       season bar, group view, search client, JSON-LD
  data/cities/         generated dataset (one JSON per city + index)
  data/editorial/      hand-written field notes, keyed by scientific name
  data/zh/             Chinese copy (cities, parks, field notes), species names
                       and translated species summaries
  lib/i18n.ts          dictionaries, locale helpers, localized formatting
  lib/                 types and data helpers
scripts/
  build-nature-data.mjs   GBIF + iNaturalist ingestion
  build-zh-names.mjs      fetches Chinese species names from iNaturalist
  build-search-index.mjs  builds /search-index.json and /search-index.zh.json
  check-freshness.mjs     warns when the dataset is stale
  validate-data.mjs       dataset integrity checks (+ optional image check)
public/
  _headers                Cloudflare cache & security headers
  fallback-species.svg    shown when a remote photo fails to load
wrangler.toml             Cloudflare Pages project config
TASKS.md                  task list, gates and progress log
```

---

## Languages

English is served from `/`, Chinese from `/zh/`; both are generated at build
time with `hreflang`, per-language canonical URLs and their own search index.

- UI strings, month/group/season labels live in `src/lib/i18n.ts`.
- Chinese city intros, park copy and field notes live in `src/data/zh/content.json`.
- Chinese species names live in `src/data/zh/species-names.json` and are fetched
  from iNaturalist (`node scripts/build-zh-names.mjs`) after the dataset changes.
  Species without a Chinese name fall back to the English common name.
- Chinese species summaries live in `src/data/zh/species-summaries.json`. All 155
  species in the current dataset are translated; new species need an entry there.

---

## Editorial rules

- Photos must be CC0 or CC BY, with the photographer credited on-page.
- Descriptions are adapted from Wikipedia (CC BY-SA) and linked back.
- Seasonality is an observation-derived index, not a guarantee.
- The guide is for observation only: never disturb wildlife or pick plants.
