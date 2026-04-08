# Implementation Plan: ClipFlow Workflow Editor Demo

## Technical Context
- Runtime: Browser-based React demo, intentionally structured to remain Electron-ready
- Language: TypeScript
- Tooling: Vite
- Graph editor: `@xyflow/react`
- Layout engine: `dagre`
- Icons: `lucide-react`
- Persistence: `localStorage`
- Network dependency at runtime: None

## Architecture Overview
The app is a single-screen studio workspace composed of:
- Toolbar: workflow-level actions, asset import, persistence, and run controls
- Palette sidebar: starter templates, imported assets, and categorized workflow nodes
- Canvas: node/edge editing with grid background and optional auto layout
- Inspector: schema-driven configuration for the current selection
- Execution console: run logs, progress, and transport controls

## Domain Model
- Node catalog definitions own titles, categories, ports, badges, default config, and inspector schema.
- Workflow documents persist the workflow name, nodes, edges, and imported assets.
- Run state tracks queue order, current step, progress, and time-stamped logs.

## Execution Strategy
1. Validate required node config and required incoming edges.
2. Topologically order the graph.
3. Mark runnable nodes as queued.
4. Advance one node at a time using a local timer-driven simulator.
5. Stream node state changes and text logs into the console.

## Milestones
1. Establish spec artifacts and workflow JSON contract.
2. Scaffold the React/Vite project and shared workflow types.
3. Implement the styled desktop shell and graph editing experience.
4. Implement schema-driven inspector, local assets, templates, and persistence.
5. Implement simulated execution with validation and logs.
6. Verify with a production build and document usage.

## Risks and Mitigations
- Risk: A greenfield repo could drift into an unstructured prototype.
  Mitigation: Keep catalog, persistence, and execution logic isolated from presentation.
- Risk: The user may expect real transcoding immediately.
  Mitigation: Mark processing as demo simulation in the UI and final notes.
- Risk: Graph complexity may outgrow ad hoc forms.
  Mitigation: Use schema-defined inspector fields from the first iteration.

## Proposed File Structure
```text
.specify/
  memory/constitution.md
specs/001-clipflow-workflow-demo/
  contracts/workflow-json.schema.json
  data-model.md
  plan.md
  quickstart.md
  research.md
  spec.md
  tasks.md
src/
  components/
  data/
  lib/
  types/
```
