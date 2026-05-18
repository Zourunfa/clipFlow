# Graph Report - .  (2026-04-11)

## Corpus Check
- Corpus is ~16,947 words - fits in a single context window. You may not need a graph.

## Summary
- 214 nodes · 301 edges · 22 communities detected
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 14 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## God Nodes (most connected - your core abstractions)
1. `getElectronApi()` - 14 edges
2. `ClipFlow` - 12 edges
3. `Node Catalog` - 12 edges
4. `Workflow Orchestration` - 8 edges
5. `Desktop Shell` - 8 edges
6. `getFFmpeg()` - 7 edges
7. `lucide-react Icons` - 7 edges
8. `ClipFlow Workflow Editor Demo` - 6 edges
9. `ensureAssetSessionBlob()` - 5 edges
10. `canResolveAssetSource()` - 4 edges

## Surprising Connections (you probably didn't know these)
- `Video Clipping` --semantically_similar_to--> `Smart Trim Node`  [INFERRED] [semantically similar]
  需求文档.md → 使用文档.md
- `Video Clipping` --semantically_similar_to--> `Clip Stitch Node`  [INFERRED] [semantically similar]
  需求文档.md → 使用文档.md
- `Subtitle Processing` --semantically_similar_to--> `Subtitle Recognition Node`  [INFERRED] [semantically similar]
  需求文档.md → 使用文档.md
- `Subtitle Processing` --semantically_similar_to--> `Subtitle Burn-in Node`  [INFERRED] [semantically similar]
  需求文档.md → 使用文档.md
- `Video Compression` --semantically_similar_to--> `Video Compression Node`  [INFERRED] [semantically similar]
  需求文档.md → 使用文档.md

## Hyperedges (group relationships)
- **Node Type Catalog** — video_input_node, smart_trim_node, clip_stitch_node, subtitle_recognition_node, subtitle_burnin_node, ai_subtitle_polish_node, chapter_gen_node, video_compression_node, export_node [EXTRACTED 1.00]
- **Domain Model Entities** — assetitem, workflownodedata, workflowdocument, workflowtemplate, runstate [EXTRACTED 1.00]
- **Desktop Studio Workspace Layout** — toolbar, palette_sidebar, canvas, inspector, execution_console [EXTRACTED 1.00]
- **Workflow Execution Engine** — validation, topological_sort, runstate [EXTRACTED 0.90]
- **ClipFlow Demo Workflow Execution Flow** — clipflow_workflow_editor_demo, task_scaffold_react_vite_project, task_build_desktop_style_shell, task_implement_asset_import, task_implement_workflow_validation, task_verify_production_build [EXTRACTED 1.00]
- **ClipFlow Evaluation Procedure** — clipflow_quickstart_guide, npm_install, npm_run_dev, evaluation_flow, npm_run_build [EXTRACTED 1.00]
- **Node Type Catalog** — node_catalog, video_input_node, smart_trim_node, clip_stitch_node, subtitle_recognition_node, subtitle_burnin_node, ai_subtitle_polish_node, chapter_gen_node, video_compression_node, export_node [EXTRACTED 1.00]

## Communities

### Community 0 - "App UI Shell"
Cohesion: 0.05
Nodes (1): lucide-react Icons

### Community 1 - "Workflow Core"
Cohesion: 0.09
Nodes (15): buildExecutionQueue(), cloneConfig(), createBlankWorkspace(), createDocument(), createNode(), createNodeData(), createTemplateFromWorkflow(), fileToAsset() (+7 more)

### Community 2 - "Asset & Execution"
Cohesion: 0.15
Nodes (7): emitRuntimeLog(), getConsoleMethod(), attachVcListeners(), executeWorkflowNode(), findUpstreamVideoInput(), loadIncomingVideoBytes(), resolveVideoInputBytes()

### Community 3 - "FFmpeg Executor"
Cohesion: 0.19
Nodes (15): alignToAssValue(), buildAssSubtitle(), execCompressVideo(), execExportVideo(), execStitchClips(), execSubtitleBurn(), execTrimClip(), formatSrtTime() (+7 more)

### Community 4 - "Node Types & Execution"
Cohesion: 0.14
Nodes (18): AI Subtitle Polish Node, Chapter Generation Node, Chapter Generation, Clip Stitch Node, Export Node, getFFmpeg(), Node Catalog, Schema-Driven Node Definitions (+10 more)

