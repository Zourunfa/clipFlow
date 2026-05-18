import type { XYPosition } from '@xyflow/react';

import { catalogMap } from '../data/catalog';
import type {
  AssetItem,
  ExecutionStatus,
  LogLevel,
  RunLog,
  RunState,
  ValidationIssue,
  WorkflowDocument,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeData,
  WorkflowNodeKind,
  WorkflowTemplate,
} from '../types/workflow';

function nowIso() {
  return new Date().toISOString();
}

function cloneConfig(config: Record<string, string | number | boolean>) {
  return JSON.parse(JSON.stringify(config)) as Record<string, string | number | boolean>;
}

export function createIdleRunState(): RunState {
  return {
    status: 'idle',
    queue: [],
    stepIndex: 0,
    progress: 0,
    logs: [],
  };
}

export function createLog(level: LogLevel, message: string): RunLog {
  return {
    id: crypto.randomUUID(),
    time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    level,
    message,
  };
}

export function createNodeData(kind: WorkflowNodeKind): WorkflowNodeData {
  const definition = catalogMap[kind];
  return {
    kind,
    title: definition.title,
    description: definition.description,
    category: definition.category,
    accent: definition.accent,
    icon: definition.icon,
    badges: definition.badges,
    config: cloneConfig(definition.defaultConfig),
    status: 'idle',
    lastRunNote: '',
  };
}

export function createNode(kind: WorkflowNodeKind, position: XYPosition): WorkflowNode {
  return {
    id: crypto.randomUUID(),
    type: 'workflow',
    position,
    data: createNodeData(kind),
  };
}

export function resetNodeExecution(nodes: WorkflowNode[]): WorkflowNode[] {
  return nodes.map((node) => ({
    ...node,
    selected: false,
    data: {
      ...node.data,
      status: 'idle' as ExecutionStatus,
      lastRunNote: '',
    },
  }));
}

function createEdge(
  source: WorkflowNode,
  sourceHandle: string,
  target: WorkflowNode,
  targetHandle: string,
): WorkflowEdge {
  return {
    id: `${source.id}:${sourceHandle}->${target.id}:${targetHandle}`,
    source: source.id,
    sourceHandle,
    target: target.id,
    targetHandle,
    type: 'smoothstep',
    animated: false,
    style: { stroke: '#ffb579', strokeWidth: 2 },
  };
}

type TemplateRecipe = {
  id: string;
  name: string;
  summary: string;
  nodes: Array<{
    kind: WorkflowNodeKind;
    position: XYPosition;
    config?: Record<string, string | number | boolean>;
  }>;
  edges: Array<[number, string, number, string]>;
};

function instantiateRecipe(recipe: TemplateRecipe): WorkflowTemplate {
  const nodes = recipe.nodes.map((item) => {
    const node = createNode(item.kind, item.position);
    if (item.config) {
      node.data.config = { ...node.data.config, ...item.config };
    }

    return node;
  });

  const edges = recipe.edges.map(([sourceIndex, sourceHandle, targetIndex, targetHandle]) =>
    createEdge(nodes[sourceIndex], sourceHandle, nodes[targetIndex], targetHandle),
  );

  return {
    id: recipe.id,
    name: recipe.name,
    summary: recipe.summary,
    nodes,
    edges,
  };
}

