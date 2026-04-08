# ClipFlow Constitution

## Purpose
ClipFlow exists to turn multi-step video editing work into reusable local workflows. Every change should make workflow authoring clearer, execution feedback faster, and future FFmpeg/Electron integration easier.

## Product Principles

### 1. Workflow First
The workflow editor is the product center of gravity. Import, trim, subtitle, compress, chapter, and export capabilities must compose as nodes before they become standalone screens.

### 2. Honest Demo Boundaries
This repository may ship simulations before real media processing. The UI must clearly communicate when a capability is mocked, queued, or ready for native execution so users never mistake a demo flow for completed processing logic.

### 3. Local-First and Desktop-Ready
All current behaviors must work without network access. State persistence, file import, workflow templates, and run history should rely on local browser or desktop primitives so the same domain model can later move into Electron with minimal churn.

### 4. Schema-Driven Extensibility
Node definitions, inspector fields, ports, defaults, and execution metadata should come from typed schemas rather than hard-coded per-screen conditionals. Adding a new workflow step should mostly mean adding metadata and a small adapter.

### 5. Fast Feedback and Recoverability
The app should always expose the current workflow state, selected node settings, execution progress, and next action. Saving, restoring, importing, exporting, and resetting workflows must be simple and safe.

## Engineering Principles

### 1. Type Safety by Default
Shared workflow models, persistence payloads, and execution events must have explicit TypeScript types and a documented JSON contract.

### 2. Visual Consistency
The UI should preserve a cohesive dark, studio-like visual system with category accents, layered panels, and clear status states across palette, canvas, inspector, and console.

### 3. Small, Verifiable Iterations
Each deliverable should compile successfully and be understandable without hidden generators. Demo completeness is secondary to leaving behind a stable path for real execution adapters.

## Delivery Gates
- A new workflow capability must define node schema, inspector fields, validation expectations, and visual status handling.
- User-visible persistence changes must update the JSON contract under `specs/.../contracts/`.
- Before handoff, the app must complete a production build and document demo limitations versus the full requirement document.