### Community 5 - "App Architecture"
Cohesion: 0.16
Nodes (16): Canvas, ClipFlow, dagre Layout Engine, Desktop Shell, Electron, Execution Console, FFmpeg, getElectronApi() (+8 more)

### Community 6 - "Desktop Runtime"
Cohesion: 0.26
Nodes (14): createTempPath(), getElectronApi(), isElectronRuntime(), readSourceBinary(), readTempText(), registerSourcePath(), revealPath(), runVcSubtitle() (+6 more)

### Community 7 - "Domain Model"
Cohesion: 0.15
Nodes (13): AssetItem, 批量发布准备, Execution Strategy, localStorage Persistence, Preset Templates, RunState, 短视频字幕流水线, Topological Sort (+5 more)

### Community 8 - "Asset Session"
Cohesion: 0.42
Nodes (7): canResolveAssetSource(), createAssetPreviewUrl(), ensureAssetSessionBlob(), hasAssetSessionBlob(), primeAssetSource(), resolveAssetBytes(), validateAssetReadiness()

### Community 9 - "Demo Tasks"
Cohesion: 0.29
Nodes (7): ClipFlow Workflow Editor Demo, Build Desktop-Style Shell, Create Spec Foundation, Implement Asset Import and Persistence, Implement Workflow Validation and Execution, Scaffold React/Vite Project, Verify Production Build

### Community 10 - "Timeline Panel"
Cohesion: 0.47
Nodes (3): clamp(), formatTime(), handleMouseMove()

### Community 11 - "Quickstart Guide"
Cohesion: 0.4
Nodes (5): ClipFlow Quickstart Guide, Suggested Evaluation Flow, npm install command, npm run build command, npm run dev command

### Community 12 - "Preload Bridge"
Cohesion: 1.0
Nodes (0): 

### Community 13 - "Asset Resolution"
Cohesion: 1.0
Nodes (0): 

### Community 14 - "Vite Config"
Cohesion: 1.0
Nodes (0): 

### Community 15 - "Vite Env"
Cohesion: 1.0
Nodes (0): 

### Community 16 - "Electron Types"
Cohesion: 1.0
Nodes (0): 

### Community 17 - "Dagre Types"
Cohesion: 1.0
Nodes (0): 

### Community 18 - "Desktop Studio Layout"
Cohesion: 1.0
Nodes (1): Desktop Studio Workspace Layout

### Community 19 - "Workflow Execution Engine"
Cohesion: 1.0
Nodes (1): Workflow Execution Engine

### Community 20 - "Domain Model Entities"
Cohesion: 1.0
Nodes (1): Domain Model Entities

### Community 21 - "Node Type Catalog"
Cohesion: 1.0
Nodes (1): Node Type Catalog

## Knowledge Gaps
- **31 isolated node(s):** `Video Import`, `Video Input Node`, `AI Subtitle Polish Node`, `Export Node`, `短视频字幕流水线` (+26 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Preload Bridge`** (2 nodes): `preload.js`, `handler()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Asset Resolution`** (2 nodes): `canResolveAssetSource()`, `ensureAssetSessionBlob()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Vite Config`** (1 nodes): `vite.config.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Vite Env`** (1 nodes): `vite-env.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Electron Types`** (1 nodes): `electron.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Dagre Types`** (1 nodes): `dagre.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Desktop Studio Layout`** (1 nodes): `Desktop Studio Workspace Layout`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Workflow Execution Engine`** (1 nodes): `Workflow Execution Engine`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Domain Model Entities`** (1 nodes): `Domain Model Entities`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Node Type Catalog`** (1 nodes): `Node Type Catalog`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ClipFlow` connect `App Architecture` to `App UI Shell`, `Node Types & Execution`, `Domain Model`?**
  _High betweenness centrality (0.295) - this node is a cross-community bridge._
- **Why does `lucide-react Icons` connect `App UI Shell` to `Workflow Core`, `App Architecture`?**
  _High betweenness centrality (0.236) - this node is a cross-community bridge._
- **Why does `Node Catalog` connect `Node Types & Execution` to `App Architecture`, `Domain Model`?**
  _High betweenness centrality (0.124) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `ClipFlow` (e.g. with `getElectronApi()` and `Node Catalog`) actually correct?**
  _`ClipFlow` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Are the 2 inferred relationships involving `Desktop Shell` (e.g. with `ClipFlow` and `lucide-react Icons`) actually correct?**
  _`Desktop Shell` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Video Import`, `Video Input Node`, `AI Subtitle Polish Node` to the rest of the system?**
  _31 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App UI Shell` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._