const templateRecipes: TemplateRecipe[] = [
  {
    id: 'starter-subtitle-pipeline',
    name: '短视频字幕流水线',
    summary: '从视频输入到字幕识别、校对、烧录再到压缩导出的一条龙演示。',
    nodes: [
      { kind: 'videoInput', position: { x: 40, y: 140 }, config: { scene: 'shorts' } },
      { kind: 'trimClip', position: { x: 340, y: 140 }, config: { trimPreset: 'punchy' } },
      { kind: 'subtitleRecognize', position: { x: 640, y: 280 } },
      { kind: 'subtitlePolish', position: { x: 940, y: 320 }, config: { tone: 'energetic' } },
      { kind: 'subtitleBurn', position: { x: 1240, y: 220 } },
      { kind: 'compressVideo', position: { x: 1540, y: 220 }, config: { profile: 'efficient' } },
      { kind: 'exportVideo', position: { x: 1840, y: 220 }, config: { outputName: 'shorts_{date}' } },
    ],
    edges: [
      [0, 'video', 1, 'video'],
      [1, 'video', 2, 'video'],
      [2, 'subtitle', 3, 'subtitle'],
      [3, 'subtitle', 4, 'subtitle'],
      [1, 'video', 4, 'video'],
      [4, 'video', 5, 'video'],
      [5, 'video', 6, 'video'],
    ],
  },
  {
    id: 'tutorial-chapter-factory',
    name: '教程章节工厂',
    summary: '适合技术教程，自动生成章节并带着字幕样式统一导出。',
    nodes: [
      { kind: 'videoInput', position: { x: 60, y: 160 } },
      { kind: 'trimClip', position: { x: 360, y: 160 }, config: { endTime: '00:18:00' } },
      { kind: 'subtitleRecognize', position: { x: 660, y: 340 }, config: { glossary: 'React Flow\nFFmpeg\nElectron' } },
      { kind: 'subtitlePolish', position: { x: 960, y: 340 }, config: { tone: 'pro' } },
      { kind: 'subtitleBurn', position: { x: 960, y: 120 }, config: { fontSize: 30 } },
      { kind: 'chapterGenerate', position: { x: 1260, y: 340 }, config: { strategy: 'keywords' } },
      { kind: 'compressVideo', position: { x: 1260, y: 120 }, config: { profile: 'balanced' } },
      { kind: 'exportVideo', position: { x: 1560, y: 180 }, config: { outputName: 'tutorial_release_{date}' } },
    ],
    edges: [
      [0, 'video', 1, 'video'],
      [1, 'video', 2, 'video'],
      [2, 'subtitle', 3, 'subtitle'],
      [3, 'subtitle', 4, 'subtitle'],
      [1, 'video', 4, 'video'],
      [1, 'video', 5, 'video'],
      [4, 'video', 6, 'video'],
      [6, 'video', 7, 'video'],
      [5, 'chapters', 7, 'chapters'],
    ],
  },
  {
    id: 'publish-batch-prep',
    name: '批量发布准备',
    summary: '面向素材整理与快速导出，适合多段片段拼接后统一压缩。',
    nodes: [
      { kind: 'videoInput', position: { x: 60, y: 180 }, config: { scene: 'vlog' } },
      { kind: 'stitchClips', position: { x: 360, y: 180 } },
      { kind: 'compressVideo', position: { x: 660, y: 180 }, config: { profile: 'light', resolution: '1280x720' } },
      { kind: 'exportVideo', position: { x: 960, y: 180 }, config: { resolution: '720p', outputName: 'publish_pack_{date}' } },
    ],
    edges: [
      [0, 'video', 1, 'video'],
      [1, 'video', 2, 'video'],
      [2, 'video', 3, 'video'],
    ],
  },
];

export const builtInTemplates = templateRecipes.map(instantiateRecipe);

export function cloneTemplate(template: WorkflowTemplate): WorkflowTemplate {
  const idMap = new Map<string, string>();
  const nodes: WorkflowNode[] = template.nodes.map((node) => {
    const clonedId = crypto.randomUUID();
    idMap.set(node.id, clonedId);

    return {
      ...node,
      id: clonedId,
      selected: false,
      data: {
        ...node.data,
        config: cloneConfig(node.data.config),
        status: 'idle' as ExecutionStatus,
        lastRunNote: '',
      },
    };
  });

  const edges = template.edges.map((edge) => ({
    ...edge,
    id: crypto.randomUUID(),
    source: idMap.get(edge.source) ?? edge.source,
    target: idMap.get(edge.target) ?? edge.target,
  }));

  return {
    id: template.id,
    name: template.name,
    summary: template.summary,
    nodes,
    edges,
  };
}

export function createBlankWorkspace(): WorkflowTemplate {
  return instantiateRecipe({
    id: 'blank-draft',
    name: 'New Workflow',
    summary: '从一个输入节点和一个导出节点开始编排。',
    nodes: [
      { kind: 'videoInput', position: { x: 80, y: 180 } },
      { kind: 'exportVideo', position: { x: 500, y: 180 } },
    ],
    edges: [],
  });
}

export function createDocument(
  name: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  assets: AssetItem[],
): WorkflowDocument {
  return {
    version: 1,
    id: crypto.randomUUID(),
    name,
    savedAt: nowIso(),
    assets,
    nodes,
    edges,
  };
}

export function createTemplateFromWorkflow(
  name: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
): WorkflowTemplate {
  return {
    id: crypto.randomUUID(),
    name,
    summary: `${nodes.length} 个节点 · ${edges.length} 条连接`,
    nodes: resetNodeExecution(
      nodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          config: cloneConfig(node.data.config),
        },
      })),
    ),
    edges: edges.map((edge) => ({ ...edge })),
  };
}

export function fileToAsset(file: File): AssetItem {
  const extension = file.name.includes('.') ? file.name.split('.').at(-1) ?? 'video' : 'video';

  return {
    id: crypto.randomUUID(),
    name: file.name,
    format: extension.toUpperCase(),
    size: file.size,
    sizeLabel: formatBytes(file.size),
    updatedAt: new Date(file.lastModified).toISOString(),
    // Electron exposes the real file path on File objects
    filePath: (file as File & { path?: string }).path,
  };
}

