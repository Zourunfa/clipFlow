import type { Edge, Node, XYPosition } from '@xyflow/react';

export type NodeCategory = 'source' | 'video' | 'subtitle' | 'ai' | 'output';

export type WorkflowNodeKind =
  | 'videoInput'
  | 'trimClip'
  | 'stitchClips'
  | 'subtitleRecognize'
  | 'subtitlePolish'
  | 'subtitleBurn'
  | 'compressVideo'
  | 'chapterGenerate'
  | 'exportVideo';

export type ExecutionStatus =
  | 'idle'
  | 'queued'
  | 'running'
  | 'success'
  | 'blocked'
  | 'error';

export type LogLevel = 'info' | 'warn' | 'error' | 'success';

export type FieldOption = {
  label: string;
  value: string;
};

type BaseField = {
  key: string;
  label: string;
  helper?: string;
  required?: boolean;
};

export type TextField = BaseField & {
  type: 'text' | 'textarea';
  placeholder?: string;
};

export type NumberField = BaseField & {
  type: 'number';
  min?: number;
  max?: number;
  step?: number;
};

export type SelectField = BaseField & {
  type: 'select';
  options: FieldOption[];
};

export type ToggleField = BaseField & {
  type: 'toggle';
};

export type AssetField = BaseField & {
  type: 'asset';
  accept: 'video';
};

export type ConfigField =
  | TextField
  | NumberField
  | SelectField
  | ToggleField
  | AssetField;

export type PortDefinition = {
  id: string;
  label: string;
  color: string;
  required?: boolean;
};

export type NodeDefinition = {
  kind: WorkflowNodeKind;
  title: string;
  description: string;
  category: NodeCategory;
  accent: string;
  icon: string;
  badges: string[];
  summaryKeys: string[];
  fields: ConfigField[];
  inputs: PortDefinition[];
  outputs: PortDefinition[];
  defaultConfig: Record<string, string | number | boolean>;
};

export type WorkflowNodeData = {
  kind: WorkflowNodeKind;
  title: string;
  description: string;
  category: NodeCategory;
  accent: string;
  icon: string;
  badges: string[];
  config: Record<string, string | number | boolean>;
  status: ExecutionStatus;
  lastRunNote?: string;
  /** Internal: subtitle SRT content produced by subtitleRecognize (Electron VideoCaptioner) */
  subtitleContent?: string;
};

export type WorkflowNode = Node<WorkflowNodeData, 'workflow'>;
export type WorkflowEdge = Edge;

export type AssetItem = {
  id: string;
  name: string;
  format: string;
  size: number;
  sizeLabel: string;
  updatedAt: string;
  filePath?: string; // Electron: real file path for VideoCaptioner CLI
  thumbnail?: string; // base64 JPEG or blob: URL for video thumbnail
  duration?: number;  // video duration in seconds
};

export type AssetRuntimeState = 'checking' | 'ready' | 'missing';

export type WorkflowTemplate = {
  id: string;
  name: string;
  summary: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
};

export type WorkflowDocument = {
  version: 1;
  id: string;
  name: string;
  savedAt: string;
  assets: AssetItem[];
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
};

export type ValidationIssue = {
  nodeId?: string;
  level: LogLevel;
  message: string;
};

export type RunLog = {
  id: string;
  time: string;
  level: LogLevel;
  message: string;
};

export type RunState = {
  status: 'idle' | 'running' | 'paused' | 'completed' | 'cancelled' | 'blocked';
  queue: string[];
  stepIndex: number;
  currentNodeId?: string;
  progress: number;
  logs: RunLog[];
  startedAt?: string;
  completedAt?: string;
};

export type NodeInsertRequest = {
  kind: WorkflowNodeKind;
  position: XYPosition;
};
