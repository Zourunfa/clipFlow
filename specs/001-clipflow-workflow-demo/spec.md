# Feature Spec: ClipFlow Workflow Editor Demo

## Feature ID
`001-clipflow-workflow-demo`

## Created
2026-04-07

## Source Inputs
- `/Users/a1804491927/Code/open-source/ClipFlow/需求文档.md`
- Reference UI screenshot supplied by the user on 2026-04-07
- Spec Kit workflow conventions from the `github/spec-kit` repository

## Problem Statement
The requirement document asks for a lightweight desktop-oriented video editing tool that lets users orchestrate reusable workflows across import, clipping, subtitles, compression, chapters, and export. The repository currently has no application code, so the first deliverable must establish a strong workflow-centric demo that proves the interaction model before native FFmpeg and Electron execution are wired in.

## Goal
Ship a polished initial demo that lets a user assemble and configure clip-processing workflows visually, save and reload those workflows locally, and simulate batch execution with clear progress and validation feedback.

## Non-Goals for This Iteration
- Real FFmpeg transcoding, subtitle recognition, or chapter extraction
- Cross-device sync, cloud collaboration, or remote storage
- Final Electron packaging and native filesystem orchestration beyond browser file selection
- Advanced effects, timeline editing, or frame-accurate preview playback

## Primary User Stories

### Story 1: Compose a reusable workflow
As a creator, I want to drag workflow steps onto a canvas, connect them, and reorganize them so I can encode my repeatable clip-production process once.

#### Acceptance Criteria
- The app shows a categorized node palette for video, subtitle, AI, and output steps.
- Users can add nodes from the palette onto the canvas and connect compatible ports.
- Selected nodes display clearly differentiated states and open configuration details in an inspector.
- Users can auto-layout the graph when it becomes messy.

### Story 2: Configure workflow step parameters
As an editor, I want to edit node settings in one place so I can adapt a workflow for shorts, tutorials, or batch publishing without rebuilding it.

#### Acceptance Criteria
- Selecting a node opens a right-side inspector panel.
- Inspector fields are schema-driven and support text, number, textarea, toggle, select, and asset reference inputs.
- Different node types expose different defaults and port summaries.
- Deleting a selected node updates the graph safely.

### Story 3: Reuse workflow presets and local saves
As a repeat user, I want reusable presets and JSON import/export so I can keep a library of editing flows and share them between runs.

#### Acceptance Criteria
- The app includes multiple built-in workflow presets.
- Users can save the current workspace locally and recover it on reload.
- Users can export the workflow as JSON and import a previously exported document.
- Users can save the current workflow as a named local template.

### Story 4: Run a workflow with visible execution progress
As an operator, I want to simulate execution step by step so I can verify the orchestration logic before real media processing is connected.

#### Acceptance Criteria
- Users can start a workflow run from the toolbar.
- The app validates missing required inputs and blocks invalid runs with clear messages.
- During a run, nodes transition through queued, running, and success states.
- The bottom execution console shows progress, logs, and controls for pause, resume, and cancel.

### Story 5: Seed workflows with real local files
As a user evaluating the product, I want to import video files into the demo so the workflow feels grounded in my own assets.

#### Acceptance Criteria
- The toolbar supports importing one or more local video files.
- Imported files appear in a lightweight asset list with metadata.
- Video input nodes can reference imported assets from the inspector.

## Functional Requirements
- FR-1: The application must render a dark desktop-style interface with top toolbar, left palette, central canvas, right inspector, and bottom execution console.
- FR-2: The application must provide schema-defined node types covering at least video input, trim, stitch, subtitle recognition, subtitle burn-in, AI subtitle polish, compression, chapter generation, and export.
- FR-3: The application must support adding nodes from the palette and placing them on the canvas.
- FR-4: The application must support graph edges with visible directional styling between node ports.
- FR-5: The application must allow selection, deselection, deletion, and auto-layout of nodes.
- FR-6: The application must provide node-specific configuration controls in the inspector panel.
- FR-7: The application must persist the workspace name, nodes, edges, templates, and imported assets locally.
- FR-8: The application must support exporting and importing workflow JSON documents compliant with the documented contract.
- FR-9: The application must include at least three starter workflow templates aligned to the requirement document.
- FR-10: The application must validate required config fields and mandatory incoming edges before execution.
- FR-11: The application must simulate ordered workflow execution with visible status changes and textual logs.
- FR-12: The application must provide pause, resume, and cancel controls for the simulated run.
- FR-13: The application must summarize imported assets, workflow size, and execution state in the UI.
- FR-14: The application must make mocked behavior explicit in labels or helper text.
- FR-15: The application must complete a production build with no runtime dependency on external services.

## Quality Requirements
- QR-1: Initial load should feel instant on a development machine with a blank workspace.
- QR-2: The layout should remain usable between approximately 1280px and 1728px wide desktop screens.
- QR-3: Visual feedback for selected, running, blocked, and successful nodes must remain legible in the dark theme.
- QR-4: The implementation should keep node metadata centralized so new node types can be added without reworking the inspector architecture.

## Success Metrics for This Iteration
- A first-time user can assemble and run a preset workflow in under 3 minutes.
- A user can recover a saved workspace after refreshing the app without data loss.
- The app demonstrates at least one end-to-end workflow scenario spanning input, subtitle, compression, chapter, and export steps.