function formatBytes(value: number) {
  if (value < 1024) {
    return `${value} B`;
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }

  if (value < 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function getIncomingEdges(nodeId: string, edges: WorkflowEdge[]) {
  return edges.filter((edge) => edge.target === nodeId);
}

export function buildExecutionQueue(nodes: WorkflowNode[], edges: WorkflowEdge[]): string[] {
  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const node of nodes) {
    indegree.set(node.id, 0);
    adjacency.set(node.id, []);
  }

  for (const edge of edges) {
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
    adjacency.set(edge.source, [...(adjacency.get(edge.source) ?? []), edge.target]);
  }

  const queue = nodes
    .filter((node) => (indegree.get(node.id) ?? 0) === 0)
    .map((node) => node.id);
  const ordered: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    ordered.push(current);

    for (const next of adjacency.get(current) ?? []) {
      const nextDegree = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, nextDegree);
      if (nextDegree === 0) {
        queue.push(next);
      }
    }
  }

  return ordered;
}

function canReachNode(
  sourceId: string,
  targetId: string,
  edges: WorkflowEdge[],
  visited = new Set<string>(),
): boolean {
  if (sourceId === targetId) {
    return true;
  }

  if (visited.has(sourceId)) {
    return false;
  }

  visited.add(sourceId);

  return edges
    .filter((edge) => edge.source === sourceId)
    .some((edge) => canReachNode(edge.target, targetId, edges, visited));
}

export function validateWorkflow(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  assets: AssetItem[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (nodes.length === 0) {
    issues.push({
      level: 'error',
      message: '画布为空，请先拖入至少一个工作流节点。',
    });
    return issues;
  }

  for (const node of nodes) {
    const definition = catalogMap[node.data.kind];

    for (const field of definition.fields) {
      if (!field.required) {
        continue;
      }

      const value = node.data.config[field.key];
      const empty =
        value === undefined ||
        value === null ||
        (typeof value === 'string' && value.trim().length === 0);

      if (empty) {
        issues.push({
          nodeId: node.id,
          level: 'error',
          message: `${definition.title} 缺少必填项：${field.label}`,
        });
      }

      if (field.type === 'asset' && typeof value === 'string' && value) {
        const assetExists = assets.some((asset) => asset.id === value);
        if (!assetExists) {
          issues.push({
            nodeId: node.id,
            level: 'error',
            message: `${definition.title} 绑定的视频素材不存在，请重新选择。`,
          });
        }
      }
    }

    const incoming = getIncomingEdges(node.id, edges);
    const connectedInputLabels = definition.inputs
      .filter((input) => incoming.some((edge) => edge.targetHandle === input.id))
      .map((input) => input.label);

    for (const input of definition.inputs) {
      if (!input.required) {
        continue;
      }

      const matched = incoming.some((edge) => edge.targetHandle === input.id);
      if (!matched) {
        const connectedSummary = connectedInputLabels.length
          ? `，当前已连接：${connectedInputLabels.join('、')}`
          : '';
        issues.push({
          nodeId: node.id,
          level: 'warn',
          message: `${definition.title} 缺少输入连线：${input.label}${connectedSummary}`,
        });
      }
    }
  }

  const exportNodes = nodes.filter((node) => node.data.kind === 'exportVideo');
  for (const burnNode of nodes.filter((node) => node.data.kind === 'subtitleBurn')) {
    const feedsAnyExport = exportNodes.some((exportNode) =>
      canReachNode(burnNode.id, exportNode.id, edges),
    );

    if (exportNodes.length > 0 && !feedsAnyExport) {
      issues.push({
        nodeId: burnNode.id,
        level: 'warn',
        message: '字幕烧录的输出没有连接到导出链路，成片可能仍是未烧录字幕的视频。',
      });
    }
  }

  const queue = buildExecutionQueue(nodes, edges);
  if (queue.length !== nodes.length) {
    issues.push({
      level: 'error',
      message: '当前工作流存在循环依赖，无法确定执行顺序。',
    });
  }

  return issues;
}

export function hydrateDocument(document: WorkflowDocument): WorkflowDocument {
  const nodes: WorkflowNode[] = Array.isArray(document.nodes)
    ? document.nodes
        .filter((node) => node?.data?.kind && node.data.kind in catalogMap)
        .map((node) => ({
          ...node,
          type: 'workflow',
          selected: false,
          data: {
            ...createNodeData(node.data.kind),
            ...node.data,
            config: {
              ...catalogMap[node.data.kind].defaultConfig,
              ...(node.data.config ?? {}),
            },
            status: 'idle' as ExecutionStatus,
            lastRunNote: '',
          },
        }))
    : [];

  const edges = Array.isArray(document.edges)
    ? document.edges.map((edge) => ({
        ...edge,
        type: 'smoothstep',
        animated: false,
        style: { stroke: '#ffb579', strokeWidth: 2 },
      }))
    : [];

  return {
    version: 1,
    id: document.id ?? crypto.randomUUID(),
    name: document.name || 'Recovered Workflow',
    savedAt: document.savedAt ?? nowIso(),
    assets: Array.isArray(document.assets) ? document.assets : [],
    nodes,
    edges,
  };
}
