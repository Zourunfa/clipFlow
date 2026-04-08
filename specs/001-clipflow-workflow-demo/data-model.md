# Data Model

## AssetItem
- `id`: stable local identifier
- `name`: original filename
- `format`: derived extension or MIME family
- `size`: file size in bytes
- `sizeLabel`: human-readable size
- `updatedAt`: ISO timestamp based on file modified time

## WorkflowNodeData
- `kind`: catalog key for the node definition
- `title`: display title
- `description`: short purpose label
- `category`: palette grouping
- `accent`: category color
- `icon`: icon key for rendering
- `badges`: lightweight capability badges such as `GPU` or `Mock`
- `config`: schema-driven configuration values
- `status`: execution state (`idle`, `queued`, `running`, `success`, `blocked`, `error`)
- `lastRunNote`: optional text surfaced after validation or execution

## WorkflowDocument
- `version`: contract version, currently `1`
- `id`: document identifier
- `name`: workflow name
- `savedAt`: ISO timestamp
- `assets`: imported local assets
- `nodes`: positioned React Flow nodes with serialized `WorkflowNodeData`
- `edges`: directed edges between nodes with handle identifiers

## WorkflowTemplate
- `id`: template identifier
- `name`: display name
- `summary`: short explanation
- `nodes`: starter node set
- `edges`: starter edge set

## RunState
- `status`: `idle`, `running`, `paused`, `completed`, `cancelled`, or `blocked`
- `queue`: topologically sorted node ids
- `stepIndex`: current execution pointer
- `currentNodeId`: node currently running
- `progress`: integer percent
- `logs`: timestamped run events
- `startedAt`: optional run start time
- `completedAt`: optional run finish time
