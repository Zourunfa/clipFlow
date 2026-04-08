# Research Notes

## Decision: Use React + Vite for the first deliverable
The requirement document targets Electron + React/Vue + FFmpeg, but the repo starts empty and the requested deliverable is a demo. A browser-based React implementation gives the fastest path to a desktop-quality interaction model while keeping the domain layer portable into Electron later.

## Decision: Use `@xyflow/react` for orchestration editing
The core value of this iteration is node-based workflow authoring. `@xyflow/react` provides proven graph editing primitives, custom nodes, selection, zoom, and connection handling without spending the entire first milestone on canvas infrastructure.

## Decision: Keep node definitions schema-driven
The requirement document spans import, editing, subtitles, compression, chapters, and export. A schema-driven catalog avoids bespoke configuration UIs for each node type and keeps future additions cheap.

## Decision: Simulate execution locally
Native FFmpeg, subtitle recognition, and chapter extraction are outside a realistic first pass for a greenfield repository. A local execution simulator still validates graph orchestration, error handling, state transitions, and the product's core narrative.

## Decision: Persist everything locally
The requirements emphasize local safety and no remote upload of media assets. Local template storage and workflow recovery via `localStorage` align with that principle and keep the demo self-contained.
